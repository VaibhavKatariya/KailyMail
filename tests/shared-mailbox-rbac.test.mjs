import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("shared-mailbox-rbac", `
	export * as mailboxesRoute from "./src/app/api/mailboxes/route.ts";
	export * as mailboxDetailRoute from "./src/app/api/mailboxes/[id]/route.ts";
	export * as mailboxAccessRoute from "./src/app/api/mailboxes/[id]/access/route.ts";
	export * as forwardingRoute from "./src/app/api/settings/forwarding/route.ts";
	export { getMailboxAccessLevel, listMailboxSenders } from "./src/lib/mailboxes/access.ts";
	export { getAuthorizedSenderAddress } from "./src/lib/email/sender.ts";
	export { createSession } from "./src/lib/auth/session.ts";
	export { hashPassword } from "./src/lib/auth/password.ts";
	export { SHARED_INBOX_PERMISSIONS } from "./src/app/(admin)/mailboxes/[id]/utils.ts";
`);

async function setup(t) {
	const fixture = await newDatabase(t);
	const hash = app.hashPassword("correct horse");
	const insertUser = fixture.sqlite.prepare(`
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_mailboxes, disabled, deleted_at, created_by_user_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
	`);
	insertUser.run("primary", "primary@one.test", hash, "Primary", "admin", 1, 0, 0, 0, null, null);
	insertUser.run("manager", "manager@one.test", hash, "Manager", "admin", 0, 1, 0, 0, null, "primary");
	insertUser.run("mbx-admin", "mbx@one.test", hash, "Mailbox Admin", "admin", 0, 0, 1, 0, null, "primary");
	insertUser.run("sam", "sam@one.test", hash, "Sam", "user", 0, 0, 0, 0, null, "manager");
	insertUser.run("disabled-u", "disabled@one.test", hash, "Disabled", "user", 0, 0, 0, 1, null, "primary");
	insertUser.run("deleted-u", "deleted@one.test", hash, "Deleted", "user", 0, 0, 0, 0, 100, "primary");

	fixture.sqlite.exec(`
		INSERT INTO domains (id, user_id, hostname, zone_id, status, created_at) VALUES
			('d1', 'primary', 'one.test', 'manual', 'active', 1);
		INSERT INTO mailboxes (id, user_id, domain_id, local_part, display_name, type, use_all_domains, disabled, created_at) VALUES
			('m-primary', 'primary', 'd1', 'primary', 'Primary', 'personal', 0, 0, 1),
			('m-shared-primary', 'primary', 'd1', 'support', 'Support', 'shared', 0, 0, 1),
			('m-shared-other', 'mbx-admin', 'd1', 'help', 'Help', 'shared', 0, 0, 1);
	`);

	globalThis.__kailymailNodeEnv = fixture.env;
	t.after(() => { delete globalThis.__kailymailNodeEnv; });

	const tokens = {
		primary: await app.createSession(fixture.env, "primary"),
		manager: await app.createSession(fixture.env, "manager"),
		mbxAdmin: await app.createSession(fixture.env, "mbx-admin"),
		sam: await app.createSession(fixture.env, "sam"),
	};

	const req = (token, path, method = "GET", body) => new Request(`https://mail.test${path}`, {
		method,
		headers: {
			Authorization: `Bearer ${token}`,
			Origin: "https://mail.test",
			...(body !== undefined ? { "Content-Type": "application/json" } : {}),
		},
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});

	return { ...fixture, tokens, req };
}

const ctx = (id) => ({ params: Promise.resolve({ id }) });

