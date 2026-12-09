import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";
import { memoryBucket } from "./helpers/memory-bucket.mjs";

const { app, newDatabase } = await loadApp("team-features-e2e", `
	export * as accountsRoute from "./src/app/api/accounts/route.ts";
	export * as accountDetailRoute from "./src/app/api/accounts/[id]/route.ts";
	export * as mailboxesRoute from "./src/app/api/mailboxes/route.ts";
	export * as mailboxDetailRoute from "./src/app/api/mailboxes/[id]/route.ts";
	export * as mailboxAccessRoute from "./src/app/api/mailboxes/[id]/access/route.ts";
	export * as messagesRoute from "./src/app/api/messages/route.ts";
	export * as messageDetailRoute from "./src/app/api/messages/[messageId]/route.ts";
	export * as messageStarRoute from "./src/app/api/messages/[messageId]/star/route.ts";
	export * as sendRoute from "./src/app/api/send/route.ts";
	export * as domainsRoute from "./src/app/api/domains/route.ts";
	export * as domainDetailRoute from "./src/app/api/domains/[id]/route.ts";
	export * as v1DomainsRoute from "./src/app/api/v1/domains/route.ts";
	export * as auditLogsRoute from "./src/app/api/audit-logs/route.ts";
	export * as brandingRoute from "./src/app/api/branding/route.ts";
	export * as forwardingRoute from "./src/app/api/settings/forwarding/route.ts";
	export * as bookingRoute from "./src/app/api/booking/route.ts";
	export * as bookingDetailRoute from "./src/app/api/booking/[eventId]/route.ts";
	export * as loginRoute from "./src/app/api/auth/login/route.ts";
	export * as mfaVerifyRoute from "./src/app/api/auth/mfa/verify/route.ts";
	export { getAuthorizedSenderAddress } from "./src/lib/email/sender.ts";
	export { createSession } from "./src/lib/auth/session.ts";
	export { hashPassword } from "./src/lib/auth/password.ts";
	export { createStepUpGrant } from "./src/lib/auth/webauthn/grants.ts";
	export { createLoginChallenge } from "./src/lib/auth/login-challenge.ts";
	export { generateTotpSecret, totp } from "./src/lib/auth/totp.ts";
`, {
	mocks: {
		"next/headers": `
			export async function cookies() {
				const token = globalThis.__testCookieSession;
				return { get: (name) => (name === "ep_session" && token ? { value: token } : undefined) };
			}
		`,
	},
});

async function setupTeam(t) {
	const fixture = await newDatabase(t, `
		INSERT INTO license_settings (id, instance_id, plan, state, seat_limit, updated_at)
		VALUES ('default', 'inst-legacy', 'community', 'expired', 1, 1);
	`);
	const password = "correct horse battery";
	const hash = app.hashPassword(password);
	const insertUser = fixture.sqlite.prepare(`
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_domains, can_manage_mailboxes, calendar_enabled, created_by_user_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1)
	`);
	insertUser.run("primary", "primary@kailymail.test", hash, "Primary Admin", "admin", 1, 1, 1, 1, null);
	insertUser.run("user-admin", "useradmin@kailymail.test", hash, "User Admin", "admin", 0, 1, 0, 0, "primary");
	insertUser.run("domain-admin", "domainadmin@kailymail.test", hash, "Domain Admin", "admin", 0, 0, 1, 0, "primary");
	insertUser.run("mbx-admin", "mbxadmin@kailymail.test", hash, "Mailbox Admin", "admin", 0, 0, 0, 1, "primary");
	insertUser.run("alice", "alice@kailymail.test", hash, "Alice", "user", 0, 0, 0, 0, "primary");
	insertUser.run("bob", "bob@kailymail.test", hash, "Bob", "user", 0, 0, 0, 0, "user-admin");

	fixture.sqlite.exec(`
		INSERT INTO domains (id, user_id, hostname, zone_id, status, receiving_provider, sending_provider, dns_skipped, created_at)
		VALUES ('d1', 'primary', 'kailymail.test', 'manual', 'active', 'none', 'none', 1, 1);
		INSERT INTO mailboxes (id, user_id, domain_id, local_part, display_name, type, use_all_domains, disabled, created_at)
		VALUES
			('mbx-primary', 'primary', 'd1', 'primary', 'Primary Admin', 'personal', 0, 0, 1),
			('mbx-alice', 'alice', 'd1', 'alice', 'Alice', 'personal', 0, 0, 1),
			('mbx-bob', 'bob', 'd1', 'bob', 'Bob', 'personal', 0, 0, 1);
	`);

	const bucket = memoryBucket();
	const env = { ...fixture.env, BUCKET: bucket, KAILYMAIL_RUNTIME: "node", APP_URL: "https://kailymail.test" };
	globalThis.__kailymailNodeEnv = env;
	t.after(() => {
		delete globalThis.__kailymailNodeEnv;
		delete globalThis.__testCookieSession;
	});

	const tokens = {
		primary: await app.createSession(env, "primary"),
		userAdmin: await app.createSession(env, "user-admin"),
		domainAdmin: await app.createSession(env, "domain-admin"),
		mbxAdmin: await app.createSession(env, "mbx-admin"),
		alice: await app.createSession(env, "alice"),
		bob: await app.createSession(env, "bob"),
	};

	const req = (path, { method = "GET", token, body, formData, origin = "https://kailymail.test" } = {}) => {
		const headers = new Headers();
		if (token) headers.set("Authorization", `Bearer ${token}`);
		if (origin) headers.set("Origin", origin);
		if (body !== undefined) headers.set("Content-Type", "application/json");
		return new Request(`https://kailymail.test${path}`, {
			method,
			headers,
			...(body !== undefined ? { body: JSON.stringify(body) } : {}),
			...(formData !== undefined ? { body: formData } : {}),
		});
	};

	return { ...fixture, env, bucket, password, tokens, req };
}

