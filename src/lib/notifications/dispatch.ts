import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import {
	sendPushContentWithResults,
	type PushContent,
	type PushDeliverQueueMessage,
} from "@/lib/push/server";
import type { NotificationRealtimeEvent } from "@/lib/realtime/types";
import { getEffectivePreferencesForUsers } from "./preferences";
import type {
	DispatchNotificationInput,
	DispatchNotificationResult,
	NotificationUrgency,
} from "./types";

function isUniqueConstraintError(error: unknown): boolean {
	let current: unknown = error;
	const visited = new Set<unknown>();
	while (current && typeof current === "object" && !visited.has(current)) {
		visited.add(current);
		const record = current as { code?: unknown; message?: unknown; cause?: unknown };
		const code = typeof record.code === "string" ? record.code : "";
		if (code === "23505" || code === "ER_DUP_ENTRY" || code === "SQLITE_CONSTRAINT_UNIQUE" || code === "SQLITE_CONSTRAINT") {
			return true;
		}
		const message = typeof record.message === "string" ? record.message : "";
		if (
			/unique constraint/i.test(message) ||
			/duplicate key/i.test(message) ||
			/duplicate entry/i.test(message) ||
			/ER_DUP_ENTRY/i.test(message) ||
			/23505/.test(message)
		) {
			return true;
		}
		current = record.cause;
	}
	return false;
}

export async function dispatchNotification(
	env: CloudflareEnv,
	input: DispatchNotificationInput,
): Promise<DispatchNotificationResult> {
	const uniqueUserIds = [...new Set(input.userIds.filter(Boolean))];
	if (uniqueUserIds.length === 0 || input.silent) {
		return { delivered: 0, deduped: 0, queuedRetries: 0 };
	}

	const urgency: NotificationUrgency = input.urgency ?? (input.category === "security" ? "high" : "normal");
	const metadataJson = input.metadata ? JSON.stringify(input.metadata) : null;
	const dedupeKey = input.dedupeKey ?? null;

	let delivered = 0;
	let deduped = 0;
	let queuedRetries = 0;

	let prefs: Map<string, { inAppEnabled: boolean; pushEnabled: boolean }>;
	try {
		prefs = await getEffectivePreferencesForUsers(env, uniqueUserIds, input.category);
	} catch (error) {
		console.error("Failed to load notification preferences", error);
		prefs = new Map(uniqueUserIds.map((userId) => [userId, { inAppEnabled: true, pushEnabled: true }]));
	}

	const db = getDb(env);
	const pushUserIds: string[] = [];
	const realtimeDeliveries: Array<{ userId: string; event: NotificationRealtimeEvent }> = [];

	for (const userId of uniqueUserIds) {
		const pref = prefs.get(userId) ?? { inAppEnabled: true, pushEnabled: true };
		const inAppEnabled = input.category === "security" ? true : pref.inAppEnabled;
		const pushEnabled = input.category === "security" ? true : pref.pushEnabled;

		let wasDeduped = false;
		const createdAt = new Date();
		const notificationId = crypto.randomUUID();

		if (inAppEnabled) {
			try {
				await db.insert(notifications).values({
					id: notificationId,
					userId,
					category: input.category,
					type: input.type,
					title: input.title,
					body: input.body,
					url: input.url,
					tag: input.tag,
					urgency,
					dedupeKey,
					metadata: metadataJson,
					readAt: null,
					createdAt,
				});
				delivered += 1;
				if (!input.skipRealtime && env.REALTIME) {
					realtimeDeliveries.push({
						userId,
						event: {
							type: "notification",
							id: notificationId,
							category: input.category,
							title: input.title,
							body: input.body,
							url: input.url,
							createdAt: createdAt.toISOString(),
						},
					});
				}
			} catch (error) {
				if (dedupeKey && isUniqueConstraintError(error)) {
					deduped += 1;
					wasDeduped = true;
				} else {
					console.error(`Failed to persist notification for user ${userId}`, error);
				}
			}
		} else if (!input.skipRealtime && env.REALTIME) {
			// User disabled persistent in-app row; skip realtime notification event.
		}

		if (pushEnabled && !wasDeduped) {
			pushUserIds.push(userId);
		}
	}

	const asyncTasks: Promise<unknown>[] = [];

	for (const { userId, event } of realtimeDeliveries) {
		asyncTasks.push(
			env.REALTIME!.getByName(userId)
				.fetch("https://kailymail-realtime/notify", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(event),
				})
				.catch((error) => {
					console.error(`Failed to send realtime notification to user ${userId}`, error);
				}),
		);
	}

	if (pushUserIds.length > 0) {
		const pushContent: PushContent = {
			title: input.title,
			body: input.body,
			tag: input.tag,
			url: input.url,
			urgency,
			ttl: input.ttl,
			category: input.category,
			requireInteraction: input.requireInteraction,
		};

		asyncTasks.push(
			(async () => {
				try {
					const results = await sendPushContentWithResults(env, pushUserIds, pushContent);
					for (const result of results) {
						if (result.outcome === "retryable" && (env.PUSH_QUEUE || env.OUTBOUND_QUEUE)) {
							const queueMessage: PushDeliverQueueMessage = {
								kind: "push.deliver",
								subscriptionId: result.subscriptionId,
								userId: result.userId,
								content: pushContent,
								...(input.messageId ? { messageId: input.messageId } : {}),
							};
							try {
								await (env.PUSH_QUEUE ? env.PUSH_QUEUE.send(queueMessage) : env.OUTBOUND_QUEUE.send(queueMessage));
								queuedRetries += 1;
							} catch (error) {
								console.error(`Failed to enqueue push retry for subscription ${result.subscriptionId}`, error);
							}
						}
					}
				} catch (error) {
					console.error("Failed to send push notifications", error);
				}
			})(),
		);
	}

	if (asyncTasks.length > 0) {
		await Promise.allSettled(asyncTasks);
	}

	return { delivered, deduped, queuedRetries };
}
