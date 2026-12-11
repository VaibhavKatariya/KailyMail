import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("provider-brevo", `
	export { GET as getBrevoKey, PUT as putBrevoKey, DELETE as deleteBrevoKey } from "./src/app/api/admin/brevo-key/route.ts";
	export { GET as getSending, PUT as putSending, DELETE as deleteSending } from "./src/app/api/domains/[id]/sending/route.ts";
	export { GET as getDomainBrevo, POST as postDomainBrevo } from "./src/app/api/domains/[id]/brevo/route.ts";
	export { getBrevoKeyStatus, getBrevoClient, getOutboundProviderConfig, sendThroughProvider } from "./src/lib/email/outbound-provider.ts";
	export { brevoBaseUrl, brevoClient, checkBrevoKey, findBrevoDomain } from "./src/lib/email/brevo-api.ts";
	export { getBrevoDomainStatus, getBrevoDomainView, setupBrevoDomain, verifyBrevoDomainView, removeBrevoConfig } from "./src/lib/domains/brevo-domain.ts";
	export { createSession } from "./src/lib/auth/session.ts";
`, {
	mocks: {
		"next/headers": "export async function cookies() { return { get: () => undefined }; }",
		"@/lib/cloudflare-dns": `
			function records() {
				globalThis.__cfDns ??= [];
				return globalThis.__cfDns;
			}
			export async function listDnsRecords(_env, _zoneId, filter) {
				return records().filter((r) => (!filter?.type || r.type === filter.type) && (!filter?.name || r.name === filter.name));
			}
			export async function createDnsRecord(_env, _zoneId, record) {
				const id = "rec_" + (records().length + 1);
				records().push({ id, ...record });
				return { id, ...record };
			}
			export async function deleteDnsRecord(_env, _zoneId, id) {
				globalThis.__cfDns = records().filter((r) => r.id !== id);
			}
			export async function listMxRecords() { return []; }
			export async function updateDnsRecord() {}
		`,
	},
});

const originalFetch = globalThis.fetch;

async function fixture(t, extraSql = "") {
	globalThis.__cfDns = [];
	t.after(() => {
		globalThis.fetch = originalFetch;
		globalThis.__cfDns = [];
		delete globalThis.__kailymailNodeEnv;
	});
	const db = await newDatabase(t, `
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_domains, created_by_user_id, created_at) VALUES
			('owner', 'owner@example.com', 'hash', 'Owner', 'admin', 1, 1, NULL, 1000),
			('dom_admin', 'dom@example.com', 'hash', 'Domain Admin', 'admin', 0, 1, 'owner', 1000),
			('other_owner', 'other@other.test', 'hash', 'Other', 'admin', 1, 1, NULL, 1000);
		INSERT INTO domains (id, user_id, hostname, zone_id, status, receiving_provider, sending_provider, dns_skipped, created_at) VALUES
			('d_managed', 'owner', 'example.com', 'zone_123', 'active', 'cloudflare', 'brevo', 0, 1000),
			('d_manual', 'owner', 'manual.example', 'manual', 'active', 'none', 'brevo', 1, 1000),
			('d_other', 'other_owner', 'other.test', 'manual', 'active', 'none', 'none', 1, 1000);
		INSERT INTO mailboxes (id, user_id, domain_id, local_part, display_name, created_at) VALUES
			('mb_owner', 'owner', 'd_managed', 'owner', 'Owner', 1000);
		${extraSql}
	`);
	const env = { ...db.env, KAILYMAIL_RUNTIME: "node" };
	globalThis.__kailymailNodeEnv = env;
	return { ...db, env };
}

function authRequest(url, method, token, body) {
	return new Request(url, {
		method,
		headers: {
			authorization: `Bearer ${token}`,
			origin: "https://mail.example.com",
			...(body !== undefined ? { "content-type": "application/json" } : {}),
		},
		body: body !== undefined ? JSON.stringify(body) : undefined,
	});
}

test("Brevo base URL defaults to https://api.brevo.com/v3 and honors BREVO_BASE_URL", () => {
	assert.equal(app.brevoBaseUrl({}), "https://api.brevo.com/v3");
	assert.equal(app.brevoBaseUrl({ BREVO_BASE_URL: "https://brevo.internal/v3///" }), "https://brevo.internal/v3");
});