const ctx = (params) => ({ params: Promise.resolve(params) });

test("unlimited account creation ignores legacy license_settings and enforces admin delegation", async (t) => {
	const f = await setupTeam(t);

	// Legacy license_settings has plan='community', state='expired', seat_limit=1, yet 6 users already exist.
	const listRes = await app.accountsRoute.GET(f.req("/api/accounts", { token: f.tokens.primary }));
	assert.equal(listRes.status, 200);
	const listBody = await listRes.json();
	assert.equal(listBody.seats.limit, null);
	assert.equal(listBody.seats.used, 6);

	// Primary admin creates multiple additional user accounts without hitting any seat limit.
	for (const username of ["carol", "dave"]) {
		const res = await app.accountsRoute.POST(f.req("/api/accounts", {
			method: "POST",
			token: f.tokens.primary,
			body: { username, domainId: "d1", password: "another-long-password", role: "user", useAllDomains: true, aliases: [] },
		}));
		assert.equal(res.status, 201);
	}

	// Delegated canManageUsers admin can also create user accounts, but NOT admin accounts.
	const delegatedUserRes = await app.accountsRoute.POST(f.req("/api/accounts", {
		method: "POST",
		token: f.tokens.userAdmin,
		body: { username: "erin", domainId: "d1", password: "another-long-password", role: "user", useAllDomains: true, aliases: [] },
	}));
	assert.equal(delegatedUserRes.status, 201);

	const delegatedAdminRes = await app.accountsRoute.POST(f.req("/api/accounts", {
		method: "POST",
		token: f.tokens.userAdmin,
		body: { username: "frank", domainId: "d1", password: "another-long-password", role: "admin", useAllDomains: true, aliases: [] },
	}));
	assert.equal(delegatedAdminRes.status, 403);

	// Ordinary user and mailbox-only admin are denied 403.
	for (const token of [f.tokens.alice, f.tokens.mbxAdmin, f.tokens.domainAdmin]) {
		const denied = await app.accountsRoute.POST(f.req("/api/accounts", {
			method: "POST",
			token,
			body: { username: "blocked", domainId: "d1", password: "another-long-password", role: "user", useAllDomains: true, aliases: [] },
		}));
		assert.equal(denied.status, 403);
	}
});

