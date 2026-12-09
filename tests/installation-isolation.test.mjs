import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("installation-isolation", `
	export * as accountsRoute from "./src/app/api/accounts/route.ts";
	export * as accountDetailRoute from "./src/app/api/accounts/[id]/route.ts";
	export * as mailboxesRoute from "./src/app/api/mailboxes/route.ts";
	export * as mailboxDetailRoute from "./src/app/api/mailboxes/[id]/route.ts";
	export * as mailboxAccessRoute from "./src/app/api/mailboxes/[id]/access/route.ts";
	export * as domainsRoute from "./src/app/api/domains/route.ts";
	export * as domainDetailRoute from "./src/app/api/domains/[id]/route.ts";
	export * as auditLogsRoute from "./src/app/api/audit-logs/route.ts";
	export * as brandingRoute from "./src/app/api/branding/route.ts";
	export * as v1AccountsRoute from "./src/app/api/v1/accounts/route.ts";
	export * as v1AccountDetailRoute from "./src/app/api/v1/accounts/[id]/route.ts";
	export * as v1MailboxesRoute from "./src/app/api/v1/mailboxes/route.ts";
	export * as v1DomainsRoute from "./src/app/api/v1/domains/route.ts";
	export * as v1DomainDetailRoute from "./src/app/api/v1/domains/[id]/route.ts";
	export { createSession } from "./src/lib/auth/session.ts";
	export { hashPassword } from "./src/lib/auth/password.ts";
	export { generateApiKey } from "./src/lib/api-keys.ts";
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

async function createInstallation(t, name) {
	const fixture = await newDatabase(t);
	const hash = app.hashPassword(`secret-${name}`);
	const insertUser = fixture.sqlite.prepare(`
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_domains, can_manage_mailboxes, created_by_user_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
	`);
	// Intentionally use identical IDs and emails in both installations to prove tokens/keys are isolated by DB/installation.
	insertUser.run("primary", "primary@shared-id.test", hash, `Primary ${name}`, "admin", 1, 1, 1, 1, null);
	insertUser.run("dom-admin", "dom@shared-id.test", hash, `Domain Admin ${name}`, "admin", 0, 0, 1, 0, "primary");
	insertUser.run("mbx-admin", "mbx@shared-id.test", hash, `Mailbox Admin ${name}`, "admin", 0, 0, 0, 1, "primary");
	insertUser.run("usr-admin", "usr@shared-id.test", hash, `User Admin ${name}`, "admin", 0, 1, 0, 0, "primary");
	insertUser.run("member", "member@shared-id.test", hash, `Member ${name}`, "user", 0, 0, 0, 0, "primary");

	fixture.sqlite.exec(`
		INSERT INTO domains (id, user_id, hostname, zone_id, status, receiving_provider, sending_provider, dns_skipped, created_at)
		VALUES ('d1', 'primary', 'shared-id.test', 'manual', 'active', 'none', 'none', 1, 1);
		INSERT INTO mailboxes (id, user_id, domain_id, local_part, display_name, type, use_all_domains, disabled, created_at)
		VALUES
			('mbx-primary', 'primary', 'd1', 'primary', 'Primary', 'personal', 0, 0, 1),
			('mbx-shared', 'mbx-admin', 'd1', 'shared', 'Shared', 'shared', 0, 0, 1);
		INSERT INTO audit_logs (id, actor_user_id, target_user_id, action, metadata, created_at)
		VALUES
			('aud-domain', 'primary', null, 'domain.update', '{"installation":"${name}"}', 100),
			('aud-user', 'usr-admin', 'member', 'account.update', '{"installation":"${name}"}', 101);
	`);

	const env = {
		...fixture.env,
		KAILYMAIL_RUNTIME: "node",
		APP_URL: `https://${name}.kailymail.test`,
		AUTH_SECRET: `auth-secret-${name}-32-characters-min`,
	};

	const sessions = {
		primary: await app.createSession(env, "primary"),
		domAdmin: await app.createSession(env, "dom-admin"),
		mbxAdmin: await app.createSession(env, "mbx-admin"),
		usrAdmin: await app.createSession(env, "usr-admin"),
		member: await app.createSession(env, "member"),
	};

	const insertKey = fixture.sqlite.prepare(`
		INSERT INTO api_keys (id, user_id, name, prefix, key_hash, key_sha256, scopes, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, 1)
	`);
	const apiKeys = {};
	for (const [label, userId, scopes] of [
		["primary", "primary", ["accounts", "mailboxes", "domains"]],
		["domAdmin", "dom-admin", ["accounts", "mailboxes", "domains"]],
		["mbxAdmin", "mbx-admin", ["accounts", "mailboxes", "domains"]],
		["usrAdmin", "usr-admin", ["accounts", "mailboxes", "domains"]],
		["member", "member", ["accounts", "mailboxes", "domains"]],
	]) {
		const issued = await app.generateApiKey();
		insertKey.run(`key-${label}`, userId, label, issued.prefix, issued.hash, issued.sha256, JSON.stringify(scopes));
		apiKeys[label] = issued.fullKey;
	}

	return { ...fixture, env, sessions, apiKeys };
}

