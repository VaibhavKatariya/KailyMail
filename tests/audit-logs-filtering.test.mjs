import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("audit-logs-filtering", `
	export { GET as getAuditLogs } from "./src/app/api/audit-logs/route.ts";
	export { GET as getActivity } from "./src/app/api/activity/route.ts";
	export { POST as loginPost } from "./src/app/api/auth/login/route.ts";
	export { PATCH as spamPatch } from "./src/app/api/settings/spam/route.ts";
	export { createSession } from "./src/lib/auth/session.ts";
	export { hashPassword } from "./src/lib/auth/password.ts";
`, {
	mocks: {
		"next/headers": "export async function cookies() { return { get: () => undefined }; }",
	},
});

async function fixture(t) {
	const db = await newDatabase(t, `
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_domains, can_manage_mailboxes, created_by_user_id, created_at) VALUES
			('owner', 'owner@example.com', '${app.hashPassword("secret1234")}', 'Owner', 'admin', 1, 1, 1, 1, NULL, 1000),
			('user_admin', 'useradmin@example.com', 'hash', 'User Admin', 'admin', 0, 1, 0, 0, 'owner', 1000),
			('domain_admin', 'domainadmin@example.com', 'hash', 'Domain Admin', 'admin', 0, 0, 1, 0, 'owner', 1000),
			('alice', 'alice@example.com', '${app.hashPassword("alice1234")}', 'Alice', 'user', 0, 0, 0, 0, 'owner', 1000),
			('bob', 'bob@example.com', 'hash', 'Bob', 'user', 0, 0, 0, 0, 'owner', 1000);
		INSERT INTO domains (id, user_id, hostname, zone_id, status, created_at) VALUES
			('dom_1', 'owner', 'example.com', 'manual', 'active', 1000);
		INSERT INTO mailboxes (id, user_id, domain_id, local_part, type, created_at) VALUES
			('mbx_alice', 'alice', 'dom_1', 'alice', 'personal', 1000);
		INSERT INTO audit_logs (id, actor_user_id, target_user_id, mailbox_id, message_id, action, metadata, created_at) VALUES
			('aud_1', 'owner', 'owner', NULL, NULL, 'auth.login', '{"ipAddress":"1.1.1.1"}', 1700000100),
			('aud_2', 'owner', NULL, NULL, NULL, 'domain.create', '{"hostname":"example.com","domainId":"dom_1"}', 1700000200),
			('aud_3', 'alice', 'alice', NULL, NULL, 'auth.login', '{"ipAddress":"2.2.2.2"}', 1700000300),
			('aud_4', NULL, 'alice', NULL, NULL, 'auth.second_factor_failed', '{"ipAddress":"2.2.2.2"}', 1700000400),
			('aud_5', 'alice', 'bob', 'mbx_alice', NULL, 'mailbox.access', '{"permission":"read_only"}', 1700000500),
			('aud_6', 'user_admin', 'bob', NULL, NULL, 'account.update', '{"name":"Bob"}', 1700000600),
			('aud_7', 'bob', 'bob', NULL, NULL, 'settings.update', '{"setting":"spam"}', 1700000700),
			('aud_8', 'owner', 'user_admin', NULL, NULL, 'account.primary_transferred', '{}', 1700000800),
			('aud_9', NULL, NULL, NULL, NULL, 'backup.restored', '{"safetyBackupKey":"k1"}', 1700000900);
	`);
	const env = { ...db.env, KAILYMAIL_RUNTIME: "node" };
	globalThis.__kailymailNodeEnv = env;
	t.after(() => { delete globalThis.__kailymailNodeEnv; });

	const tokens = {
		owner: await app.createSession(env, "owner"),
		userAdmin: await app.createSession(env, "user_admin"),
		domainAdmin: await app.createSession(env, "domain_admin"),
		alice: await app.createSession(env, "alice"),
	};
	const call = (handler, path, token, method = "GET", body) =>
		handler(new Request(`https://mail.test${path}`, {
			method,
			headers: {
				...(token ? { Authorization: `Bearer ${token}` } : {}),
				...(body ? { "Content-Type": "application/json", Origin: "https://mail.test" } : {}),
			},
			...(body ? { body: JSON.stringify(body) } : {}),
		}));
	return { ...db, env, tokens, call };
}

test("unauthenticated, ordinary users, and non-user admins are denied audit-logs and activity", async (t) => {
	const f = await fixture(t);
	for (const handler of [app.getAuditLogs, app.getActivity]) {
		assert.equal((await f.call(handler, "/api/audit-logs", null)).status, 401);
		assert.equal((await f.call(handler, "/api/audit-logs", f.tokens.alice)).status, 403);
		assert.equal((await f.call(handler, "/api/audit-logs", f.tokens.domainAdmin)).status, 403);
	}
});

