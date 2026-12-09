import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("delegated-domain-admin", `
	export { GET as listDomains, POST as createDomain } from "./src/app/api/domains/route.ts";
	export { GET as getDomain, PATCH as patchDomain } from "./src/app/api/domains/[id]/route.ts";
	export { PUT as putReceiving } from "./src/app/api/domains/[id]/receiving/route.ts";
	export { GET as getTracking, PUT as putTracking } from "./src/app/api/domains/[id]/tracking/route.ts";
	export { PUT as putPrimary } from "./src/app/api/domains/[id]/primary/route.ts";
	export { GET as v1ListDomains, POST as v1CreateDomain } from "./src/app/api/v1/domains/route.ts";
	export { GET as v1GetDomain } from "./src/app/api/v1/domains/[id]/route.ts";
	export { getDomainForUser, resolveDomainOwnerIds } from "./src/lib/domains/service.ts";
	export { createSession } from "./src/lib/auth/session.ts";
`, {
	mocks: {
		"next/headers": "export async function cookies() { return { get: () => undefined }; }",
		"@/lib/api/admin-auth": `
			export async function authenticateAdminApiKey(_env, request) {
				const token = request.headers.get("authorization")?.slice(7);
				const user = globalThis.__v1Users?.[token];
				return user ? { user, userId: user.id, scopes: ["domains"] } : null;
			}
		`,
	},
});

async function fixture(t) {
	const db = await newDatabase(t, `
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_domains, can_manage_mailboxes, created_by_user_id, created_at) VALUES
			('owner', 'owner@example.com', 'hash', 'Owner', 'admin', 1, 1, 1, 1, NULL, 1000),
			('dom_admin', 'domadmin@example.com', 'hash', 'Domain Admin', 'admin', 0, 0, 1, 0, 'owner', 1000),
			('mbx_admin', 'mbxadmin@example.com', 'hash', 'Mailbox Admin', 'admin', 0, 0, 0, 1, 'owner', 1000),
			('ordinary', 'user@example.com', 'hash', 'User', 'user', 0, 0, 1, 0, 'owner', 1000),
			('other_owner', 'other@other.test', 'hash', 'Other', 'admin', 0, 0, 1, 0, NULL, 1000);
		INSERT INTO domains (id, user_id, hostname, zone_id, status, receiving_provider, sending_provider, dns_skipped, created_at) VALUES
			('d_owner', 'owner', 'example.com', 'manual', 'active', 'none', 'none', 1, 1000),
			('d_delegated', 'dom_admin', 'delegated.example', 'manual', 'active', 'none', 'none', 1, 1000),
			('d_other', 'other_owner', 'isolated.test', 'manual', 'active', 'none', 'none', 1, 1000);
	`);
	const env = { ...db.env, KAILYMAIL_RUNTIME: "node" };
	globalThis.__kailymailNodeEnv = env;
	globalThis.__v1Users = {
		v1_dom_admin: {
			id: "dom_admin",
			role: "admin",
			isPrimaryAdmin: false,
			canManageDomains: true,
			canManageMailboxes: false,
			canManageUsers: false,
			createdByUserId: "owner",
		},
		v1_mbx_admin: {
			id: "mbx_admin",
			role: "admin",
			isPrimaryAdmin: false,
			canManageDomains: false,
			canManageMailboxes: true,
			canManageUsers: false,
			createdByUserId: "owner",
		},
	};
	t.after(() => {
		delete globalThis.__kailymailNodeEnv;
		delete globalThis.__v1Users;
	});

	const tokens = {
		owner: await app.createSession(env, "owner"),
		domAdmin: await app.createSession(env, "dom_admin"),
		mbxAdmin: await app.createSession(env, "mbx_admin"),
		ordinary: await app.createSession(env, "ordinary"),
		other: await app.createSession(env, "other_owner"),
	};

	const req = (handler, path, token, { method = "GET", body, params } = {}) => {
		const request = new Request(`https://mail.test${path}`, {
			method,
			headers: {
				...(token ? { Authorization: `Bearer ${token}` } : {}),
				...(body ? { "Content-Type": "application/json", Origin: "https://mail.test" } : {}),
			},
			...(body ? { body: JSON.stringify(body) } : {}),
		});
		return params ? handler(request, { params: Promise.resolve(params) }) : handler(request);
	};

	return { ...db, env, tokens, req };
}

