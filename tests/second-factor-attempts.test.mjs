import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const directory = mkdtempSync(join(root, "node_modules", "second-factor-attempts-"));
after(() => rmSync(directory, { recursive: true, force: true }));
// completeLogin reads the request's cookie jar, which only exists inside Next's request scope.
const headersStub = join(directory, "next-headers-stub.mjs");
writeFileSync(headersStub, "export async function cookies() { return { get: () => undefined }; }\n");
await build({
	stdin: {
		contents: `
			export { SqliteDatabase } from "./server/runtime/sqlite-database.ts";
			export { applyMigrations } from "./server/runtime/migrate.ts";
			export { createLoginChallenge } from "./src/lib/auth/login-challenge.ts";
			export { generateTotpSecret, hotp, totpCounter } from "./src/lib/auth/totp.ts";
			export * as mfaVerify from "./src/app/api/auth/mfa/verify/route.ts";
			export * as device from "./src/app/api/auth/device/route.ts";
		`,
		resolveDir: root,
		sourcefile: "second-factor-attempts-entry.ts",
	},
	outfile: join(directory, "entry.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node24",
	tsconfig: join(root, "tsconfig.json"),
	packages: "external",
	alias: { "next/headers": headersStub, "next/server": "next/server.js", "cloudflare:workers": "./server/runtime/cloudflare-workers.ts" },
	logLevel: "silent",
});
const { SqliteDatabase, applyMigrations, createLoginChallenge, generateTotpSecret, hotp, totpCounter, mfaVerify, device } =
	await import(pathToFileURL(join(directory, "entry.mjs")).href);

// No LOGIN_RATE_LIMIT binding: the per-IP limiter allows everything, as it does for an attacker spread over many IPs.
async function fixture(t) {
	const database = new SqliteDatabase(":memory:");
	t.after(() => database.db.close());
	await applyMigrations(database, join(root, "drizzle/migrations"));
	const secret = generateTotpSecret();
	database.db.prepare(`INSERT INTO users
		(id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_mailboxes, totp_secret, totp_enabled, require_second_factor, created_at)
		VALUES ('alice', 'alice@one.test', 'hash', 'Alice', 'user', 0, 0, 0, ?, 1, 1, 1)`).run(secret);
	const env = { DB: database, KAILYMAIL_RUNTIME: "node", APP_URL: "https://mail.test" };
	globalThis.__kailymailNodeEnv = env;
	t.after(() => { delete globalThis.__kailymailNodeEnv; });
	const counter = totpCounter();
	const valid = new Set(await Promise.all([counter - 1, counter, counter + 1].map((step) => hotp(secret, step))));
	const goodCode = await hotp(secret, counter);
	const nextGoodCode = await hotp(secret, counter + 1);
	const wrongCode = ["000000", "111111", "222222", "333333"].find((code) => !valid.has(code));
	const post = (path, body) => new Request(`https://mail.test${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json", Origin: "https://mail.test" },
		body: JSON.stringify(body),
	});
	return {
		raw: database.db,
		goodCode,
		nextGoodCode,
		wrongCode,
		challenge: () => createLoginChallenge(env, "alice"),
		verify: (challengeToken, code) => mfaVerify.POST(post("/api/auth/mfa/verify", { challengeToken, code })),
		deviceVerify: (challengeToken, code) => device.POST(post("/api/auth/device", { challengeToken, code, deviceName: "Phone" })),
	};
}

test("a correct code still signs in after a few wrong ones and resets the append-only window", async t => {
	const f = await fixture(t);
	const challenge = await f.challenge();
	for (let index = 0; index < 4; index++) assert.equal((await f.verify(challenge, f.wrongCode)).status, 401);
	assert.equal((await f.verify(challenge, f.goodCode)).status, 200);

	const actions = f.raw.prepare("SELECT action FROM audit_logs WHERE target_user_id = 'alice' ORDER BY created_at ASC").all().map((row) => row.action);
	assert.equal(actions.filter((action) => action === "auth.second_factor_failed").length, 4);
	assert.equal(actions.filter((action) => action === "auth.second_factor_verified").length, 1);

	// After a successful verification, the account gets a fresh 5-attempt budget without deleting prior audit logs.
	const nextChallenge = await f.challenge();
	for (let index = 0; index < 4; index++) assert.equal((await f.verify(nextChallenge, f.wrongCode)).status, 401);
	assert.equal((await f.verify(nextChallenge, f.nextGoodCode)).status, 200);
	assert.equal(
		f.raw.prepare("SELECT count(*) AS count FROM audit_logs WHERE target_user_id = 'alice' AND action = 'auth.second_factor_failed'").get().count,
		8,
	);
});

test("wrong codes are limited per account, across challenges and both sign-in routes", async t => {
	const f = await fixture(t);
	for (let index = 0; index < 3; index++) assert.equal((await f.verify(await f.challenge(), f.wrongCode)).status, 401);
	for (let index = 0; index < 2; index++) assert.equal((await f.deviceVerify(await f.challenge(), f.wrongCode)).status, 401);
	assert.equal((await f.verify(await f.challenge(), f.goodCode)).status, 429);
	assert.equal((await f.deviceVerify(await f.challenge(), f.goodCode)).status, 429);
});

test("parallel guesses cannot outrun the per-account limit", async t => {
	const f = await fixture(t);
	const challenge = await f.challenge();
	const statuses = await Promise.all(Array.from({ length: 12 }, () => f.verify(challenge, f.wrongCode).then((response) => response.status)));
	const checked = statuses.filter((status) => status === 401).length;
	assert.ok(checked >= 1 && checked <= 5, `${checked} codes were checked`);
	assert.equal(checked + statuses.filter((status) => status === 429).length, 12);
});

test("standalone auth.second_factor_failed audit rows count toward the 5-attempt cap", async t => {
	const f = await fixture(t);
	const now = Math.floor(Date.now() / 1000);
	for (let index = 0; index < 5; index++) {
		f.raw.prepare("INSERT INTO audit_logs (id, target_user_id, action, created_at) VALUES (?, 'alice', 'auth.second_factor_failed', ?)").run(`aud_seed_${index}`, now);
	}
	assert.equal((await f.verify(await f.challenge(), f.goodCode)).status, 429);
});
