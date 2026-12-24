import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app: unitApp } = await loadApp("send-as-unit", `
	export * from "./src/lib/send-as/utils.ts";
	export * from "./src/lib/send-as/secrets.ts";
	export { buildRfc822Message } from "./src/lib/send-as/smtp-client.ts";
`);

const { app, newDatabase } = await loadApp("send-as-integration", `
	export { GET as getGeneral, PUT as putGeneral } from "./src/app/api/admin/general/route.ts";
	export { GET as listSendAsApi, POST as addSendAsApi } from "./src/app/api/send-as/route.ts";
	export { PATCH as patchSendAsApi, DELETE as deleteSendAsApi } from "./src/app/api/send-as/[id]/route.ts";
	export { POST as verifySendAsApi } from "./src/app/api/send-as/[id]/verify/route.ts";
	export { POST as confirmSendAsApi } from "./src/app/api/send-as/[id]/confirm/route.ts";
	export { POST as resendSendAsApi } from "./src/app/api/send-as/[id]/resend/route.ts";
	export { GET as getSendAsDnsApi, POST as postSendAsDnsApi } from "./src/app/api/send-as/[id]/dns/route.ts";
	export { GET as listMailboxes } from "./src/app/api/mailboxes/route.ts";
	export { GET as listDomains } from "./src/app/api/domains/route.ts";
	export { getAuthorizedSenderAddress } from "./src/lib/email/sender.ts";
	export { pickSystemSender } from "./src/lib/email/system-mail.ts";
	export { findVerifiedSendAs, resolveSendAsRoute } from "./src/lib/send-as/service.ts";
	export { createSession } from "./src/lib/auth/session.ts";
`, {
	mocks: {
		"next/headers": "export async function cookies() { return { get: () => undefined }; }",
		"@/lib/email/system-mail": `
			export async function sendSystemEmail(_env, input) {
				if (globalThis.__sendAsFailSystemMail) throw new Error("relay rejected");
				globalThis.__sendAsEmails ??= [];
				globalThis.__sendAsEmails.push(input);
				return !globalThis.__sendAsNoSystemSender;
			}
			export async function pickSystemSender() { return null; }
		`,
		"./smtp-client": `
			export async function checkSmtpLogin(_env, config) {
				globalThis.__sendAsSmtpChecks ??= [];
				globalThis.__sendAsSmtpChecks.push(config);
				if (globalThis.__sendAsFailSmtp) return { ok: false, error: "535 Authentication failed" };
				return { ok: true };
			}
			export async function sendWithSmtpLogin(_env, config, message) {
				globalThis.__sendAsSmtpSent ??= [];
				globalThis.__sendAsSmtpSent.push({ config, message });
				return { messageId: "<smtp-sent@external.example>" };
			}
		`,
		"@/lib/cloudflare-dns": `
			export async function listDnsRecords() { return []; }
			export async function createDnsRecord(_env, _zoneId, record) { return { id: "rec_1", ...record }; }
			export async function deleteDnsRecord() {}
			export async function listMxRecords() { return []; }
			export async function updateDnsRecord() {}
		`,
		"@/lib/domains/resend-domain": `
			export async function getResendDomainView(_env, domain) {
				const hostname = domain.hostname ?? domain;
				return globalThis.__resendViews?.[hostname] ?? {
					registered: false, verified: false, status: "unregistered", dnsManaged: false, missingDns: null,
					records: [],
				};
			}
			export async function setupResendDomain(_env, domain) {
				const hostname = domain.hostname ?? domain;
				const view = {
					registered: true, verified: false, status: "pending", dnsManaged: false, missingDns: null,
					records: [{ type: "TXT", name: "resend._domainkey." + hostname, value: "p=abc", priority: null, status: "missing" }],
				};
				globalThis.__resendViews ??= {};
				globalThis.__resendViews[hostname] = view;
				return view;
			}
			export async function verifyResendDomainView(_env, domain) {
				const hostname = domain.hostname ?? domain;
				const verified = !!globalThis.__resendReady?.[hostname];
				const view = {
					registered: true, verified, status: verified ? "verified" : "pending", dnsManaged: false, missingDns: null,
					records: [{ type: "TXT", name: "resend._domainkey." + hostname, value: "p=abc", priority: null, status: verified ? "ok" : "missing" }],
				};
				globalThis.__resendViews ??= {};
				globalThis.__resendViews[hostname] = view;
				return view;
			}
		`,
	},
});