test("getBrevoKeyStatus prefers BREVO_API_KEY env over saved app_settings", async (t) => {
	const { env, sqlite } = await fixture(t);
	assert.deepEqual(await app.getBrevoKeyStatus(env), { configured: false, source: null, apiKey: null });

	sqlite.prepare("UPDATE app_settings SET brevo_api_key = 'xkeysib-saved' WHERE id = 'default'").run();
	assert.deepEqual(await app.getBrevoKeyStatus(env), { configured: true, source: "settings", apiKey: "xkeysib-saved" });

	const envWithSecret = { ...env, BREVO_API_KEY: "xkeysib-env" };
	assert.deepEqual(await app.getBrevoKeyStatus(envWithSecret), { configured: true, source: "environment", apiKey: "xkeysib-env" });
});

test("sendThroughProvider sends via Brevo /smtp/email with api-key header, replyTo promotion, attachments, and stripped standard headers", async (t) => {
	const { env } = await fixture(t, "UPDATE app_settings SET brevo_api_key = 'xkeysib-send' WHERE id = 'default';");
	const config = await app.getOutboundProviderConfig(env, "Owner <owner@example.com>");
	assert.deepEqual(config, { provider: "brevo", apiKey: "xkeysib-send" });

	const calls = [];
	globalThis.fetch = async (url, init = {}) => {
		calls.push({ url: String(url), method: init.method, headers: init.headers, body: JSON.parse(init.body) });
		if (calls.length === 1) return new Response("rate limit", { status: 429, headers: { "retry-after": "0" } });
		return Response.json({ messageId: "<brevo-123@smtp-relay.mailin.fr>" }, { status: 201 });
	};

	const result = await app.sendThroughProvider(env, config, {
		from: '"Owner" <owner@example.com>',
		to: ["Alice <alice@dest.test>"],
		cc: ["bob@dest.test"],
		bcc: ["hidden@dest.test"],
		subject: "Hello from Brevo",
		html: "<p>Hi</p>",
		text: "Hi",
		headers: {
			"Reply-To": "Support <support@example.com>",
			"Message-ID": "<caller-id@example.com>",
			"In-Reply-To": "<parent@example.com>",
			References: "<root@example.com> <parent@example.com>",
			"Auto-Submitted": "auto-generated",
		},
		attachments: [
			{
				filename: "logo.png",
				type: "image/png",
				content: new TextEncoder().encode("png").buffer,
				disposition: "inline",
				contentId: "logo-cid",
			},
			{
				filename: "doc.txt",
				type: "text/plain",
				content: new TextEncoder().encode("hello").buffer,
				disposition: "attachment",
			},
		],
	});

	assert.equal(calls.length, 2);
	assert.equal(calls[1].url, "https://api.brevo.com/v3/smtp/email");
	assert.equal(calls[1].method, "POST");
	assert.equal(calls[1].headers["api-key"], "xkeysib-send");
	assert.equal(calls[1].headers.authorization, undefined);
	assert.deepEqual(calls[1].body.sender, { email: "owner@example.com", name: "Owner" });
	assert.deepEqual(calls[1].body.to, [{ email: "alice@dest.test", name: "Alice" }]);
	assert.deepEqual(calls[1].body.cc, [{ email: "bob@dest.test" }]);
	assert.deepEqual(calls[1].body.bcc, [{ email: "hidden@dest.test" }]);
	assert.deepEqual(calls[1].body.replyTo, { email: "support@example.com", name: "Support" });
	assert.equal(calls[1].body.headers["Message-ID"], undefined);
	assert.equal(calls[1].body.headers["Reply-To"], undefined);
	assert.equal(calls[1].body.headers["In-Reply-To"], "<parent@example.com>");
	assert.equal(calls[1].body.headers["Auto-Submitted"], "auto-generated");
	assert.deepEqual(calls[1].body.attachment, [
		{ name: "logo.png", content: "cG5n", contentId: "logo-cid" },
		{ name: "doc.txt", content: "aGVsbG8=" },
	]);
	assert.equal(result.messageId, "<brevo-123@smtp-relay.mailin.fr>");
});

