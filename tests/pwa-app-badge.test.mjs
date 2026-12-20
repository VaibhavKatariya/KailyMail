import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "public/sw.js"), "utf8");

function countsResponse(unread) {
	return new Response(JSON.stringify({ counts: { folders: { inbox: { total: 10, unread } } } }), {
		status: 200,
		headers: { "Content-Type": "application/json" },
	});
}

async function push({ fetchImpl, visible = false, clientUrl = "https://mail.example.com/inbox", payload = { title: "Ada", body: "Lunch?" } }) {
	const listeners = new Map();
	const calls = { fetch: [], notifications: [], badge: [] };
	const self = {
		addEventListener: (type, listener) => listeners.set(type, listener),
		location: { origin: "https://mail.example.com" },
		clients: { matchAll: async () => [{ visibilityState: visible ? "visible" : "hidden", url: clientUrl }] },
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
		return fetchImpl();
	};
	vm.runInNewContext(source, { self, fetch, URL, Promise });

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

test("a hidden push sets the badge to the all-mailbox inbox unread count", async () => {
	const calls = await push({ fetchImpl: () => countsResponse(7) });
	assert.deepEqual(calls.badge, [["set", 7]]);
	assert.equal(calls.fetch.length, 1);
	assert.equal(calls.fetch[0].url, "/api/messages/counts");
	assert.equal(calls.fetch[0].init.credentials, "include");
	assert.equal(calls.notifications.length, 1);
	assert.equal(calls.notifications[0].title, "Ada");
});

test("a zero unread count clears the badge", async () => {
	const calls = await push({ fetchImpl: () => countsResponse(0) });
	assert.deepEqual(calls.badge, [["clear"]]);
	assert.equal(calls.notifications.length, 1);
});

test("an unauthorized counts response leaves the badge untouched", async () => {
	const calls = await push({ fetchImpl: () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }) });
	assert.equal(calls.fetch.length, 1);
	assert.deepEqual(calls.badge, []);
	assert.equal(calls.notifications.length, 1);
});

test("a failed counts fetch leaves the badge untouched", async () => {
	const calls = await push({
		fetchImpl: () => {
			throw new TypeError("Failed to fetch");
		},
	});
	assert.equal(calls.fetch.length, 1);
	assert.deepEqual(calls.badge, []);
	assert.equal(calls.notifications.length, 1);
});

test("a visible window matching the route suppresses the notification but still syncs the badge", async () => {
	const calls = await push({ fetchImpl: () => countsResponse(3), visible: true, clientUrl: "https://mail.example.com/inbox" });
	assert.equal(calls.fetch.length, 1);
	assert.equal(calls.fetch[0].url, "/api/messages/counts");
	assert.deepEqual(calls.badge, [["set", 3]]);
	assert.deepEqual(calls.notifications, []);
});

test("urgent, security, and calendar pushes still show when a window is visible", async () => {
	for (const payload of [
		{ title: "Alert", body: "Sign-in", category: "security", url: "/inbox" },
		{ title: "Meeting", body: "Starts now", category: "calendar", url: "/inbox" },
		{ title: "Urgent", body: "Act now", urgency: "high", url: "/inbox" },
	]) {
		const calls = await push({ fetchImpl: () => countsResponse(2), visible: true, clientUrl: "https://mail.example.com/inbox", payload });
		assert.deepEqual(calls.badge, [["set", 2]]);
		assert.equal(calls.notifications.length, 1);
		assert.equal(calls.notifications[0].title, payload.title);
	}
});