test("primary admin sees all categories and filters by action, email, dates, resource, and pagination", async (t) => {
	const f = await fixture(t);

	const allRes = await f.call(app.getAuditLogs, "/api/audit-logs", f.tokens.owner);
	assert.equal(allRes.status, 200);
	const allJson = await allRes.json();
	assert.equal(allJson.auditLogs.length, 9);

	// Exact action filter
	const domainRes = await f.call(app.getAuditLogs, "/api/audit-logs?action=domain.create", f.tokens.owner);
	assert.deepEqual((await domainRes.json()).auditLogs.map((row) => row.id), ["aud_2"]);

	// Category prefix filter
	const authCatRes = await f.call(app.getActivity, "/api/activity?action=auth", f.tokens.owner);
	assert.deepEqual((await authCatRes.json()).activities.map((row) => row.id), ["aud_4", "aud_3", "aud_1"]);

	// Email filter matches actor OR target
	const bobRes = await f.call(app.getAuditLogs, "/api/audit-logs?email=bob@example.com", f.tokens.owner);
	assert.deepEqual((await bobRes.json()).auditLogs.map((row) => row.id), ["aud_7", "aud_6", "aud_5"]);

	// Resource filter matches mailbox/domain/metadata
	const resRes = await f.call(app.getAuditLogs, "/api/audit-logs?resource=example.com", f.tokens.owner);
	assert.deepEqual((await resRes.json()).auditLogs.map((row) => row.id), ["aud_5", "aud_2"]);

	// MailboxId filter
	const mbxRes = await f.call(app.getAuditLogs, "/api/audit-logs?mailboxId=mbx_alice", f.tokens.owner);
	assert.deepEqual((await mbxRes.json()).auditLogs.map((row) => row.id), ["aud_5"]);

	// Date bounds filter
	const fromIso = new Date(1700000300 * 1000).toISOString();
	const toIso = new Date(1700000500 * 1000).toISOString();
	const rangeRes = await f.call(
		app.getAuditLogs,
		`/api/audit-logs?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
		f.tokens.owner,
	);
	assert.deepEqual((await rangeRes.json()).auditLogs.map((row) => row.id), ["aud_5", "aud_4", "aud_3"]);

	// Cursor pagination
	const page1 = await (await f.call(app.getAuditLogs, "/api/audit-logs?limit=4", f.tokens.owner)).json();
	assert.equal(page1.auditLogs.length, 4);
	assert.equal(page1.hasMore, true);
	assert.ok(page1.nextCursor);

	const page2 = await (await f.call(
		app.getAuditLogs,
		`/api/audit-logs?limit=4&cursor=${encodeURIComponent(page1.nextCursor)}`,
		f.tokens.owner,
	)).json();
	assert.equal(page2.auditLogs.length, 4);
	assert.equal(page2.hasMore, true);

	const page3 = await (await f.call(
		app.getAuditLogs,
		`/api/audit-logs?limit=4&cursor=${encodeURIComponent(page2.nextCursor)}`,
		f.tokens.owner,
	)).json();
	assert.equal(page3.auditLogs.length, 1);
	assert.equal(page3.hasMore, false);
	const combinedIds = [...page1.auditLogs, ...page2.auditLogs, ...page3.auditLogs].map((row) => row.id);
	assert.deepEqual(combinedIds, ["aud_9", "aud_8", "aud_7", "aud_6", "aud_5", "aud_4", "aud_3", "aud_2", "aud_1"]);
});

test("delegated canManageUsers admin sees scoped plain-user activity without primary admin or system events", async (t) => {
	const f = await fixture(t);
	const res = await f.call(app.getActivity, "/api/activity", f.tokens.userAdmin);
	assert.equal(res.status, 200);
	const ids = (await res.json()).activities.map((row) => row.id);
	assert.deepEqual(ids, ["aud_7", "aud_6", "aud_5", "aud_4", "aud_3"]);
	// Must never expose primary admin logins, domain ops, primary transfer, or backups
	for (const hidden of ["aud_1", "aud_2", "aud_8", "aud_9"]) {
		assert.equal(ids.includes(hidden), false, `unexpectedly exposed ${hidden}`);
	}
});

test("auth failures and settings updates emit append-only audit logs", async (t) => {
	const f = await fixture(t);
	const badLogin = await f.call(app.loginPost, "/api/auth/login", null, "POST", {
		email: "alice@example.com",
		password: "wrong-password",
	});
	assert.equal(badLogin.status, 401);

	const spamRes = await f.call(app.spamPatch, "/api/settings/spam", f.tokens.alice, "PATCH", {
		enabled: true,
		strictness: "normal",
	});
	assert.equal(spamRes.status, 200);

	const failedLogs = await (await f.call(app.getAuditLogs, "/api/audit-logs?action=auth.failed", f.tokens.owner)).json();
	assert.equal(failedLogs.auditLogs.length, 1);
	assert.equal(failedLogs.auditLogs[0].targetEmail, "alice@example.com");

	const settingsLogs = await (await f.call(app.getAuditLogs, "/api/audit-logs?action=settings.update&email=alice@example.com", f.tokens.owner)).json();
	assert.equal(settingsLogs.auditLogs.length, 1);
	assert.match(settingsLogs.auditLogs[0].metadata, /"setting":"spam"/);
});