test("setupBrevoDomain creates DNS records without duplicating an existing DMARC policy, verifies, and removeBrevoConfig cleans up safely", async (t) => {
	const { env, sqlite } = await fixture(t, "UPDATE app_settings SET brevo_api_key = 'xkeysib-dom' WHERE id = 'default';");
	// Pre-existing strict DMARC record on Cloudflare.
	globalThis.__cfDns.push({ id: "rec_dmarc_existing", type: "TXT", name: "_dmarc.example.com", content: "v=DMARC1; p=reject;" });

	let created = false;
	let authenticated = false;
	let failNextAuth400 = true;
	const calls = [];
	globalThis.fetch = async (url, init = {}) => {
		const path = new URL(String(url)).pathname;
		calls.push(`${init.method ?? "GET"} ${path}`);
		if (path === "/v3/senders/domains" && (!init.method || init.method === "GET")) {
			return Response.json({
				domains: created ? [{ id: 7, domain_name: "example.com", verified: true, authenticated }] : [],
			});
		}
		if (path === "/v3/senders/domains" && init.method === "POST") {
			created = true;
			return Response.json({ id: 7, domain_name: "example.com" }, { status: 201 });
		}
		if (path === "/v3/senders/domains/example.com" && (!init.method || init.method === "GET")) {
			return Response.json({
				domain: "example.com",
				verified: true,
				authenticated,
				dns_records: {
					brevo_code: { type: "TXT", value: "brevo-code:abc123", host_name: "", status: authenticated },
					dkim_record: { type: "TXT", value: "k=rsa;p=KEYDATA", host_name: "mail._domainkey.", status: authenticated },
					dmarc_record: { type: "TXT", value: "v=DMARC1; p=none;", host_name: "_dmarc", status: true },
				},
			});
		}
		if (path === "/v3/senders/domains/example.com/authenticate" && init.method === "PUT") {
			if (failNextAuth400) {
				failNextAuth400 = false;
				return Response.json({ code: "invalid_parameter", message: "Records not found yet" }, { status: 400 });
			}
			authenticated = true;
			return Response.json({ domain_name: "example.com", message: "Domain has been authenticated successfully." });
		}
		if (path === "/v3/senders/domains/example.com" && init.method === "DELETE") {
			created = false;
			authenticated = false;
			return new Response(null, { status: 204 });
		}
		throw new Error(`Unexpected Brevo call: ${init.method} ${path}`);
	};

	const row = {
		id: "d_managed",
		userId: "owner",
		hostname: "example.com",
		zoneId: "zone_123",
		sendingProvider: "brevo",
		receivingProvider: "cloudflare",
	};

	// First setup: creates domain + writes brevo_code & DKIM TXT records, keeps existing DMARC untouched, handles initial 400 propagation gracefully.
	const afterSetup = await app.setupBrevoDomain(env, row);
	assert.equal(afterSetup.registered, true);
	assert.equal(afterSetup.status, "pending");
	assert.equal(afterSetup.dnsManaged, true);
	assert.equal(afterSetup.missingDns, 0);
	assert.equal(globalThis.__cfDns.length, 3);
	assert.ok(globalThis.__cfDns.some((r) => r.name === "example.com" && r.content === "brevo-code:abc123"));
	assert.ok(globalThis.__cfDns.some((r) => r.name === "mail._domainkey.example.com" && r.content === "k=rsa;p=KEYDATA"));
	assert.equal(globalThis.__cfDns.filter((r) => r.name === "_dmarc.example.com").length, 1);

	// Verify once propagated -> status becomes "verified".
	const afterVerify = await app.verifyBrevoDomainView(env, row);
	assert.equal(afterVerify.status, "verified");
	assert.equal(afterVerify.authenticated, true);

	// Manual zone leaves dnsManaged false and missingDns null.
	const manualView = await app.getBrevoDomainView(env, { ...row, zoneId: "manual" });
	assert.equal(manualView.dnsManaged, false);
	assert.equal(manualView.missingDns, null);

	// Clean up removes Brevo's records & domain while preserving the user's DMARC record.
	await app.removeBrevoConfig(env, row);
	assert.equal(created, false);
	assert.deepEqual(globalThis.__cfDns.map((r) => r.id), ["rec_dmarc_existing"]);

	// DB state still intact.
	assert.equal(sqlite.prepare("SELECT sending_provider FROM domains WHERE id = 'd_managed'").get().sending_provider, "brevo");
});

