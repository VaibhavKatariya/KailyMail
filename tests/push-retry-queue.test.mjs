import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import Database from "better-sqlite3";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "tests", ".tmp-push-retry-queue-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

await build({
	stdin: {
		contents: [
			'export { deliverQueuedPush, PUSH_DEFAULT_TTL_SECONDS } from "./src/lib/push/server";',
			'export { sendNativePush, deliverQueuedNativePush } from "./src/lib/push/native";',
			'export { sendViaRelay } from "./src/lib/push/relay";',
		].join("\n"),
		resolveDir: root,
		loader: "ts",
	},
	outfile: join(outDir, "push-retry.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node22",
	logLevel: "silent",
	alias: { "@": join(root, "src") },
	banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});

const {
	deliverQueuedPush,
	PUSH_DEFAULT_TTL_SECONDS,
	sendNativePush,
	deliverQueuedNativePush,
	sendViaRelay,
} = await import(pathToFileURL(join(outDir, "push-retry.mjs")).href);

const { migrations } = JSON.parse(readFileSync(join(root, "src/lib/migrations/bundle.json"), "utf8"));

function makeD1(sqlite) {
	return {
		prepare(sql) {
			const statement = {
				values: [],
				bind(...values) {
					statement.values = values;
					return statement;
				},
				async all() {
					return { results: sqlite.prepare(sql).all(...statement.values), success: true, meta: {} };
				},
				async first() {
					const row = sqlite.prepare(sql).get(...statement.values);
					return row ?? null;
				},
				async run() {
					const info = sqlite.prepare(sql).run(...statement.values);
					return { results: [], success: true, meta: { changes: info.changes } };
				},
				async raw() {
					return sqlite.prepare(sql).raw(true).all(...statement.values);
				},
			};
			return statement;
		},
	};
}

function makeDatabase() {
	const sqlite = new Database(":memory:");
	for (const migration of migrations) {
		for (const statement of migration.statements) {
			sqlite.exec(statement);
		}
	}
	const now = Math.floor(Date.now() / 1000);
	const future = now + 3600;
	sqlite.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES ('u1', 'u1@example.test', 'U1', 'x', ?)").run(now);
	sqlite.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES ('s1', 'u1', 'tok_hash_1', ?, ?)").run(future, now);
	sqlite.prepare("INSERT INTO api_keys (id, user_id, name, prefix, key_hash, scopes, created_at) VALUES ('k1', 'u1', 'Mobile', 'km_1', 'kh_1', '[]', ?)").run(now);
	sqlite.prepare("INSERT INTO messages (id, user_id, direction, from_addr, to_addr, subject, read, created_at) VALUES ('msg_unread', 'u1', 'inbound', 'a@example.test', 'u1@example.test', 'Unread', 0, ?)").run(now);
	sqlite.prepare("INSERT INTO messages (id, user_id, direction, from_addr, to_addr, subject, read, created_at) VALUES ('msg_read', 'u1', 'inbound', 'a@example.test', 'u1@example.test', 'Read', 1, ?)").run(now);
	return sqlite;
}

const sampleMessage = {
	type: "new_message",
	messageId: "msg_unread",
	mailboxId: "mbx_1",
	from: "alice@example.test",
	fromName: "Alice",
	subject: "Hello",
};

test("sendViaRelay parses numeric Retry-After on 429 and 5xx", async () => {
	const retry429 = await sendViaRelay(
		"https://relay.example",
		"mfr1.h1",
		{},
		"c1",
		async () => new Response("{}", { status: 429, headers: { "Retry-After": "120" } }),
	);
	assert.deepEqual(retry429, { kind: "retry", status: 429, retryAfterSeconds: 120 });

	const retry503 = await sendViaRelay(
		"https://relay.example",
		"mfr1.h1",
		{},
		"c1",
		async () => new Response("{}", { status: 503, headers: { "Retry-After": "45" } }),
	);
	assert.deepEqual(retry503, { kind: "retry", status: 503, retryAfterSeconds: 45 });
});

test("PUSH_DEFAULT_TTL_SECONDS is 7 days (604800)", () => {
	assert.equal(PUSH_DEFAULT_TTL_SECONDS, 604800);
});

test("deliverQueuedPush skips already-read messages and uses 7-day TTL when sending", async () => {
	const sqlite = makeDatabase();
	const now = Math.floor(Date.now() / 1000);
	const clientKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
	const p256dh = Buffer.from(await crypto.subtle.exportKey("raw", clientKeys.publicKey)).toString("base64url");
	const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
	const vapidKeys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
	const vapidPub = Buffer.from(await crypto.subtle.exportKey("raw", vapidKeys.publicKey)).toString("base64url");
	const vapidJwk = await crypto.subtle.exportKey("jwk", vapidKeys.privateKey);
	const vapidPriv = vapidJwk.d;

	sqlite.prepare(
		"INSERT INTO push_subscriptions (id, user_id, session_id, endpoint, p256dh, auth, created_at, updated_at) VALUES ('sub_1', 'u1', 's1', 'https://fcm.googleapis.com/fcm/send/abc', ?, ?, ?, ?)",
	).run(p256dh, auth, now, now);

	const env = {
		DB: makeD1(sqlite),
		VAPID_PUBLIC_KEY: vapidPub,
		VAPID_PRIVATE_KEY: vapidPriv,
		VAPID_SUBJECT: "mailto:admin@example.test",
	};

	const skipped = await deliverQueuedPush(env, {
		kind: "push.deliver",
		subscriptionId: "sub_1",
		userId: "u1",
		messageId: "msg_read",
		content: { title: "Read", body: "From Alice", tag: "msg_read", url: "/inbox/msg_read" },
	});
	assert.equal(skipped.outcome, "skipped");

	let capturedHeaders;
	const originalFetch = globalThis.fetch;
	globalThis.fetch = async (_url, init) => {
		capturedHeaders = init.headers;
		return new Response("", { status: 201 });
	};
	try {
		const sent = await deliverQueuedPush(env, {
			kind: "push.deliver",
			subscriptionId: "sub_1",
			userId: "u1",
			messageId: "msg_unread",
			content: { title: "Unread", body: "From Alice", tag: "msg_unread", url: "/inbox/msg_unread" },
		});
		assert.equal(sent.outcome, "sent");
	} finally {
		globalThis.fetch = originalFetch;
	}
	assert.equal(capturedHeaders.TTL, "604800");
});

test("sendNativePush enqueues retry on 429/5xx/network error and deletes gone relay device", async () => {
	const sqlite = makeDatabase();
	const now = Math.floor(Date.now() / 1000);
	sqlite.prepare(
		"INSERT INTO push_devices (id, user_id, api_key_id, platform, token, environment, topic, previews, created_at, updated_at) VALUES ('pdev_retry', 'u1', 'k1', 'apns', 'mfr1.retry', 'production', 'app.kailymail', 0, ?, ?)",
	).run(now, now);
	sqlite.prepare(
		"INSERT INTO push_devices (id, user_id, api_key_id, platform, token, environment, topic, previews, created_at, updated_at) VALUES ('pdev_gone', 'u1', 'k1', 'apns', 'mfr1.gone', 'production', 'app.kailymail', 0, ?, ?)",
	).run(now, now);

	const enqueued = [];
	const originalFetch = globalThis.fetch;
	globalThis.fetch = async (_url, init) => {
		const body = JSON.parse(init.body);
		if (body.handle === "mfr1.retry") {
			return new Response("{}", { status: 429, headers: { "Retry-After": "30" } });
		}
		if (body.handle === "mfr1.gone") {
			return new Response("{}", { status: 410 });
		}
		return new Response("{}", { status: 200 });
	};
	try {
		await sendNativePush(
			{
				DB: makeD1(sqlite),
				APNS_RELAY_URL: "https://relay.example",
				PUSH_QUEUE: { send: async (msg) => enqueued.push(msg) },
			},
			["u1"],
			sampleMessage,
		);
	} finally {
		globalThis.fetch = originalFetch;
	}

	assert.equal(enqueued.length, 1);
	assert.equal(enqueued[0].kind, "push.deliver.native");
	assert.equal(enqueued[0].deviceId, "pdev_retry");
	assert.equal(enqueued[0].userId, "u1");
	assert.equal(enqueued[0].message.messageId, "msg_unread");

	const remaining = sqlite.prepare("SELECT id FROM push_devices").all().map((row) => row.id);
	assert.deepEqual(remaining, ["pdev_retry"]);
});

test("deliverQueuedNativePush skips already-read messages, gone devices, and disabled users", async () => {
	const sqlite = makeDatabase();
	const now = Math.floor(Date.now() / 1000);
	sqlite.prepare(
		"INSERT INTO push_devices (id, user_id, api_key_id, platform, token, environment, topic, previews, created_at, updated_at) VALUES ('pdev_1', 'u1', 'k1', 'apns', 'mfr1.dev1', 'production', 'app.kailymail', 0, ?, ?)",
	).run(now, now);

	const env = { DB: makeD1(sqlite), APNS_RELAY_URL: "https://relay.example" };

	const skippedRead = await deliverQueuedNativePush(env, {
		kind: "push.deliver.native",
		deviceId: "pdev_1",
		userId: "u1",
		message: { ...sampleMessage, messageId: "msg_read" },
	});
	assert.equal(skippedRead.outcome, "skipped");

	const missingDevice = await deliverQueuedNativePush(env, {
		kind: "push.deliver.native",
		deviceId: "pdev_missing",
		userId: "u1",
		message: sampleMessage,
	});
	assert.equal(missingDevice.outcome, "gone");

	sqlite.prepare("UPDATE users SET disabled = 1 WHERE id = 'u1'").run();
	const disabledUser = await deliverQueuedNativePush(env, {
		kind: "push.deliver.native",
		deviceId: "pdev_1",
		userId: "u1",
		message: sampleMessage,
	});
	assert.equal(disabledUser.outcome, "gone");
});