test("delegated canManageDomains admin lists and manages team domains while primary admin sees delegated domains", async (t) => {
	const f = await fixture(t);

	const domAdminList = await (await f.req(app.listDomains, "/api/domains", f.tokens.domAdmin)).json();
	assert.deepEqual(domAdminList.domains.map((d) => d.id).sort(), ["d_delegated", "d_owner"]);
	assert.equal(domAdminList.canSetPrimary, false);

	const ownerList = await (await f.req(app.listDomains, "/api/domains", f.tokens.owner)).json();
	assert.deepEqual(ownerList.domains.map((d) => d.id).sort(), ["d_delegated", "d_owner"]);
	assert.equal(ownerList.canSetPrimary, true);

	// Delegated domain admin can inspect and manage primary admin's domain
	assert.equal((await f.req(app.getDomain, "/api/domains/d_owner", f.tokens.domAdmin, { params: { id: "d_owner" } })).status, 200);
	assert.equal((await f.req(app.patchDomain, "/api/domains/d_owner", f.tokens.domAdmin, {
		method: "PATCH",
		body: { dnsSkipped: false },
		params: { id: "d_owner" },
	})).status, 200);
	assert.equal((await f.req(app.putReceiving, "/api/domains/d_owner/receiving", f.tokens.domAdmin, {
		method: "PUT",
		body: { provider: "resend" },
		params: { id: "d_owner" },
	})).status, 200);
	assert.equal((await f.req(app.getTracking, "/api/domains/d_owner/tracking", f.tokens.domAdmin, {
		params: { id: "d_owner" },
	})).status, 200);

	// Delegated domain admin still cannot change primary domain (primary admin only)
	assert.equal((await f.req(app.putPrimary, "/api/domains/d_owner/primary", f.tokens.domAdmin, {
		method: "PUT",
		params: { id: "d_owner" },
	})).status, 403);

	// Primary admin can manage domain created by delegated domain admin
	assert.equal((await f.req(app.getDomain, "/api/domains/d_delegated", f.tokens.owner, { params: { id: "d_delegated" } })).status, 200);

	// Adding a new domain emits domain.create and is visible to both
	const createdRes = await f.req(app.createDomain, "/api/domains", f.tokens.domAdmin, {
		method: "POST",
		body: { hostname: "added-by-delegate.test", skipDns: true },
	});
	assert.equal(createdRes.status, 200);
	const createdId = (await createdRes.json()).domain.id;
	assert.ok(await app.getDomainForUser(f.env, "owner", createdId));

	const auditRows = f.sqlite.prepare("SELECT action FROM audit_logs ORDER BY created_at ASC").all().map((r) => r.action);
	assert.equal(auditRows.includes("domain.create"), true);
	assert.equal(auditRows.filter((a) => a === "domain.update").length >= 2, true);
});

test("tenant isolation, ordinary users, mailbox-only admins, and v1 domain routes are strictly enforced", async (t) => {
	const f = await fixture(t);

	// Unrelated owner domain is invisible and returns 404
	assert.equal((await f.req(app.getDomain, "/api/domains/d_other", f.tokens.domAdmin, { params: { id: "d_other" } })).status, 404);
	assert.equal((await f.req(app.getDomain, "/api/domains/d_other", f.tokens.owner, { params: { id: "d_other" } })).status, 404);
	assert.equal((await f.req(app.getDomain, "/api/domains/d_owner", f.tokens.other, { params: { id: "d_owner" } })).status, 404);

	// Ordinary user (even with stale canManageDomains=1) sees no domains and gets 403 on mutations
	const ordinaryList = await (await f.req(app.listDomains, "/api/domains", f.tokens.ordinary)).json();
	assert.deepEqual(ordinaryList.domains, []);
	assert.equal((await f.req(app.createDomain, "/api/domains", f.tokens.ordinary, {
		method: "POST",
		body: { hostname: "denied.test", skipDns: true },
	})).status, 403);
	assert.equal((await f.req(app.getDomain, "/api/domains/d_owner", f.tokens.ordinary, { params: { id: "d_owner" } })).status, 404);

	// Mailbox-only admin can list domains for mailbox UI, but cannot mutate or access domain admin endpoints
	const mbxList = await (await f.req(app.listDomains, "/api/domains", f.tokens.mbxAdmin)).json();
	assert.deepEqual(mbxList.domains.map((d) => d.id).sort(), ["d_delegated", "d_owner"]);
	assert.equal((await f.req(app.patchDomain, "/api/domains/d_owner", f.tokens.mbxAdmin, {
		method: "PATCH",
		body: { dnsSkipped: false },
		params: { id: "d_owner" },
	})).status, 403);

	// v1 domain routes enforce canManageDomains and allow delegated domain admins
	const v1List = await (await f.req(app.v1ListDomains, "/api/v1/domains", "v1_dom_admin")).json();
	assert.deepEqual(v1List.domains.map((d) => d.id).sort(), ["d_delegated", "d_owner"]);
	assert.equal((await f.req(app.v1GetDomain, "/api/v1/domains/d_owner", "v1_dom_admin", { params: { id: "d_owner" } })).status, 200);
	assert.equal((await f.req(app.v1GetDomain, "/api/v1/domains/d_other", "v1_dom_admin", { params: { id: "d_other" } })).status, 404);
	assert.equal((await f.req(app.v1CreateDomain, "/api/v1/domains", "v1_mbx_admin", {
		method: "POST",
		body: { hostname: "blocked-v1.test" },
	})).status, 403);
});