test("shared mailbox creation, 4-level RBAC, permission updates, and immediate revocation", async (t) => {
	const f = await setupTeam(t);

	// Ordinary user cannot create shared mailboxes.
	const deniedCreate = await app.mailboxesRoute.POST(f.req("/api/mailboxes", {
		method: "POST",
		token: f.tokens.alice,
		body: { domainId: "d1", localPart: "nope", displayName: "Nope", type: "shared" },
	}));
	assert.equal(deniedCreate.status, 403);

	// Authorized admin creates shared mailbox.
	const createRes = await app.mailboxesRoute.POST(f.req("/api/mailboxes", {
		method: "POST",
		token: f.tokens.mbxAdmin,
		body: { domainId: "d1", localPart: "support", displayName: "Support Desk", type: "shared" },
	}));
	assert.equal(createRes.status, 200);
	const createdMailbox = await createRes.json();
	assert.equal(createdMailbox.type, "shared");
	const mailbox = { id: createdMailbox.id };

	// Seed an inbound message in the shared mailbox.
	f.sqlite.prepare(`
		INSERT INTO messages (id, user_id, mailbox_id, direction, from_addr, to_addr, subject, text_body, status, read, starred, created_at)
		VALUES ('msg-shared-1', 'mbx-admin', ?, 'inbound', 'customer@example.net', 'support@kailymail.test', 'Help', 'Body text', 'received', 0, 0, 100)
	`).run(mailbox.id);

	// Ordinary user without access cannot list, read, or manage sharing.
	assert.equal((await app.messagesRoute.GET(f.req(`/api/messages?mailboxId=${mailbox.id}`, { token: f.tokens.alice }))).status, 404);
	assert.equal((await app.messageDetailRoute.GET(f.req("/api/messages/msg-shared-1", { token: f.tokens.alice }), ctx({ messageId: "msg-shared-1" }))).status, 404);
	assert.equal((await app.mailboxAccessRoute.GET(f.req(`/api/mailboxes/${mailbox.id}/access`, { token: f.tokens.alice }), ctx({ id: mailbox.id }))).status, 403);
	assert.equal((await app.mailboxAccessRoute.POST(f.req(`/api/mailboxes/${mailbox.id}/access`, {
		method: "POST",
		token: f.tokens.alice,
		body: { userId: "bob", permission: "read_only" },
	}), ctx({ id: mailbox.id }))).status, 403);

	// 1. read_only: can read messages, CANNOT star/mutate, CANNOT send, CANNOT manage mailbox settings.
	const grantReadOnly = await app.mailboxAccessRoute.POST(f.req(`/api/mailboxes/${mailbox.id}/access`, {
		method: "POST",
		token: f.tokens.mbxAdmin,
		body: { userId: "alice", permission: "read_only" },
	}), ctx({ id: mailbox.id }));
	assert.equal(grantReadOnly.status, 200);

	const listReadOnly = await app.messagesRoute.GET(f.req(`/api/messages?mailboxId=${mailbox.id}`, { token: f.tokens.alice }));
	assert.equal(listReadOnly.status, 200);
	assert.equal((await listReadOnly.json()).messages.length, 1);
	assert.equal((await app.messageDetailRoute.GET(f.req("/api/messages/msg-shared-1", { token: f.tokens.alice }), ctx({ messageId: "msg-shared-1" }))).status, 200);
	assert.equal((await app.messageStarRoute.POST(f.req("/api/messages/msg-shared-1/star", { method: "POST", token: f.tokens.alice }), ctx({ messageId: "msg-shared-1" }))).status, 403);
	assert.equal((await app.mailboxDetailRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}`, {
		method: "PATCH",
		token: f.tokens.alice,
		body: { displayName: "Hacked" },
	}), ctx({ id: mailbox.id }))).status, 404);
	await assert.rejects(app.getAuthorizedSenderAddress(f.env, { userId: "alice", mailboxId: mailbox.id, from: "support@kailymail.test" }));
	const deniedSend = await app.sendRoute.POST(f.req("/api/send", {
		method: "POST",
		token: f.tokens.alice,
		body: { mailboxId: mailbox.id, from: "support@kailymail.test", to: "customer@example.net", subject: "Hi", text: "Hello" },
	}));
	assert.equal(deniedSend.status, 403);

	// 2. send_on_behalf: can read, can star, can send on behalf ("Alice on behalf of Support Desk"), still CANNOT manage mailbox settings.
	assert.equal((await app.mailboxAccessRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}/access`, {
		method: "PATCH",
		token: f.tokens.mbxAdmin,
		body: { userId: "alice", permission: "send_on_behalf" },
	}), ctx({ id: mailbox.id }))).status, 200);
	const behalfSender = await app.getAuthorizedSenderAddress(f.env, { userId: "alice", mailboxId: mailbox.id, from: "support@kailymail.test" });
	assert.equal(behalfSender.fromAddr, '"Alice on behalf of Support Desk" <support@kailymail.test>');
	assert.equal((await app.messageStarRoute.POST(f.req("/api/messages/msg-shared-1/star", { method: "POST", token: f.tokens.alice }), ctx({ messageId: "msg-shared-1" }))).status, 200);
	assert.equal((await app.mailboxDetailRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}`, {
		method: "PATCH",
		token: f.tokens.alice,
		body: { displayName: "No Settings" },
	}), ctx({ id: mailbox.id }))).status, 404);

	// 3. send_as: sends directly as Support Desk without "on behalf of", still CANNOT manage mailbox settings.
	assert.equal((await app.mailboxAccessRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}/access`, {
		method: "PATCH",
		token: f.tokens.mbxAdmin,
		body: { userId: "alice", permission: "send_as" },
	}), ctx({ id: mailbox.id }))).status, 200);
	const asSender = await app.getAuthorizedSenderAddress(f.env, { userId: "alice", mailboxId: mailbox.id, from: "support@kailymail.test" });
	assert.equal(asSender.fromAddr, '"Support Desk" <support@kailymail.test>');
	assert.equal((await app.mailboxDetailRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}`, {
		method: "PATCH",
		token: f.tokens.alice,
		body: { displayName: "Still No Settings" },
	}), ctx({ id: mailbox.id }))).status, 404);

	// 4. full_access: sends as Support Desk AND can manage mailbox settings.
	assert.equal((await app.mailboxAccessRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}/access`, {
		method: "PATCH",
		token: f.tokens.mbxAdmin,
		body: { userId: "alice", permission: "full_access" },
	}), ctx({ id: mailbox.id }))).status, 200);
	const fullSender = await app.getAuthorizedSenderAddress(f.env, { userId: "alice", mailboxId: mailbox.id, from: "support@kailymail.test" });
	assert.equal(fullSender.fromAddr, '"Support Desk" <support@kailymail.test>');
	assert.equal((await app.mailboxDetailRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}`, {
		method: "PATCH",
		token: f.tokens.alice,
		body: { signature: "Support Team" },
	}), ctx({ id: mailbox.id }))).status, 200);

	// Revocation immediately removes read, send, and settings access.
	const revokeRes = await app.mailboxAccessRoute.DELETE(f.req(`/api/mailboxes/${mailbox.id}/access?userId=alice`, {
		method: "DELETE",
		token: f.tokens.mbxAdmin,
	}), ctx({ id: mailbox.id }));
	assert.equal(revokeRes.status, 200);
	assert.equal((await app.messagesRoute.GET(f.req(`/api/messages?mailboxId=${mailbox.id}`, { token: f.tokens.alice }))).status, 404);
	assert.equal((await app.messageDetailRoute.GET(f.req("/api/messages/msg-shared-1", { token: f.tokens.alice }), ctx({ messageId: "msg-shared-1" }))).status, 404);
	assert.equal((await app.mailboxDetailRoute.PATCH(f.req(`/api/mailboxes/${mailbox.id}`, {
		method: "PATCH",
		token: f.tokens.alice,
		body: { signature: "After Revoke" },
	}), ctx({ id: mailbox.id }))).status, 404);
	await assert.rejects(app.getAuthorizedSenderAddress(f.env, { userId: "alice", mailboxId: mailbox.id, from: "support@kailymail.test" }));
});

test("domain management permissions allow domain admins and primary admin while denying ordinary and mailbox-only users", async (t) => {
	const f = await setupTeam(t);

	// Primary admin and canManageDomains delegated admin see and manage team domains.
	const domAdminList = await app.domainsRoute.GET(f.req("/api/domains", { token: f.tokens.domainAdmin }));
	assert.equal(domAdminList.status, 200);
	assert.deepEqual((await domAdminList.json()).domains.map((d) => d.id), ["d1"]);

	const domAdminPatch = await app.domainDetailRoute.PATCH(f.req("/api/domains/d1", {
		method: "PATCH",
		token: f.tokens.domainAdmin,
		body: { dnsSkipped: false },
	}), ctx({ id: "d1" }));
	assert.equal(domAdminPatch.status, 200);

	// Ordinary user and mailbox-only admin are denied domain management mutations and list access.
	const ordinaryList = await (await app.domainsRoute.GET(f.req("/api/domains", { token: f.tokens.alice }))).json();
	assert.deepEqual(ordinaryList.domains, []);

	for (const token of [f.tokens.alice, f.tokens.mbxAdmin, f.tokens.userAdmin]) {
		assert.equal((await app.domainsRoute.POST(f.req("/api/domains", {
			method: "POST",
			token,
			body: { hostname: "blocked.test", receivingProvider: "none", sendingProvider: "none", skipDns: true },
		}))).status, 403);
		assert.equal((await app.domainDetailRoute.PATCH(f.req("/api/domains/d1", {
			method: "PATCH",
			token,
			body: { dnsSkipped: true },
		}), ctx({ id: "d1" }))).status, 403);
	}
});

test("audit logs capture auth/2FA/account/domain/settings events and remain strictly append-only", async (t) => {
	const f = await setupTeam(t);

	const totpSecret = app.generateTotpSecret();
	f.sqlite.prepare("UPDATE users SET totp_secret = ?, totp_enabled = 1, require_second_factor = 1 WHERE id = 'alice'").run(totpSecret);

	const seenIds = new Set();
	const assertMonotonic = () => {
		const rows = f.sqlite.prepare("SELECT id, action FROM audit_logs ORDER BY rowid ASC").all();
		for (const id of seenIds) {
			assert.ok(rows.some((r) => r.id === id), `audit row ${id} must never be deleted`);
		}
		for (const row of rows) seenIds.add(row.id);
		return rows;
	};

	// Failed password login -> auth.failed
	const badLogin = await app.loginRoute.POST(f.req("/api/auth/login", {
		method: "POST",
		body: { email: "bob@kailymail.test", password: "wrong-password" },
	}));
	assert.equal(badLogin.status, 401);
	assert.ok(assertMonotonic().some((r) => r.action === "auth.failed"));

	// Successful password login -> auth.login
	const goodLogin = await app.loginRoute.POST(f.req("/api/auth/login", {
		method: "POST",
		body: { email: "bob@kailymail.test", password: f.password },
	}));
	assert.equal(goodLogin.status, 200);
	assert.ok(assertMonotonic().some((r) => r.action === "auth.login"));

	// 2FA failure -> auth.second_factor_attempt (append-only, not cleared on subsequent success)
	const challenge = await app.createLoginChallenge(f.env, "alice");
	const mfaFail = await app.mfaVerifyRoute.POST(f.req("/api/auth/mfa/verify", {
		method: "POST",
		body: { challengeToken: challenge, code: "000000" },
	}));
	assert.equal(mfaFail.status, 401);
	assert.ok(assertMonotonic().some((r) => r.action === "auth.second_factor_attempt"));

	// 2FA success -> auth.mfa_verified (previous failed attempt remains in ledger)
	const validCode = await app.totp(totpSecret);
	const mfaOk = await app.mfaVerifyRoute.POST(f.req("/api/auth/mfa/verify", {
		method: "POST",
		body: { challengeToken: challenge, code: validCode },
	}));
	assert.equal(mfaOk.status, 200);
	const afterMfa = assertMonotonic();
	assert.ok(afterMfa.some((r) => r.action === "auth.second_factor_attempt"));
	assert.ok(afterMfa.some((r) => r.action === "auth.mfa_verified"));

	// Account create + domain update + settings update
	assert.equal((await app.accountsRoute.POST(f.req("/api/accounts", {
		method: "POST",
		token: f.tokens.primary,
		body: { username: "auditee", domainId: "d1", password: "another-long-password", role: "user", useAllDomains: true, aliases: [] },
	}))).status, 201);
	assert.equal((await app.domainDetailRoute.PATCH(f.req("/api/domains/d1", {
		method: "PATCH",
		token: f.tokens.domainAdmin,
		body: { dnsSkipped: false },
	}), ctx({ id: "d1" }))).status, 200);
	assert.equal((await app.forwardingRoute.PATCH(f.req("/api/settings/forwarding", {
		method: "PATCH",
		token: f.tokens.bob,
		body: { forwardingEmail: "fwd@example.net", password: f.password },
	}))).status, 200);

	const finalRows = assertMonotonic();
	for (const expectedAction of ["account.create", "domain.update", "settings.update"]) {
		assert.ok(finalRows.some((r) => r.action === expectedAction), `missing ${expectedAction}`);
	}

	// Primary admin can read full audit logs including domain.* events.
	const primaryLogsRes = await app.auditLogsRoute.GET(f.req("/api/audit-logs", { token: f.tokens.primary }));
	assert.equal(primaryLogsRes.status, 200);
	const primaryActions = (await primaryLogsRes.json()).auditLogs.map((row) => row.action);
	assert.ok(primaryActions.includes("domain.update"));
	assert.ok(primaryActions.includes("account.create"));

	// Delegated canManageUsers admin sees user-scoped events but NOT domain.* events.
	const userAdminLogsRes = await app.auditLogsRoute.GET(f.req("/api/audit-logs", { token: f.tokens.userAdmin }));
	assert.equal(userAdminLogsRes.status, 200);
	const userAdminActions = (await userAdminLogsRes.json()).auditLogs.map((row) => row.action);
	assert.ok(!userAdminActions.includes("domain.update"));

	// Ordinary user and non-user admins are denied 403.
	for (const token of [f.tokens.alice, f.tokens.domainAdmin, f.tokens.mbxAdmin]) {
		assert.equal((await app.auditLogsRoute.GET(f.req("/api/audit-logs", { token }))).status, 403);
	}
});

test("custom branding defaults to KailyMail and restricts updates to primary admin only", async (t) => {
	const f = await setupTeam(t);

	const initial = await app.brandingRoute.GET();
	assert.equal(initial.status, 200);
	assert.deepEqual(await initial.json(), { appName: "KailyMail", hasCustomIcon: false, canCustomizeBranding: true });

	const form = (appName) => {
		const fd = new FormData();
		fd.set("appName", appName);
		return fd;
	};

	// Non-primary admins and ordinary users get 403.
	for (const token of [f.tokens.alice, f.tokens.userAdmin, f.tokens.domainAdmin, f.tokens.mbxAdmin]) {
		const res = await app.brandingRoute.PUT(f.req("/api/branding", { method: "PUT", token, formData: form("Unauthorized Brand") }));
		assert.equal(res.status, 403);
	}

	// Primary admin updates branding cleanly.
	const updatedRes = await app.brandingRoute.PUT(f.req("/api/branding", { method: "PUT", token: f.tokens.primary, formData: form("Acme Mail") }));
	assert.equal(updatedRes.status, 200);
	assert.equal((await updatedRes.json()).appName, "Acme Mail");
	const after = await (await app.brandingRoute.GET()).json();
	assert.equal(after.appName, "Acme Mail");
});

test("personal email forwarding enforces step-up proof, origin checks, removal, and disabled guard", async (t) => {
	const f = await setupTeam(t);

	// Missing step-up/password -> 401.
	assert.equal((await app.forwardingRoute.PATCH(f.req("/api/settings/forwarding", {
		method: "PATCH",
		token: f.tokens.alice,
		body: { forwardingEmail: "copy@example.net" },
	}))).status, 401);

	// Invalid cookie origin -> rejected before auth (UnauthorizedError / 401).
	globalThis.__testCookieSession = f.tokens.alice;
	await assert.rejects(
		app.forwardingRoute.PATCH(new Request("https://kailymail.test/api/settings/forwarding", {
			method: "PATCH",
			headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
			body: JSON.stringify({ forwardingEmail: "copy@example.net", password: f.password }),
		})),
		{ digest: "NEXT_HTTP_ERROR_FALLBACK;401" },
	);
	delete globalThis.__testCookieSession;

	// Set with valid step-up grant -> 200.
	const grant = await app.createStepUpGrant(f.env, {
		userId: "alice",
		sessionToken: f.tokens.alice,
		action: "profile.recovery_email",
		expectedActorSecurityVersion: 0,
	});
	const setRes = await app.forwardingRoute.PATCH(f.req("/api/settings/forwarding", {
		method: "PATCH",
		token: f.tokens.alice,
		body: { forwardingEmail: "copy@example.net", stepUpToken: grant },
	}));
	assert.equal(setRes.status, 200);
	assert.equal((await setRes.json()).forwardingEmail, "copy@example.net");
	assert.equal(f.sqlite.prepare("SELECT forwarding_email FROM users WHERE id = 'alice'").get().forwarding_email, "copy@example.net");

	// Remove with password -> 200 and clears forwarding_email.
	const clearRes = await app.forwardingRoute.PATCH(f.req("/api/settings/forwarding", {
		method: "PATCH",
		token: f.tokens.alice,
		body: { forwardingEmail: "", password: f.password },
	}));
	assert.equal(clearRes.status, 200);
	assert.equal((await clearRes.json()).forwardingEmail, null);
	assert.equal(f.sqlite.prepare("SELECT forwarding_email FROM users WHERE id = 'alice'").get().forwarding_email, null);

	// Disabled check via dedicated bundle with canForwardEmail: false.
	const disabledApp = await loadApp("team-features-fwd-disabled", `
		export * as forwardingRoute from "./src/app/api/settings/forwarding/route.ts";
	`, {
		mocks: {
			"next/headers": `export async function cookies() { return { get: () => undefined }; }`,
			"@/lib/features/config": `export function getFeatureEntitlements() { return { plan: "team", canCustomizeBranding: true, canManageAccounts: true, canShareMailboxes: true, accountSeatLimit: null, canForwardEmail: false }; }`,
		},
	});
	const disabledRes = await disabledApp.app.forwardingRoute.PATCH(f.req("/api/settings/forwarding", {
		method: "PATCH",
		token: f.tokens.alice,
		body: { forwardingEmail: "copy@example.net", password: f.password },
	}));
	assert.equal(disabledRes.status, 403);
});

test("booking co-hosts allow admin multi-host events and deny ordinary user multi-host hostIds", async (t) => {
	const f = await setupTeam(t);

	const adminGet = await (await app.bookingRoute.GET(f.req("/api/booking", { token: f.tokens.primary }))).json();
	assert.equal(adminGet.canManageHosts, true);

	const userGet = await (await app.bookingRoute.GET(f.req("/api/booking", { token: f.tokens.alice }))).json();
	assert.equal(userGet.canManageHosts, false);

	const baseEvent = {
		name: "Team Intro",
		slug: "team-intro",
		durationMinutes: 30,
		weekdays: [1, 3, 5],
		timeRanges: [{ startTime: "09:00", endTime: "12:00" }],
		timeZone: "UTC",
		enabled: true,
	};

	// Admin creates multi-host event with team co-host.
	const createRes = await app.bookingRoute.POST(f.req("/api/booking", {
		method: "POST",
		token: f.tokens.primary,
		body: { ...baseEvent, hostIds: ["primary", "alice"] },
	}));
	assert.equal(createRes.status, 200);
	const { event } = await createRes.json();
	assert.deepEqual(JSON.parse(event.hostIds), ["primary", "alice"]);

	// Admin updates multi-host event to include bob.
	const patchRes = await app.bookingDetailRoute.PATCH(f.req(`/api/booking/${event.id}`, {
		method: "PATCH",
		token: f.tokens.primary,
		body: { ...baseEvent, hostIds: ["primary", "alice", "bob"] },
	}), ctx({ eventId: event.id }));
	assert.equal(patchRes.status, 200);
	assert.deepEqual(JSON.parse((await patchRes.json()).event.hostIds), ["primary", "alice", "bob"]);

	// Ordinary user gets 400 when attempting multi-host hostIds.
	const deniedCreate = await app.bookingRoute.POST(f.req("/api/booking", {
		method: "POST",
		token: f.tokens.alice,
		body: { ...baseEvent, slug: "alice-multi", hostIds: ["alice", "bob"] },
	}));
	assert.equal(deniedCreate.status, 400);

	// Ordinary user succeeds with single-host event.
	const singleHost = await app.bookingRoute.POST(f.req("/api/booking", {
		method: "POST",
		token: f.tokens.alice,
		body: { ...baseEvent, slug: "alice-solo", hostIds: ["alice"] },
	}));
	assert.equal(singleHost.status, 200);
});
