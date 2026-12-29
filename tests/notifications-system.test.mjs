import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import Database from "better-sqlite3";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "tests", ".tmp-notifications-system-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

await build({
	stdin: {
		contents: [
			'export { isPushDeliverQueueMessage, isNativePushDeliverQueueMessage, isFinalPushAttempt, PUSH_MAX_RETRIES, pushRetryDelaySeconds } from "./worker-utils";',
			'export { getUserNotificationPreferences, updateUserNotificationPreferences, getEffectivePreferencesForUsers } from "./src/lib/notifications/preferences";',
		].join("\n"),
		resolveDir: root,
		loader: "ts",
	},
	outfile: join(outDir, "notifications.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node22",
	logLevel: "silent",
	alias: { "@": join(root, "src") },
	banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});

const {
	isPushDeliverQueueMessage,
	isNativePushDeliverQueueMessage,
	isFinalPushAttempt,
	PUSH_MAX_RETRIES,
	pushRetryDelaySeconds,
	getUserNotificationPreferences,
	updateUserNotificationPreferences,
	getEffectivePreferencesForUsers,
} = await import(pathToFileURL(join(outDir, "notifications.mjs")).href);

const swSource = readFileSync(join(root, "public/sw.js"), "utf8");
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
	sqlite.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES ('u1', 'u1@example.test', 'U1', 'x', 1)").run();
	return sqlite;
}