const originalFetch = globalThis.fetch;

async function setupFixture(t, extraSql = "") {
	globalThis.__sendAsEmails = [];
	globalThis.__sendAsFailSystemMail = false;
	globalThis.__sendAsNoSystemSender = false;
	globalThis.__sendAsSmtpChecks = [];
	globalThis.__sendAsSmtpSent = [];
	globalThis.__sendAsFailSmtp = false;
	globalThis.__resendViews = {};
	globalThis.__resendReady = {};

	const { env, sqlite } = await newDatabase(t, `
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_domains, can_manage_mailboxes, created_by_user_id, created_at) VALUES
			('owner', 'owner@hosted.example', 'hash', 'Owner', 'admin', 1, 1, 1, 1, NULL, 1000),
			('alice', 'alice@hosted.example', 'hash', 'Alice', 'user', 0, 0, 0, 0, 'owner', 1000),
			('bob', 'bob@hosted.example', 'hash', 'Bob', 'user', 0, 0, 0, 0, 'owner', 1000);
		INSERT INTO domains (id, user_id, hostname, zone_id, status, receiving_provider, sending_provider, dns_skipped, created_at) VALUES
			('d_host', 'owner', 'hosted.example', 'manual', 'active', 'cloudflare', 'resend', 1, 1000);
		INSERT INTO mailboxes (id, user_id, domain_id, local_part, display_name, type, created_at) VALUES
			('m_owner', 'owner', 'd_host', 'owner', 'Owner', 'personal', 1000),
			('m_alice', 'alice', 'd_host', 'alice', 'Alice', 'personal', 1000),
			('m_bob', 'bob', 'd_host', 'bob', 'Bob', 'personal', 1000);
		${extraSql}
	`);
	const envWithKeys = {
		...env,
		KAILYMAIL_RUNTIME: "node",
		KAILYMAIL_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef",
		RESEND_API_KEY: "re_test_key",
	};
	globalThis.__kailymailNodeEnv = envWithKeys;

	t.after(() => {
		globalThis.fetch = originalFetch;
		delete globalThis.__kailymailNodeEnv;
	});

	const tokens = {};
	for (const id of ["owner", "alice", "bob"]) {
		tokens[id] = await app.createSession(envWithKeys, id);
	}

	const call = (handler, userKey, { method = "GET", body, url = "https://kailymail.test/api/send-as", params } = {}) => {
		const headers = { authorization: `Bearer ${tokens[userKey]}`, origin: "https://kailymail.test" };
		if (body !== undefined) headers["content-type"] = "application/json";
		const req = new Request(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
		return params ? handler(req, { params: Promise.resolve(params) }) : handler(req);
	};

	return { sqlite, env: envWithKeys, call };
}

test("send-as utils normalize addresses, hash codes, and reject unsafe SMTP hosts", async () => {
	assert.equal(unitApp.normalizeSendAsAddress("  Alice+Tag@Example.COM "), "alice+tag@example.com");
	assert.equal(unitApp.normalizeSendAsAddress("not-an-email"), null);
	assert.equal(unitApp.isUnsafeSmtpHost("127.0.0.1"), true);
	assert.equal(unitApp.isUnsafeSmtpHost("10.0.0.5"), true);
	assert.equal(unitApp.isUnsafeSmtpHost("192.168.1.10"), true);
	assert.equal(unitApp.isUnsafeSmtpHost("100.64.0.1"), true);
	assert.equal(unitApp.isUnsafeSmtpHost("mail.internal"), true);
	assert.equal(unitApp.isUnsafeSmtpHost("localhost"), true);
	assert.equal(unitApp.isUnsafeSmtpHost("smtp.gmail.com"), false);

	const code = unitApp.makeSendAsCode();
	assert.match(code, /^\d{6}$/);
	const digest = await unitApp.hashSendAsCode(code, "sas_1");
	assert.equal(unitApp.sameDigest(digest, await unitApp.hashSendAsCode(code, "sas_1")), true);
	assert.equal(unitApp.sameDigest(digest, await unitApp.hashSendAsCode("000000", "sas_2")), false);
});

test("send-as secrets encrypt/decrypt using KAILYMAIL_ENCRYPTION_KEY and MCP_ENCRYPTION_KEY fallback", async () => {
	const envPrimary = { KAILYMAIL_ENCRYPTION_KEY: "super-secret-kailymail-key" };
	assert.equal(unitApp.sendAsEncryptionReady(envPrimary), true);
	const sealed = await unitApp.sealSendAsSecret(envPrimary, "app-pass-123", "sas_1");
	assert.equal(sealed.startsWith("v1."), true);
	assert.equal(await unitApp.unsealSendAsSecret(envPrimary, sealed, "sas_1"), "app-pass-123");
	await assert.rejects(() => unitApp.unsealSendAsSecret(envPrimary, sealed, "sas_other"), /KAILYMAIL_ENCRYPTION_KEY/);

	const envFallback = { MCP_ENCRYPTION_KEY: "fallback-secret-mcp-key" };
	assert.equal(unitApp.sendAsEncryptionReady(envFallback), true);
	const sealedFallback = await unitApp.sealSendAsSecret(envFallback, "pw", "ctx");
	assert.equal(await unitApp.unsealSendAsSecret(envFallback, sealedFallback, "ctx"), "pw");

	assert.equal(unitApp.sendAsEncryptionReady({ KAILYMAIL_ENCRYPTION_KEY: "short" }), false);
});

test("buildRfc822Message sanitizes headers, formats multipart body, and encodes attachments", () => {
	const { messageId, raw } = unitApp.buildRfc822Message({
		from: "Alice <alice@outside.example>",
		to: ["bob@recipient.example"],
		subject: "Hello\r\nBcc: evil@attacker.example",
		headers: { "Reply-To": "reply@outside.example", From: "spoof@evil.example" },
		text: "Plain body",
		html: "<p>HTML body</p>",
		attachments: [{ filename: "note\".txt", type: "text/plain", content: new TextEncoder().encode("abc").buffer, disposition: "attachment" }],
	});
	assert.match(messageId, /^<.+@outside\.example>$/);
	assert.equal(raw.includes("From: Alice <alice@outside.example>"), true);
	assert.equal(raw.includes("spoof@evil.example"), false);
	assert.equal(raw.includes("\r\nBcc: evil@attacker.example"), false);
	assert.equal(raw.includes("Reply-To: reply@outside.example"), true);
	assert.equal(raw.includes("multipart/mixed"), true);
	assert.equal(raw.includes("multipart/alternative"), true);
	assert.equal(raw.includes('filename="note_.txt"'), true);
});

test("admin toggle controls Send-as availability; ordinary users cannot toggle it", async (t) => {
	const { call } = await setupFixture(t);

	const forbidden = await call(app.putGeneral, "alice", { method: "PUT", body: { sendAsEnabled: true } });
	assert.equal(forbidden.status, 403);

	const blockedAdd = await call(app.addSendAsApi, "alice", { method: "POST", body: { address: "alice@gmail.com" } });
	assert.equal(blockedAdd.status, 403);

	const enable = await call(app.putGeneral, "owner", { method: "PUT", body: { sendAsEnabled: true } });
	assert.equal(enable.status, 200);
	const enabledBody = await enable.json();
	assert.equal(enabledBody.sendAs.enabled, true);

	const get = await call(app.listSendAsApi, "alice");
	assert.equal(get.status, 200);
	const body = await get.json();
	assert.equal(body.options.enabled, true);
	assert.equal(body.options.provider, "resend");
	assert.equal(body.options.dnsAdminOnly, true);
	assert.equal(body.options.encryptionReady, true);
});

test("email code verification verifies ownership, rejects wrong codes cleanly, and unlocks sender usage", async (t) => {
	const { sqlite, env, call } = await setupFixture(t, `UPDATE app_settings SET send_as_enabled = 1 WHERE id = 'default';`);

	// Rejects addresses on domains hosted by KailyMail
	const hostedRes = await call(app.addSendAsApi, "alice", { method: "POST", body: { address: "other@hosted.example" } });
	assert.equal(hostedRes.status, 400);

	// Adds external address
	const addRes = await call(app.addSendAsApi, "alice", {
		method: "POST",
		body: { address: "Alice@External.Example", name: "Alice External", replyTo: "replies@external.example" },
	});
	assert.equal(addRes.status, 201);
	const added = (await addRes.json()).address;
	assert.equal(added.address, "alice@external.example");
	assert.equal(added.status, "pending");

	// Duplicate blocked
	const dupRes = await call(app.addSendAsApi, "alice", { method: "POST", body: { address: "alice@external.example" } });
	assert.equal(dupRes.status, 400);

	// Pending address does not appear in mailboxes?view=senders yet
	const sendersBefore = await (await call(app.listMailboxes, "alice", { url: "https://kailymail.test/api/mailboxes?view=senders" })).json();
	assert.equal(sendersBefore.mailboxes[0].senderAddresses.includes("alice@external.example"), false);

	// Start code verification
	const verifyRes = await call(app.verifySendAsApi, "alice", { method: "POST", params: { id: added.id }, body: { method: "code" } });
	assert.equal(verifyRes.status, 200);
	assert.equal(globalThis.__sendAsEmails.length, 1);
	const codeMatch = globalThis.__sendAsEmails[0].text.match(/\b(\d{6})\b/);
	assert.ok(codeMatch);

	// Immediate resend enforces 60s cooldown, and succeeds once cooldown passes
	const blockedResend = await call(app.resendSendAsApi, "alice", { method: "POST", params: { id: added.id }, body: {} });
	assert.equal(blockedResend.status, 429);
	sqlite.prepare("UPDATE send_as_addresses SET code_expires_at = ? WHERE id = ?").run(Math.floor((Date.now() + 13 * 60_000) / 1000), added.id);
	const resendRes = await call(app.resendSendAsApi, "alice", { method: "POST", params: { id: added.id }, body: {} });
	assert.equal(resendRes.status, 200);
	assert.equal(globalThis.__sendAsEmails.length, 2);
	const latestCode = globalThis.__sendAsEmails[1].text.match(/\b(\d{6})\b/)?.[1];
	assert.ok(latestCode);

	// Wrong code fails without verifying
	const badCode = latestCode === "000000" ? "999999" : "000000";
	const wrongRes = await call(app.confirmSendAsApi, "alice", { method: "POST", params: { id: added.id }, body: { code: badCode } });
	assert.equal(wrongRes.status, 400);

	// Correct code verifies
	const okRes = await call(app.confirmSendAsApi, "alice", { method: "POST", params: { id: added.id }, body: { code: latestCode } });
	assert.equal(okRes.status, 200);
	const verified = (await okRes.json()).address;
	assert.equal(verified.status, "verified");

	// Appears for Alice, NOT for Bob
	const aliceSenders = await (await call(app.listMailboxes, "alice", { url: "https://kailymail.test/api/mailboxes?view=senders" })).json();
	const bobSenders = await (await call(app.listMailboxes, "bob", { url: "https://kailymail.test/api/mailboxes?view=senders" })).json();
	assert.equal(aliceSenders.mailboxes[0].senderAddresses.includes("alice@external.example"), true);
	assert.equal(bobSenders.mailboxes[0].senderAddresses.includes("alice@external.example"), false);

	// Sender authorization formats Alice's configured display name and blocks Bob
	const authAlice = await app.getAuthorizedSenderAddress(env, { userId: "alice", mailboxId: "m_alice", from: "alice@external.example" });
	assert.equal(authAlice.sendAsId, added.id);
	assert.equal(authAlice.fromAddr, '"Alice External" <alice@external.example>');
	await assert.rejects(() => app.getAuthorizedSenderAddress(env, { userId: "bob", mailboxId: "m_bob", from: "alice@external.example" }), /Sender address does not match/);

	// PATCH updates display name and replyTo; DELETE removes address
	const patchRes = await call(app.patchSendAsApi, "alice", { method: "PATCH", params: { id: added.id }, body: { name: "Alice Updated" } });
	assert.equal(patchRes.status, 200);
	assert.equal((await patchRes.json()).address.name, "Alice Updated");

	const delRes = await call(app.deleteSendAsApi, "alice", { method: "DELETE", params: { id: added.id } });
	assert.equal(delRes.status, 200);
	assert.equal(await app.findVerifiedSendAs(env, "alice", "alice@external.example"), null);
});

test("DNS verification is restricted to domain admins, registers send-as domain with provider, and avoids system mail fallback", async (t) => {
	const { sqlite, call } = await setupFixture(t, `UPDATE app_settings SET send_as_enabled = 1 WHERE id = 'default';`);

	// Ordinary user cannot use DNS verification
	const aliceAdd = (await (await call(app.addSendAsApi, "alice", { method: "POST", body: { address: "alice@brand.example" } })).json()).address;
	const aliceDnsDenied = await call(app.verifySendAsApi, "alice", { method: "POST", params: { id: aliceAdd.id }, body: { method: "dns" } });
	assert.equal(aliceDnsDenied.status, 403);

	// Admin picks DNS, runs setup & verify via Resend
	const ownerAdd = (await (await call(app.addSendAsApi, "owner", { method: "POST", body: { address: "team@brand.example" } })).json()).address;
	const pickDns = await call(app.verifySendAsApi, "owner", { method: "POST", params: { id: ownerAdd.id }, body: { method: "dns" } });
	assert.equal(pickDns.status, 200);
	assert.equal((await pickDns.json()).address.domain, "brand.example");

	const setupRes = await call(app.postSendAsDnsApi, "owner", { method: "POST", params: { id: ownerAdd.id }, body: { action: "setup" } });
	assert.equal(setupRes.status, 200);
	assert.equal((await setupRes.json()).dns.registered, true);

	globalThis.__resendReady["brand.example"] = true;
	const verifyRes = await call(app.postSendAsDnsApi, "owner", { method: "POST", params: { id: ownerAdd.id }, body: { action: "verify" } });
	assert.equal(verifyRes.status, 200);
	const verifyBody = await verifyRes.json();
	assert.equal(verifyBody.dns.verified, true);
	assert.equal(verifyBody.address.status, "verified");

	// Domain appears in /api/domains with sendAs = true
	const domList = await (await call(app.listDomains, "owner", { url: "https://kailymail.test/api/domains" })).json();
	const sendAsDom = domList.domains.find((d) => d.hostname === "brand.example");
	assert.equal(sendAsDom?.sendAs, true);
	assert.equal(sendAsDom?.sendingProvider, "resend");
	assert.equal(sqlite.prepare("SELECT send_as FROM domains WHERE hostname = 'brand.example'").get().send_as, 1);
});

test("SMTP verification tests login, stores encrypted secret, and decrypts for outbound routing", async (t) => {
	const { sqlite, env, call } = await setupFixture(t, `UPDATE app_settings SET send_as_enabled = 1 WHERE id = 'default';`);

	const added = (await (await call(app.addSendAsApi, "alice", { method: "POST", body: { address: "alice@smtp.example", name: "Alice SMTP" } })).json()).address;

	// Rejects private/loopback SMTP hosts
	const ssrfRes = await call(app.verifySendAsApi, "alice", {
		method: "POST",
		params: { id: added.id },
		body: { method: "smtp", smtp: { host: "127.0.0.1", port: 587, security: "starttls", username: "u", password: "pw" } },
	});
	assert.equal(ssrfRes.status, 400);

	// Bad credentials do not save SMTP row as verified
	globalThis.__sendAsFailSmtp = true;
	const failRes = await call(app.verifySendAsApi, "alice", {
		method: "POST",
		params: { id: added.id },
		body: { method: "smtp", smtp: { host: "smtp.external-mail.com", port: 465, security: "tls", username: "u", password: "bad" } },
	});
	assert.equal(failRes.status, 400);

	// Valid credentials encrypt password and verify immediately
	globalThis.__sendAsFailSmtp = false;
	const okRes = await call(app.verifySendAsApi, "alice", {
		method: "POST",
		params: { id: added.id },
		body: { method: "smtp", smtp: { host: "smtp.external-mail.com", port: 465, security: "tls", username: "alice@smtp.example", password: "app-password-secret" } },
	});
	const okPayload = await okRes.json();
	assert.equal(okRes.status, 200, JSON.stringify(okPayload));
	const verified = okPayload.address;
	assert.equal(verified.status, "verified");
	assert.equal(verified.method, "smtp");
	assert.equal(verified.smtpHost, "smtp.external-mail.com");

	const storedRow = sqlite.prepare("SELECT smtp_password FROM send_as_addresses WHERE id = ?").get(added.id);
	assert.equal(storedRow.smtp_password.startsWith("v1."), true);
	assert.equal(storedRow.smtp_password.includes("app-password-secret"), false);

	const row = await app.findVerifiedSendAs(env, "alice", "alice@smtp.example");
	const route = await app.resolveSendAsRoute(env, row);
	assert.equal(route?.kind, "smtp");
	await route.send({ from: "alice@smtp.example", to: ["dest@example.org"], subject: "Hi", text: "Hello" });
	assert.equal(globalThis.__sendAsSmtpSent.length, 1);
	assert.equal(globalThis.__sendAsSmtpSent[0].config.password, "app-password-secret");
});