test("shared mailbox access lists active team users and supports 4-level RBAC POST/PATCH/DELETE with audit logs", async (t) => {
	const f = await setup(t);

	// Primary admin can manage a shared mailbox created by another team admin ('m-shared-other')
	const getRes = await f.req && await app.mailboxAccessRoute.GET(
		f.req(f.tokens.primary, "/api/mailboxes/m-shared-other/access"),
		ctx("m-shared-other"),
	);
	assert.equal(getRes.status, 200);
	const body = await getRes.json();
	const availableIds = body.availableUsers.map((u) => u.id).sort();
	// Sam (created by manager, not primary!) and primary are active; disabled-u, deleted-u, and owner mbx-admin are excluded.
	assert.deepEqual(availableIds, ["manager", "primary", "sam"]);

	// Non-primary admin without ownership cannot manage primary admin's shared mailbox
	assert.equal(
		(await app.mailboxAccessRoute.GET(f.req(f.tokens.mbxAdmin, "/api/mailboxes/m-shared-primary/access"), ctx("m-shared-primary"))).status,
		404,
	);
	assert.equal(
		(await app.mailboxAccessRoute.GET(f.req(f.tokens.manager, "/api/mailboxes/m-shared-other/access"), ctx("m-shared-other"))).status,
		404,
	);

	// POST assigns read_only to sam (created by manager, indirectly in team)
	const postRes = await app.mailboxAccessRoute.POST(
		f.req(f.tokens.primary, "/api/mailboxes/m-shared-other/access", "POST", { userId: "sam", permission: "read_only" }),
		ctx("m-shared-other"),
	);
	assert.equal(postRes.status, 200);
	let level = await app.getMailboxAccessLevel(f.db, { id: "sam", role: "user" }, "m-shared-other");
	assert.equal(level.permission, "read_only");
	assert.equal(level.canRead, true);
	assert.equal(level.canSendOnBehalf, false);
	assert.equal(level.canSendAs, false);
	assert.equal(level.canManage, false);
	await assert.rejects(app.getAuthorizedSenderAddress(f.env, { userId: "sam", mailboxId: "m-shared-other", from: "help@one.test" }));

	// PATCH to send_on_behalf
	const patchBehalf = await app.mailboxAccessRoute.PATCH(
		f.req(f.tokens.primary, "/api/mailboxes/m-shared-other/access", "PATCH", { userId: "sam", permission: "send_on_behalf" }),
		ctx("m-shared-other"),
	);
	assert.equal(patchBehalf.status, 200);
	const behalfSender = await app.getAuthorizedSenderAddress(f.env, { userId: "sam", mailboxId: "m-shared-other", from: "help@one.test" });
	assert.match(behalfSender.fromAddr, /Sam on behalf of Help/);

	// PATCH to send_as
	const patchAs = await app.mailboxAccessRoute.PATCH(
		f.req(f.tokens.primary, "/api/mailboxes/m-shared-other/access", "PATCH", { userId: "sam", permission: "send_as" }),
		ctx("m-shared-other"),
	);
	assert.equal(patchAs.status, 200);
	const asSender = await app.getAuthorizedSenderAddress(f.env, { userId: "sam", mailboxId: "m-shared-other", from: "help@one.test" });
	assert.equal(asSender.fromAddr, '"Help" <help@one.test>');

	// PATCH to full_access
	const patchFull = await app.mailboxAccessRoute.PATCH(
		f.req(f.tokens.primary, "/api/mailboxes/m-shared-other/access", "PATCH", { userId: "sam", permission: "full_access" }),
		ctx("m-shared-other"),
	);
	assert.equal(patchFull.status, 200);
	level = await app.getMailboxAccessLevel(f.db, { id: "sam", role: "user" }, "m-shared-other");
	assert.equal(level.canManage, true);

	// PATCH non-member returns 404
	assert.equal(
		(await app.mailboxAccessRoute.PATCH(
			f.req(f.tokens.primary, "/api/mailboxes/m-shared-other/access", "PATCH", { userId: "manager", permission: "read_only" }),
			ctx("m-shared-other"),
		)).status,
		404,
	);

	// DELETE revokes access
	const delRes = await app.mailboxAccessRoute.DELETE(
		f.req(f.tokens.primary, "/api/mailboxes/m-shared-other/access?userId=sam", "DELETE"),
		ctx("m-shared-other"),
	);
	assert.equal(delRes.status, 200);
	assert.equal(await app.getMailboxAccessLevel(f.db, { id: "sam", role: "user" }, "m-shared-other"), null);

	const actions = f.sqlite.prepare("SELECT action FROM audit_logs ORDER BY created_at, id").all().map((r) => r.action);
	assert.equal(actions.filter((a) => a === "mailbox.access").length, 4);
	assert.ok(actions.includes("mailbox.access_revoked"));
});

test("mailbox CRUD emits audit logs and UI exposes all 4 permission options", async (t) => {
	const f = await setup(t);
	assert.deepEqual(
		app.SHARED_INBOX_PERMISSIONS.map((p) => p.value),
		["read_only", "send_on_behalf", "send_as", "full_access"],
	);

	const createRes = await app.mailboxesRoute.POST(
		f.req(f.tokens.primary, "/api/mailboxes", "POST", { domainId: "d1", localPart: "billing", displayName: "Billing", type: "shared" }),
	);
	assert.equal(createRes.status, 200);
	const created = await createRes.json();

	const patchRes = await app.mailboxDetailRoute.PATCH(
		f.req(f.tokens.primary, `/api/mailboxes/${created.id}`, "PATCH", { displayName: "Billing Desk" }),
		ctx(created.id),
	);
	assert.equal(patchRes.status, 200);

	const delRes = await app.mailboxDetailRoute.DELETE(
		f.req(f.tokens.primary, `/api/mailboxes/${created.id}`, "DELETE"),
		ctx(created.id),
	);
	assert.equal(delRes.status, 200);

	const actions = f.sqlite.prepare("SELECT action FROM audit_logs").all().map((r) => r.action);
	for (const expected of ["mailbox.create", "mailbox.update", "mailbox.delete"]) {
		assert.ok(actions.includes(expected), `expected ${expected}`);
	}
});

test("personal forwarding API sets, removes, and logs settings.update; settings UI wires ForwardingEmailForm", async (t) => {
	const f = await setup(t);
	const setRes = await app.forwardingRoute.PATCH(
		f.req(f.tokens.sam, "/api/settings/forwarding", "PATCH", { forwardingEmail: "sam-ext@example.net", password: "correct horse" }),
	);
	assert.equal(setRes.status, 200);
	assert.equal((await setRes.json()).forwardingEmail, "sam-ext@example.net");

	const clearRes = await app.forwardingRoute.PATCH(
		f.req(f.tokens.sam, "/api/settings/forwarding", "PATCH", { forwardingEmail: "", password: "correct horse" }),
	);
	assert.equal(clearRes.status, 200);
	assert.equal((await clearRes.json()).forwardingEmail, null);

	const updates = f.sqlite.prepare("SELECT action FROM audit_logs WHERE action = 'settings.update'").all();
	assert.equal(updates.length, 2);

	const accountSettingsSrc = readFileSync(new URL("../src/components/settings/account-settings.tsx", import.meta.url), "utf8");
	const forwardingFormSrc = readFileSync(new URL("../src/components/settings/forwarding-email-form.tsx", import.meta.url), "utf8");
	assert.match(accountSettingsSrc, /ForwardingEmailForm/);
	assert.match(forwardingFormSrc, /action="profile\.recovery_email"/);
	assert.match(forwardingFormSrc, /Remove forwarding/);
});