function makeReq(host, path, { method = "GET", bearer, body } = {}) {
	const headers = new Headers();
	headers.set("Origin", `https://${host}`);
	if (bearer) headers.set("Authorization", `Bearer ${bearer}`);
	if (body !== undefined) headers.set("Content-Type", "application/json");
	return new Request(`https://${host}${path}`, {
		method,
		headers,
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});
}

const ctx = (id) => ({ params: Promise.resolve({ id }) });

test("sessions, cookies, and API keys from Installation A are rejected by Installation B even with identical IDs/emails", async (t) => {
	const instA = await createInstallation(t, "inst-a");
	const instB = await createInstallation(t, "inst-b");
	t.after(() => {
		delete globalThis.__kailymailNodeEnv;
		delete globalThis.__testCookieSession;
	});

	// Switch active runtime context to Installation B and replay Installation A credentials.
	globalThis.__kailymailNodeEnv = instB.env;

	for (const role of ["primary", "domAdmin", "mbxAdmin", "usrAdmin", "member"]) {
		const bearerA = instA.sessions[role];
		const keyA = instA.apiKeys[role];

		// 1. /api/v1/* endpoints reject Installation A API keys and session tokens with 401.
		for (const token of [keyA, bearerA]) {
			assert.equal((await app.v1AccountsRoute.GET(makeReq("inst-b.kailymail.test", "/api/v1/accounts", { bearer: token }))).status, 401);
			assert.equal((await app.v1MailboxesRoute.GET(makeReq("inst-b.kailymail.test", "/api/v1/mailboxes", { bearer: token }))).status, 401);
			assert.equal((await app.v1DomainsRoute.GET(makeReq("inst-b.kailymail.test", "/api/v1/domains", { bearer: token }))).status, 401);
			assert.equal((await app.v1DomainDetailRoute.GET(makeReq("inst-b.kailymail.test", "/api/v1/domains/d1", { bearer: token }), ctx("d1"))).status, 401);
		}

		// 2. Dashboard /api/* endpoints reject Installation A bearer tokens.
		assert.equal((await app.auditLogsRoute.GET(makeReq("inst-b.kailymail.test", "/api/audit-logs", { bearer: bearerA }))).status, 401);
		await assert.rejects(
			app.mailboxesRoute.GET(makeReq("inst-b.kailymail.test", "/api/mailboxes", { bearer: bearerA })),
			{ digest: "NEXT_HTTP_ERROR_FALLBACK;401" },
		);
		await assert.rejects(
			app.domainsRoute.GET(makeReq("inst-b.kailymail.test", "/api/domains", { bearer: bearerA })),
			{ digest: "NEXT_HTTP_ERROR_FALLBACK;401" },
		);
		assert.equal((await app.accountsRoute.GET(makeReq("inst-b.kailymail.test", "/api/accounts", { bearer: bearerA }))).status, 403);

		// 3. Dashboard endpoints reject Installation A session cookies as well.
		globalThis.__testCookieSession = bearerA;
		assert.equal((await app.auditLogsRoute.GET(makeReq("inst-b.kailymail.test", "/api/audit-logs"))).status, 401);
		await assert.rejects(
			app.mailboxesRoute.GET(makeReq("inst-b.kailymail.test", "/api/mailboxes")),
			{ digest: "NEXT_HTTP_ERROR_FALLBACK;401" },
		);
		await assert.rejects(
			app.domainsRoute.GET(makeReq("inst-b.kailymail.test", "/api/domains")),
			{ digest: "NEXT_HTTP_ERROR_FALLBACK;401" },
		);
		assert.equal((await app.accountsRoute.GET(makeReq("inst-b.kailymail.test", "/api/accounts"))).status, 403);
		delete globalThis.__testCookieSession;
	}

	// Verify Installation A credentials DO work when pointing at Installation A.
	globalThis.__kailymailNodeEnv = instA.env;
	assert.equal((await app.v1AccountsRoute.GET(makeReq("inst-a.kailymail.test", "/api/v1/accounts", { bearer: instA.apiKeys.primary }))).status, 200);
	assert.equal((await app.auditLogsRoute.GET(makeReq("inst-a.kailymail.test", "/api/audit-logs", { bearer: instA.sessions.primary }))).status, 200);
});