async function runSwPush({ payload, windows = [], unread = 4 }) {
	const listeners = new Map();
	const calls = { fetch: [], notifications: [], badge: [] };
	const self = {
		addEventListener: (type, listener) => listeners.set(type, listener),
		location: { origin: "https://mail.example.com" },
		clients: { matchAll: async () => windows },
		registration: {
			showNotification: async (title, options) => {
				calls.notifications.push({ title, options });
			},
		},
		navigator: {
			setAppBadge: async (count) => {
				calls.badge.push(["set", count]);
			},
			clearAppBadge: async () => {
				calls.badge.push(["clear"]);
			},
		},
	};
	const fetch = async (url, init) => {
		calls.fetch.push({ url, init });
		return new Response(JSON.stringify({ counts: { folders: { inbox: { total: 10, unread } } } }), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	};
	vm.runInNewContext(swSource, { self, fetch, URL, Promise });

	let pending;
	listeners.get("push")({
		data: { json: () => payload },
		waitUntil: (promise) => {
			pending = promise;
		},
	});
	await pending;
	return calls;
}

test("isPushDeliverQueueMessage validates push delivery queue payloads", () => {
	assert.equal(
		isPushDeliverQueueMessage({
			kind: "push.deliver",
			subscriptionId: "sub-1",
			userId: "u1",
			content: { title: "Hi", body: "Hello", url: "/inbox" },
		}),
		true,
	);
	assert.equal(isPushDeliverQueueMessage(null), false);
	assert.equal(isPushDeliverQueueMessage({ kind: "webhook.retry", deliveryId: "d1" }), false);
	assert.equal(isPushDeliverQueueMessage({ kind: "push.deliver", subscriptionId: "sub-1", userId: "u1", content: null }), false);
	assert.equal(isPushDeliverQueueMessage({ kind: "push.deliver", subscriptionId: 123, userId: "u1", content: {} }), false);
});

test("pushRetryDelaySeconds honors Retry-After bounds and exponential backoff up to 1800s", () => {
	assert.equal(pushRetryDelaySeconds(1, 2), 5);
	assert.equal(pushRetryDelaySeconds(1, 42.1), 43);
	assert.equal(pushRetryDelaySeconds(1, 9999), 3600);
	assert.equal(pushRetryDelaySeconds(1), 15);
	assert.equal(pushRetryDelaySeconds(2), 30);
	assert.equal(pushRetryDelaySeconds(3), 60);
	assert.equal(pushRetryDelaySeconds(7), 960);
	assert.equal(pushRetryDelaySeconds(8), 1800);
	assert.equal(pushRetryDelaySeconds(10), 1800);
});

test("PUSH_MAX_RETRIES, isFinalPushAttempt, and isNativePushDeliverQueueMessage", () => {
	assert.equal(PUSH_MAX_RETRIES, 8);
	assert.equal(isFinalPushAttempt(1), false);
	assert.equal(isFinalPushAttempt(8), false);
	assert.equal(isFinalPushAttempt(9), true);

	assert.equal(
		isNativePushDeliverQueueMessage({
			kind: "push.deliver.native",
			deviceId: "pdev_1",
			userId: "u1",
			message: {
				type: "new_message",
				messageId: "msg_1",
				mailboxId: "mbx_1",
				from: "a@example.test",
				fromName: "Alice",
				subject: "Hello",
			},
		}),
		true,
	);
	assert.equal(isNativePushDeliverQueueMessage(null), false);
	assert.equal(isNativePushDeliverQueueMessage({ kind: "push.deliver", subscriptionId: "s1", userId: "u1", content: {} }), false);
	assert.equal(isNativePushDeliverQueueMessage({ kind: "push.deliver.native", deviceId: "pdev_1", userId: "u1", message: {} }), false);
});

test("service worker sync event refreshes badge on kailymail-catchup without showing duplicate notifications", async () => {
	const listeners = new Map();
	const calls = { fetch: [], notifications: [], badge: [] };
	const self = {
		addEventListener: (type, listener) => listeners.set(type, listener),
		location: { origin: "https://mail.example.com" },
		clients: { matchAll: async () => [] },
		registration: {
			showNotification: async (title, options) => {
				calls.notifications.push({ title, options });
			},
		},
		navigator: {
			setAppBadge: async (count) => calls.badge.push(["set", count]),
			clearAppBadge: async () => calls.badge.push(["clear"]),
		},
	};
	const fetch = async (url, init) => {
		calls.fetch.push({ url, init });
		return new Response(JSON.stringify({ counts: { folders: { inbox: { total: 10, unread: 3 } } } }), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	};
	vm.runInNewContext(swSource, { self, fetch, URL, Promise });

	let pending;
	listeners.get("sync")({
		tag: "kailymail-catchup",
		waitUntil: (promise) => {
			pending = promise;
		},
	});
	await pending;
	assert.equal(calls.fetch.length, 1);
	assert.deepEqual(calls.badge, [["set", 3]]);
	assert.equal(calls.notifications.length, 0);

	// Unrelated sync tags are ignored.
	let otherPending;
	listeners.get("sync")({
		tag: "other-tag",
		waitUntil: (promise) => {
			otherPending = promise;
		},
	});
	assert.equal(otherPending, undefined);
});

test("service worker visibility suppression matrix", async () => {
	const cases = [
		{
			name: "non-urgent matching route is suppressed and badge still syncs",
			payload: { title: "Mail", body: "Hi", category: "mail", url: "/inbox/123" },
			windows: [{ visibilityState: "visible", url: "https://mail.example.com/inbox" }],
			expectShown: false,
		},
		{
			name: "non-urgent different route is shown and badge syncs",
			payload: { title: "Drive", body: "File shared", category: "drive", url: "/drive/doc-1" },
			windows: [{ visibilityState: "visible", url: "https://mail.example.com/inbox" }],
			expectShown: true,
		},
		{
			name: "security push is always shown even on matching visible route",
			payload: { title: "Security", body: "New sign-in", category: "security", url: "/inbox" },
			windows: [{ visibilityState: "visible", url: "https://mail.example.com/inbox" }],
			expectShown: true,
		},
		{
			name: "calendar push is always shown even on matching visible route",
			payload: { title: "Calendar", body: "Standup in 5m", category: "calendar", url: "/calendar" },
			windows: [{ visibilityState: "visible", url: "https://mail.example.com/calendar" }],
			expectShown: true,
		},
		{
			name: "high urgency push is always shown even on matching visible route",
			payload: { title: "Urgent", body: "Check now", category: "bookings", urgency: "high", url: "/booking" },
			windows: [{ visibilityState: "visible", url: "https://mail.example.com/booking" }],
			expectShown: true,
		},
	];

	for (const item of cases) {
		const calls = await runSwPush({ payload: item.payload, windows: item.windows, unread: 5 });
		assert.deepEqual(calls.badge, [["set", 5]], `${item.name}: badge should always sync`);
		assert.equal(calls.fetch.length, 1, `${item.name}: counts should always be fetched`);
		assert.equal(calls.notifications.length, item.expectShown ? 1 : 0, item.name);
	}
});

test("security notification preferences stay locked to enabled", async () => {
	const sqlite = makeDatabase();
	const env = { DB: makeD1(sqlite) };

	const updated = await updateUserNotificationPreferences(env, "u1", [
		{ category: "security", inAppEnabled: false, pushEnabled: false },
		{ category: "drive", inAppEnabled: false, pushEnabled: false },
	]);

	const security = updated.find((pref) => pref.category === "security");
	assert.deepEqual(security, {
		category: "security",
		inAppEnabled: true,
		pushEnabled: true,
		locked: true,
	});

	const drive = updated.find((pref) => pref.category === "drive");
	assert.deepEqual(drive, {
		category: "drive",
		inAppEnabled: false,
		pushEnabled: false,
		locked: false,
	});

	// Even if tampered directly in the database, security must still resolve as enabled.
	sqlite
		.prepare("UPDATE notification_preferences SET in_app_enabled = 0, push_enabled = 0 WHERE user_id = 'u1' AND category = 'security'")
		.run();

	const fetched = await getUserNotificationPreferences(env, "u1");
	assert.deepEqual(fetched.find((pref) => pref.category === "security"), {
		category: "security",
		inAppEnabled: true,
		pushEnabled: true,
		locked: true,
	});

	const effectiveSecurity = await getEffectivePreferencesForUsers(env, ["u1"], "security");
	assert.deepEqual(effectiveSecurity.get("u1"), { inAppEnabled: true, pushEnabled: true });

	const effectiveDrive = await getEffectivePreferencesForUsers(env, ["u1"], "drive");
	assert.deepEqual(effectiveDrive.get("u1"), { inAppEnabled: false, pushEnabled: false });
});
