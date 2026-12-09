import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("account-transfer-and-scoping", `
	export { GET as listAccounts, POST as createAccount, DELETE as deleteAccounts } from "./src/app/api/accounts/route.ts";
	export { GET as getAccount, PATCH as patchAccount } from "./src/app/api/accounts/[id]/route.ts";
	export { POST as restoreAccount } from "./src/app/api/accounts/[id]/restore/route.ts";
	export { POST as transferPrimary } from "./src/app/api/accounts/[id]/transfer-primary/route.ts";
	export { GET as v1ListAccounts, POST as v1CreateAccount } from "./src/app/api/v1/accounts/route.ts";
	export { GET as v1GetAccount, PATCH as v1PatchAccount } from "./src/app/api/v1/accounts/[id]/route.ts";
	export { createSession } from "./src/lib/auth/session.ts";
	export { hashPassword } from "./src/lib/auth/password.ts";
	export { generateApiKey } from "./src/lib/api-keys.ts";
	export { createStepUpGrant } from "./src/lib/auth/webauthn/grants.ts";
`);

async function setup(t) {
	const fixture = await newDatabase(t);
	const hash = app.hashPassword("correct horse");
	const insertUser = fixture.sqlite.prepare(`
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_mailboxes, created_by_user_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
	`);
	insertUser.run("primary", "primary@team.test", hash, "Primary", "admin", 1, 0, 0, null);
	insertUser.run("next-admin", "next@team.test", hash, "Next Admin", "admin", 0, 1, 0, "primary");
	insertUser.run("member-a", "a@team.test", hash, "Member A", "user", 0, 0, 0, "primary");
	insertUser.run("member-b", "b@team.test", hash, "Member B", "user", 0, 0, 0, "next-admin");
	insertUser.run("external-admin", "ext@other.test", hash, "External", "admin", 0, 0, 0, null);

	fixture.sqlite.exec(`
		INSERT INTO domains (id, user_id, hostname, zone_id, status, created_at) VALUES
			('d-team', 'primary', 'team.test', 'manual', 'active', 1),
			('d-other', 'external-admin', 'other.test', 'manual', 'active', 1);
		INSERT INTO mailboxes (id, user_id, domain_id, local_part, display_name, type, created_at) VALUES
			('m-primary', 'primary', 'd-team', 'primary', 'Primary', 'personal', 1),
			('m-next', 'next-admin', 'd-team', 'next', 'Next Admin', 'personal', 1);
	`);

	globalThis.__kailymailNodeEnv = fixture.env;
	t.after(() => { delete globalThis.__kailymailNodeEnv; });

	const primaryToken = await app.createSession(fixture.env, "primary");
	const nextToken = await app.createSession(fixture.env, "next-admin");

	const primaryKey = await app.generateApiKey();
	const nextKey = await app.generateApiKey();
	const addKey = fixture.sqlite.prepare("INSERT INTO api_keys (id, user_id, name, prefix, key_hash, key_sha256, scopes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1)");
	addKey.run("k-primary", "primary", "Primary Key", primaryKey.prefix, primaryKey.hash, primaryKey.sha256, '["accounts"]');
	addKey.run("k-next", "next-admin", "Next Key", nextKey.prefix, nextKey.hash, nextKey.sha256, '["accounts"]');

	const req = (token, path, method = "GET", body) => new Request(`https://mail.test${path}`, {
		method,
		headers: {
			Authorization: `Bearer ${token}`,
			Origin: "https://mail.test",
			...(body !== undefined ? { "Content-Type": "application/json" } : {}),
		},
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});

	return { ...fixture, primaryToken, nextToken, primaryKey, nextKey, req };
}

const ctx = (id) => ({ params: Promise.resolve({ id }) });