test("delegated administrators cannot exceed their assigned permissions within an installation", async (t) => {
	const inst = await createInstallation(t, "inst-boundaries");
	globalThis.__kailymailNodeEnv = inst.env;
	t.after(() => {
		delete globalThis.__kailymailNodeEnv;
		delete globalThis.__testCookieSession;
	});

	const brandForm = () => {
		const fd = new FormData();
		fd.set("appName", "Delegated Override");
		return fd;
	};

	// 1. canManageDomains-only admin cannot manage users, read audit logs, update branding, or manage other admins' shared mailboxes.
	assert.equal((await app.accountsRoute.POST(makeReq("inst.kailymail.test", "/api/accounts", {
		method: "POST",
		bearer: inst.sessions.domAdmin,
		body: { username: "newu", domainId: "d1", password: "another-long-password", role: "user", useAllDomains: true, aliases: [] },
	}))).status, 403);
	assert.equal((await app.accountDetailRoute.PATCH(makeReq("inst.kailymail.test", "/api/accounts/member", {
		method: "PATCH",
		bearer: inst.sessions.domAdmin,
		body: { name: "Renamed", role: "user", disabled: false, canManageMailboxes: false },
	}), ctx("member"))).status, 403);
	assert.equal((await app.v1AccountsRoute.POST(makeReq("inst.kailymail.test", "/api/v1/accounts", {
		method: "POST",
		bearer: inst.apiKeys.domAdmin,
		body: { username: "newu", domainId: "d1", password: "another-long-password", role: "user", useAllDomains: true, aliases: [] },
	}))).status, 403);
	assert.equal((await app.auditLogsRoute.GET(makeReq("inst.kailymail.test", "/api/audit-logs", { bearer: inst.sessions.domAdmin }))).status, 403);
	assert.equal((await app.brandingRoute.PUT(new Request("https://inst.kailymail.test/api/branding", {
		method: "PUT",
		headers: { Authorization: `Bearer ${inst.sessions.domAdmin}`, Origin: "https://inst.kailymail.test" },
		body: brandForm(),
	}))).status, 403);
	assert.equal((await app.mailboxAccessRoute.GET(makeReq("inst.kailymail.test", "/api/mailboxes/mbx-shared/access", { bearer: inst.sessions.domAdmin }), ctx("mbx-shared"))).status, 404);

	// 2. canManageMailboxes-only admin cannot manage domains, manage users, read audit logs, or update branding.
	assert.equal((await app.domainsRoute.POST(makeReq("inst.kailymail.test", "/api/domains", {
		method: "POST",
		bearer: inst.sessions.mbxAdmin,
		body: { hostname: "unauth.test", receivingProvider: "none", sendingProvider: "none", skipDns: true },
	}))).status, 403);
	assert.equal((await app.domainDetailRoute.PATCH(makeReq("inst.kailymail.test", "/api/domains/d1", {
		method: "PATCH",
		bearer: inst.sessions.mbxAdmin,
		body: { dnsSkipped: false },
	}), ctx("d1"))).status, 403);
	assert.equal((await app.v1DomainsRoute.GET(makeReq("inst.kailymail.test", "/api/v1/domains", { bearer: inst.apiKeys.mbxAdmin }))).status, 403);
	assert.equal((await app.accountsRoute.POST(makeReq("inst.kailymail.test", "/api/accounts", {
		method: "POST",
		bearer: inst.sessions.mbxAdmin,
		body: { username: "newu2", domainId: "d1", password: "another-long-password", role: "user", useAllDomains: true, aliases: [] },
	}))).status, 403);
	assert.equal((await app.auditLogsRoute.GET(makeReq("inst.kailymail.test", "/api/audit-logs", { bearer: inst.sessions.mbxAdmin }))).status, 403);
	assert.equal((await app.brandingRoute.PUT(new Request("https://inst.kailymail.test/api/branding", {
		method: "PUT",
		headers: { Authorization: `Bearer ${inst.sessions.mbxAdmin}`, Origin: "https://inst.kailymail.test" },
		body: brandForm(),
	}))).status, 403);

	// 3. canManageUsers-only admin cannot modify primary admin or other admins, cannot view primary/domain audit logs, and cannot manage domains or branding.
	assert.equal((await app.accountDetailRoute.PATCH(makeReq("inst.kailymail.test", "/api/accounts/primary", {
		method: "PATCH",
		bearer: inst.sessions.usrAdmin,
		body: { name: "Hijacked", role: "admin", disabled: false, canManageMailboxes: true },
	}), ctx("primary"))).status, 403);
	assert.equal((await app.accountDetailRoute.PATCH(makeReq("inst.kailymail.test", "/api/accounts/dom-admin", {
		method: "PATCH",
		bearer: inst.sessions.usrAdmin,
		body: { name: "Demoted", role: "admin", disabled: true, canManageMailboxes: false },
	}), ctx("dom-admin"))).status, 403);
	assert.equal((await app.v1AccountDetailRoute.PATCH(makeReq("inst.kailymail.test", "/api/v1/accounts/primary", {
		method: "PATCH",
		bearer: inst.apiKeys.usrAdmin,
		body: { name: "Hijacked", role: "admin", disabled: false, canManageMailboxes: true },
	}), ctx("primary"))).status, 403);
	assert.equal((await app.accountsRoute.DELETE(makeReq("inst.kailymail.test", "/api/accounts", {
		method: "DELETE",
		bearer: inst.sessions.usrAdmin,
		body: { ids: ["primary"] },
	}))).status, 403);
	assert.equal((await app.domainsRoute.POST(makeReq("inst.kailymail.test", "/api/domains", {
		method: "POST",
		bearer: inst.sessions.usrAdmin,
		body: { hostname: "unauth2.test", receivingProvider: "none", sendingProvider: "none", skipDns: true },
	}))).status, 403);
	assert.equal((await app.brandingRoute.PUT(new Request("https://inst.kailymail.test/api/branding", {
		method: "PUT",
		headers: { Authorization: `Bearer ${inst.sessions.usrAdmin}`, Origin: "https://inst.kailymail.test" },
		body: brandForm(),
	}))).status, 403);

	const usrLogsRes = await app.auditLogsRoute.GET(makeReq("inst.kailymail.test", "/api/audit-logs", { bearer: inst.sessions.usrAdmin }));
	assert.equal(usrLogsRes.status, 200);
	const usrLogs = (await usrLogsRes.json()).auditLogs;
	assert.deepEqual(usrLogs.map((row) => row.id), ["aud-user"]);
});
