import { and, eq, getTableColumns, inArray, isNull, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { apiKeys, mcpKeyMailboxes, pushDevices, users } from "@/db/schema";
import { newId } from "@/lib/ids";
import type { NewMessageNotification } from "@/lib/realtime/types";
import { encryptPreview, importApnsKey, signApnsJwt } from "./native-crypto";
import { isRelayHandle, parseRetryAfterSeconds, relayBaseUrl, sendViaRelay } from "./relay";
import { isMessageAlreadyRead, PUSH_DEFAULT_TTL_SECONDS, type PushDeliveryOutcome } from "./server";

export type PushDeliverNativeQueueMessage = {
	kind: "push.deliver.native";
	deviceId: string;
	userId: string;
	message: NewMessageNotification;
};

export type NativePushDeliveryResult = {
	deviceId: string;
	userId: string;
	outcome: PushDeliveryOutcome;
	status?: number;
	retryAfterSeconds?: number;
	error?: string;
};

type NativeDeviceRow = typeof pushDevices.$inferSelect & { mailboxScoped: boolean };

/**
 * Native push relay for the mobile apps (APNs). Configured with the
 * `APNS_KEY_ID`, `APNS_TEAM_ID` and `APNS_PRIVATE_KEY` (the .p8 contents)
 * secrets; without them registrations are kept but nothing is sent.
 */
type ApnsConfig = { keyId: string; teamId: string; privateKey: string };

function apnsConfig(env: CloudflareEnv): ApnsConfig | null {
	const keyId = env.APNS_KEY_ID?.trim();
	const teamId = env.APNS_TEAM_ID?.trim();
	const privateKey = env.APNS_PRIVATE_KEY?.trim();
	return keyId && teamId && privateKey ? { keyId, teamId, privateKey } : null;
}

/** Whether this server can deliver a push at all: with its own APNs key or through a relay. */
export function isNativePushConfigured(env: CloudflareEnv): boolean {
	return apnsConfig(env) !== null || relayBaseUrl(env) !== null;
}

/** Whether a registration with this token can be delivered: a relay handle needs the relay, an APNs token needs a key. */
export function canDeliverTo(env: CloudflareEnv, token: string): boolean {
	return isRelayHandle(token) ? relayBaseUrl(env) !== null : apnsConfig(env) !== null;
}

/** APNs accepts a provider token for up to an hour; refresh well before. */
let cachedToken: { value: string; keyId: string; expiresAt: number } | null = null;

async function providerToken(config: ApnsConfig): Promise<string> {
	const now = Date.now();
	if (cachedToken && cachedToken.keyId === config.keyId && cachedToken.expiresAt > now) return cachedToken.value;
	const key = await importApnsKey(config.privateKey);
	const value = await signApnsJwt(key, config.keyId, config.teamId, Math.floor(now / 1000));
	cachedToken = { value, keyId: config.keyId, expiresAt: now + 45 * 60 * 1000 };
	return value;
}

export type PushRegistration = {
	platform: "apns";
	token: string;
	environment: "production" | "sandbox";
	topic: string;
	publicKey: string | null;
	previews: boolean;
	/** The app's id for the account, echoed back in pushes. */
	clientRef?: string | null;
};

/** Registers a device token for the user (and key) that authenticated; other accounts on the same device keep theirs. */
export async function registerPushDevice(env: CloudflareEnv, userId: string, apiKeyId: string, registration: PushRegistration): Promise<void> {
	const now = new Date();
	// One registration per device key: a token (or relay handle) replaces the one it superseded.
	await getDb(env).delete(pushDevices).where(and(eq(pushDevices.apiKeyId, apiKeyId), ne(pushDevices.token, registration.token)));
	await getDb(env)
		.insert(pushDevices)
		.values({ id: newId("pdev"), userId, apiKeyId, ...registration, createdAt: now, updatedAt: now })
		.onConflictDoUpdate({
			target: [pushDevices.platform, pushDevices.token, pushDevices.userId],
			set: { apiKeyId, clientRef: registration.clientRef ?? null, environment: registration.environment, topic: registration.topic, publicKey: registration.publicKey, previews: registration.previews, updatedAt: now },
		});
}

export async function unregisterPushDevice(env: CloudflareEnv, apiKeyId: string): Promise<void> {
	await getDb(env).delete(pushDevices).where(eq(pushDevices.apiKeyId, apiKeyId));
}

/** The APNs JSON for one device: encrypted preview, or content-free when previews are off. */
export async function buildApnsPayload(device: { publicKey: string | null; previews: boolean }, accountId: string, message: NewMessageNotification) {
	const base = { v: 1, accountId, mailboxId: message.mailboxId };
	if (!device.previews || !device.publicKey) {
		return { aps: { alert: { title: "KailyMail", body: "New message" }, "mutable-content": 1, "content-available": 1, sound: "default", "thread-id": message.mailboxId }, mf: base };
	}
	const preview = new TextEncoder().encode(
		JSON.stringify({ from: message.from, fromName: message.fromName, subject: message.subject, messageId: message.messageId }),
	);
	return {
		// Shown only if the extension cannot decrypt in time.
		aps: { alert: { title: "KailyMail", body: "New message" }, "mutable-content": 1, "content-available": 1, sound: "default", "thread-id": message.mailboxId },
		mf: { ...base, enc: await encryptPreview(device.publicKey, preview) },
	};
}

async function deliverNativeToDevice(
	db: ReturnType<typeof getDb>,
	device: NativeDeviceRow,
	message: NewMessageNotification,
	options: { config: ApnsConfig | null; relay: string | null; apnsToken: string | null },
): Promise<NativePushDeliveryResult> {
	const payload = await buildApnsPayload(device, device.clientRef ?? device.userId, message);
	const collapseId = message.messageId.slice(0, 64);
	if (isRelayHandle(device.token)) {
		if (!options.relay) {
			console.warn("Native push skipped: a device registered through a push relay but APNS_RELAY_URL is not set");
			return { deviceId: device.id, userId: device.userId, outcome: "skipped" };
		}
		const result = await sendViaRelay(options.relay, device.token, payload, collapseId);
		if (result.kind === "sent") {
			console.info(`Push sent through the relay (${device.environment}, topic ${device.topic})`);
			return { deviceId: device.id, userId: device.userId, outcome: "sent" };
		}
		if (result.kind === "gone") {
			console.warn(`Relay dropped a device (${result.status}, ${device.environment}, topic ${device.topic})`);
			await db.delete(pushDevices).where(eq(pushDevices.id, device.id));
			return { deviceId: device.id, userId: device.userId, outcome: "gone", status: result.status };
		}
		if (result.kind === "retry") {
			console.warn(`Relay push retry (${result.status})`);
			return {
				deviceId: device.id,
				userId: device.userId,
				outcome: "retryable",
				status: result.status,
				retryAfterSeconds: result.retryAfterSeconds,
			};
		}
		console.warn(`Relay push failed (${result.status} ${result.error})`);
		return { deviceId: device.id, userId: device.userId, outcome: "failed", status: result.status, error: result.error };
	}
	if (!options.config) {
		console.warn("Native push skipped: no APNS_KEY_ID, APNS_TEAM_ID and APNS_PRIVATE_KEY for a directly registered device");
		return { deviceId: device.id, userId: device.userId, outcome: "skipped" };
	}
	if (!options.apnsToken) {
		return { deviceId: device.id, userId: device.userId, outcome: "failed", error: "APNs provider token unavailable" };
	}
	const host = device.environment === "sandbox" ? "api.sandbox.push.apple.com" : "api.push.apple.com";
	let response: Response;
	try {
		response = await fetch(`https://${host}/3/device/${device.token}`, {
			method: "POST",
			headers: {
				authorization: `bearer ${options.apnsToken}`,
				"apns-topic": device.topic,
				"apns-push-type": "alert",
				"apns-priority": "10",
				"apns-expiration": String(Math.floor(Date.now() / 1000) + PUSH_DEFAULT_TTL_SECONDS),
				"apns-collapse-id": collapseId,
				"content-type": "application/json",
			},
			body: JSON.stringify(payload),
		});
	} catch (error) {
		console.warn(`APNs push network error for device ${device.id}`, error);
		return {
			deviceId: device.id,
			userId: device.userId,
			outcome: "retryable",
			status: 0,
			error: error instanceof Error ? error.message : String(error),
		};
	}
	if (response.ok) {
		console.info(`APNs push sent (${device.environment}, topic ${device.topic})`);
		return { deviceId: device.id, userId: device.userId, outcome: "sent", status: response.status };
	}
	const reason = ((await response.json().catch(() => ({}))) as { reason?: string }).reason;
	if (response.status === 410 || reason === "BadDeviceToken" || reason === "Unregistered" || reason === "DeviceTokenNotForTopic") {
		console.warn(`APNs dropped a device (${response.status} ${reason ?? ""}, ${device.environment}, topic ${device.topic})`);
		await db.delete(pushDevices).where(eq(pushDevices.id, device.id));
		return { deviceId: device.id, userId: device.userId, outcome: "gone", status: response.status, error: reason };
	}
	if (response.status === 429 || response.status >= 500) {
		const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get("Retry-After"));
		console.warn(`APNs push retryable failure (${response.status} ${reason ?? ""})`);
		return {
			deviceId: device.id,
			userId: device.userId,
			outcome: "retryable",
			status: response.status,
			retryAfterSeconds,
			error: reason,
		};
	}
	console.warn(`APNs push failed (${response.status} ${reason ?? ""})`);
	return { deviceId: device.id, userId: device.userId, outcome: "failed", status: response.status, error: reason };
}