test("transfer-primary transfers team createdByUserId and team domains without touching external domains, and emits audit log", async (t) => {
	const f = await setup(t);
	const stepUpToken = await app.createStepUpGrant(f.env, {
		userId: "primary",
		sessionToken: f.primaryToken,
		action: "admin.transfer_primary",
		targetUserId: "next-admin",
		expectedActorSecurityVersion: 0,
	});
	const res = await app.transferPrimary(
		f.req(f.primaryToken, "/api/accounts/next-admin/transfer-primary", "POST", { stepUpToken }),
		ctx("next-admin"),
	);
	assert.equal(res.status, 200);

	const usersById = Object.fromEntries(
		f.sqlite.prepare("SELECT id, is_primary_admin, created_by_user_id FROM users").all().map((r) => [r.id, r]),
	);
	assert.equal(usersById["next-admin"].is_primary_admin, 1);
	assert.equal(usersById["next-admin"].created_by_user_id, null);
	assert.equal(usersById["primary"].is_primary_admin, 0);
	assert.equal(usersById["primary"].created_by_user_id, "next-admin");
	assert.equal(usersById["member-a"].created_by_user_id, "next-admin");
	assert.equal(usersById["member-b"].created_by_user_id, "next-admin");
	assert.equal(usersById["external-admin"].created_by_user_id, null);

	const domainsById = Object.fromEntries(
		f.sqlite.prepare("SELECT id, user_id FROM domains").all().map((r) => [r.id, r]),
	);
	assert.equal(domainsById["d-team"].user_id, "next-admin");
	assert.equal(domainsById["d-other"].user_id, "external-admin");

	const audit = f.sqlite.prepare("SELECT action, actor_user_id, target_user_id FROM audit_logs WHERE action = 'account.primary_transferred'").get();
	assert.equal(audit.actor_user_id, "primary");
	assert.equal(audit.target_user_id, "next-admin");

	// Old primary's admin API key was revoked; new primary's key can create and manage accounts on transferred team domain.
	assert.equal((await app.v1ListAccounts(f.req(f.primaryKey.fullKey, "/api/v1/accounts"))).status, 401);
	const created = await app.v1CreateAccount(
		f.req(f.nextKey.fullKey, "/api/v1/accounts", "POST", { username: "carol", domainId: "d-team", password: "password-123" }),
	);
	assert.equal(created.status, 201);
	const foreign = await app.v1CreateAccount(
		f.req(f.nextKey.fullKey, "/api/v1/accounts", "POST", { username: "carol", domainId: "d-other", password: "password-123" }),
	);
	assert.equal(foreign.status, 404);
});

test("account mutations respect role hierarchy across team accounts and emit audit logs", async (t) => {
	const f = await setup(t);

	// Delegated canManageUsers admin ('next-admin') can manage member-a (created by primary), but NOT primary or external-admin.
	const patchMember = await app.patchAccount(
		f.req(f.nextToken, "/api/accounts/member-a", "PATCH", {
			name: "Member A Updated",
			role: "user",
			disabled: true,
			canManageMailboxes: true,
		}),
		ctx("member-a"),
	);
	assert.equal(patchMember.status, 200);

	const patchPrimary = await app.patchAccount(
		f.req(f.nextToken, "/api/accounts/primary", "PATCH", {
			name: "Hijack",
			role: "admin",
			disabled: false,
			canManageMailboxes: false,
		}),
		ctx("primary"),
	);
	assert.equal(patchPrimary.status, 403);

	const v1GetMember = await app.v1GetAccount(f.req(f.nextKey.fullKey, "/api/v1/accounts/member-a"), ctx("member-a"));
	assert.equal(v1GetMember.status, 200);
	const v1PatchPrimary = await app.v1PatchAccount(
		f.req(f.nextKey.fullKey, "/api/v1/accounts/primary", "PATCH", {
			name: "Hijack",
			role: "admin",
			disabled: false,
			canManageMailboxes: false,
		}),
		ctx("primary"),
	);
	assert.equal(v1PatchPrimary.status, 403);

	// Soft delete + restore via /api/accounts and /api/accounts/[id]/restore
	const delRes = await app.deleteAccounts(
		f.req(f.nextToken, "/api/accounts", "DELETE", { ids: ["member-a"] }),
	);
	assert.equal(delRes.status, 200);

	const restoreRes = await app.restoreAccount(
		f.req(f.nextToken, "/api/accounts/member-a/restore", "POST"),
		ctx("member-a"),
	);
	assert.equal(restoreRes.status, 200);

	const actions = f.sqlite.prepare("SELECT action FROM audit_logs ORDER BY created_at, id").all().map((r) => r.action);
	for (const expected of ["account.disable", "permission.change", "account.update", "account.delete", "account.restore"]) {
		assert.ok(actions.includes(expected), `expected audit action ${expected}, got ${actions.join(", ")}`);
	}
});