test("Brevo API routes enforce permissions, manage API key, switch/clean up sending provider, and send test mail", async (t) => {
	const { env, sqlite } = await fixture(t);
	const ownerToken = await app.createSession(env, "owner");
	const domToken = await app.createSession(env, "dom_admin");

	// Non-primary admin cannot manage the installation-wide Brevo API key.
	const forbiddenKey = await app.putBrevoKey(authRequest("https://mail.example.com/api/admin/brevo-key", "PUT", domToken, { apiKey: "xkeysib-1" }));
	assert.equal(forbiddenKey.status, 403);

	globalThis.fetch = async (url, init = {}) => {
		const path = new URL(String(url)).pathname;
		if (path === "/v3/account") {
			return init.headers["api-key"] === "xkeysib-valid"
				? Response.json({ email: "owner@example.com" })
				: Response.json({ message: "Key not found" }, { status: 401 });
		}
		if (path === "/v3/senders/domains") {
			return Response.json({ domains: [{ id: 1, domain_name: "example.com", verified: true, authenticated: true }] });
		}
		if (path === "/v3/senders/domains/example.com") {
			return Response.json({
				domain: "example.com",
				verified: true,
				authenticated: true,
				dns_records: {
					brevo_code: { type: "TXT", value: "brevo-code:ok", host_name: "", status: true },
					dkim_record: { type: "TXT", value: "k=rsa;p=OK", host_name: "mail._domainkey.", status: true },
				},
			});
		}
		if (path === "/v3/smtp/email" && init.method === "POST") {
			return Response.json({ messageId: "<test-ok@smtp-relay.mailin.fr>" }, { status: 201 });
		}
		if (path === "/v3/senders/domains/example.com/authenticate") {
			return Response.json({ domain_name: "example.com", message: "ok" });
		}
		if (path === "/v3/senders/domains/example.com" && init.method === "DELETE") {
			return new Response(null, { status: 204 });
		}
		return Response.json({}, { status: 404 });
	};

	const badKey = await app.putBrevoKey(authRequest("https://mail.example.com/api/admin/brevo-key", "PUT", ownerToken, { apiKey: "bad" }));
	assert.equal(badKey.status, 400);

	const savedKey = await app.putBrevoKey(authRequest("https://mail.example.com/api/admin/brevo-key", "PUT", ownerToken, { apiKey: "xkeysib-valid" }));
	assert.equal(savedKey.status, 200);
	assert.deepEqual(await savedKey.json(), { configured: true, source: "settings" });

	// Delegated domain admin can inspect and send test through Brevo on the owner's domain.
	const getBrevoRes = await app.getDomainBrevo(authRequest("https://mail.example.com/api/domains/d_managed/brevo", "GET", domToken), { params: Promise.resolve({ id: "d_managed" }) });
	assert.equal(getBrevoRes.status, 200);
	const getBrevoJson = await getBrevoRes.json();
	assert.equal(getBrevoJson.keyConfigured, true);
	assert.equal(getBrevoJson.brevo.status, "verified");

	const testRes = await app.postDomainBrevo(authRequest("https://mail.example.com/api/domains/d_managed/brevo", "POST", domToken, { action: "test" }), { params: Promise.resolve({ id: "d_managed" }) });
	assert.equal(testRes.status, 200);
	assert.deepEqual(await testRes.json(), { ok: true, to: "dom@example.com" });

	const presenceRes = await app.getSending(authRequest("https://mail.example.com/api/domains/d_managed/sending", "GET", domToken), { params: Promise.resolve({ id: "d_managed" }) });
	assert.equal(presenceRes.status, 200);
	const presenceJson = await presenceRes.json();
	assert.equal(presenceJson.brevo, true);
	assert.equal(presenceJson.brevoStatus, "verified");

	// Cross-installation admin gets 404 on d_managed.
	const otherToken = await app.createSession(env, "other_owner");
	const isolatedRes = await app.getDomainBrevo(authRequest("https://mail.example.com/api/domains/d_managed/brevo", "GET", otherToken), { params: Promise.resolve({ id: "d_managed" }) });
	assert.equal(isolatedRes.status, 404);

	// Cannot delete Brevo config while Brevo is active; after switching to none, DELETE succeeds.
	const blockedCleanup = await app.deleteSending(authRequest("https://mail.example.com/api/domains/d_managed/sending", "DELETE", domToken, { target: "brevo" }), { params: Promise.resolve({ id: "d_managed" }) });
	assert.equal(blockedCleanup.status, 400);

	const switched = await app.putSending(authRequest("https://mail.example.com/api/domains/d_managed/sending", "PUT", domToken, { provider: "none" }), { params: Promise.resolve({ id: "d_managed" }) });
	assert.equal(switched.status, 200);

	const cleaned = await app.deleteSending(authRequest("https://mail.example.com/api/domains/d_managed/sending", "DELETE", domToken, { target: "brevo" }), { params: Promise.resolve({ id: "d_managed" }) });
	assert.equal(cleaned.status, 200);

	// Removing key clears app_settings.brevo_api_key.
	const removedKey = await app.deleteBrevoKey(authRequest("https://mail.example.com/api/admin/brevo-key", "DELETE", ownerToken));
	assert.equal(removedKey.status, 200);
	assert.equal(sqlite.prepare("SELECT brevo_api_key FROM app_settings WHERE id = 'default'").get().brevo_api_key, null);
});