/** Sends a new-message push to every registered device of `userIds`. Expired tokens are dropped; retryable failures are queued. */
export async function sendNativePush(env: CloudflareEnv, userIds: string[], message: NewMessageNotification): Promise<void> {
	if (userIds.length === 0) return;
	const db = getDb(env);
	const registered = await db
		.select({ ...getTableColumns(pushDevices), mailboxScoped: apiKeys.mailboxScopeEnabled })
		.from(pushDevices)
		.innerJoin(users, eq(pushDevices.userId, users.id))
		.innerJoin(apiKeys, eq(pushDevices.apiKeyId, apiKeys.id))
		.where(and(inArray(pushDevices.userId, userIds), eq(users.disabled, false), isNull(users.deletedAt)));
	// A key limited to some mailboxes is told about mail in those only.
	const allowedKeys = registered.some((device) => device.mailboxScoped)
		? new Set((await db.select({ keyId: mcpKeyMailboxes.keyId }).from(mcpKeyMailboxes).where(eq(mcpKeyMailboxes.mailboxId, message.mailboxId))).map((row) => row.keyId))
		: null;
	const devices = registered.filter((device) => !device.mailboxScoped || allowedKeys?.has(device.apiKeyId));
	if (devices.length === 0) {
		console.info(`Native push: no registered devices for ${userIds.length} user(s)`);
		return;
	}
	const config = apnsConfig(env);
	const relay = relayBaseUrl(env);
	let apnsToken: string | null = null;
	if (config && devices.some((device) => !isRelayHandle(device.token))) {
		try {
			apnsToken = await providerToken(config);
		} catch (error) {
			console.error("Native push: the APNs key could not be read. Check APNS_PRIVATE_KEY is the full .p8 contents.", error);
		}
	}
	const results = await Promise.allSettled(
		devices.map(async (device) => {
			const delivery = await deliverNativeToDevice(db, device, message, { config, relay, apnsToken });
			if (delivery.outcome === "retryable" && env.PUSH_QUEUE) {
				const queueMessage: PushDeliverNativeQueueMessage = {
					kind: "push.deliver.native",
					deviceId: device.id,
					userId: device.userId,
					message,
				};
				try {
					await env.PUSH_QUEUE.send(queueMessage);
				} catch (error) {
					console.error(`Failed to enqueue native push retry for device ${device.id}`, error);
				}
			}
		}),
	);
	for (const result of results) {
		if (result.status === "rejected") console.error("Native push errored", result.reason);
	}
}

/** Delivers a queued native push retry, re-fetching the device and skipping stale/read messages. */
export async function deliverQueuedNativePush(
	env: CloudflareEnv,
	queueMessage: PushDeliverNativeQueueMessage,
): Promise<NativePushDeliveryResult> {
	if (await isMessageAlreadyRead(env, queueMessage.message.messageId)) {
		return { deviceId: queueMessage.deviceId, userId: queueMessage.userId, outcome: "skipped" };
	}
	const db = getDb(env);
	const rows = await db
		.select({ ...getTableColumns(pushDevices), mailboxScoped: apiKeys.mailboxScopeEnabled })
		.from(pushDevices)
		.innerJoin(users, eq(pushDevices.userId, users.id))
		.innerJoin(apiKeys, eq(pushDevices.apiKeyId, apiKeys.id))
		.where(
			and(
				eq(pushDevices.id, queueMessage.deviceId),
				eq(pushDevices.userId, queueMessage.userId),
				eq(users.disabled, false),
				isNull(users.deletedAt),
			),
		)
		.limit(1);
	const device = rows[0];
	if (!device) {
		return { deviceId: queueMessage.deviceId, userId: queueMessage.userId, outcome: "gone" };
	}
	if (device.mailboxScoped) {
		const allowed = await db
			.select({ keyId: mcpKeyMailboxes.keyId })
			.from(mcpKeyMailboxes)
			.where(and(eq(mcpKeyMailboxes.mailboxId, queueMessage.message.mailboxId), eq(mcpKeyMailboxes.keyId, device.apiKeyId)))
			.limit(1);
		if (allowed.length === 0) {
			return { deviceId: queueMessage.deviceId, userId: queueMessage.userId, outcome: "gone" };
		}
	}
	const config = apnsConfig(env);
	const relay = relayBaseUrl(env);
	let apnsToken: string | null = null;
	if (config && !isRelayHandle(device.token)) {
		try {
			apnsToken = await providerToken(config);
		} catch (error) {
			console.error("Native push: the APNs key could not be read. Check APNS_PRIVATE_KEY is the full .p8 contents.", error);
		}
	}
	return deliverNativeToDevice(db, device, queueMessage.message, { config, relay, apnsToken });
}
