import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "tests", ".tmp-mcp-bulk-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

await build({
	entryPoints: {
		mcp: join(root, "src/lib/mcp/admin-tools.ts"),
		bulkAdmin: join(root, "src/lib/accounts/bulk-admin.ts"),
		bulkUtils: join(root, "src/app/(admin)/accounts/bulk-accounts-utils.ts"),
		database: join(root, "server/runtime/sqlite-database.ts"),
		migrate: join(root, "server/runtime/migrate.ts"),
	},
	outdir: outDir,
	outExtension: { ".js": ".mjs" },
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node22",
	tsconfig: join(root, "tsconfig.json"),
	packages: "external",
	alias: {
		"@": join(root, "src"),
		"next/headers": "next/headers.js",
		"next/server": "next/server.js",
		"cloudflare:workers": join(root, "server/runtime/cloudflare-workers.ts"),
	},
	logLevel: "silent",
});

const load = (name) => import(pathToFileURL(join(outDir, `${name}.mjs`)).href);
const { registerAdminMcpTools } = await load("mcp");
const { BULK_ACCOUNT_LIMIT } = await load("bulkAdmin");
const { parseBulkAccounts } = await load("bulkUtils");
const { SqliteDatabase } = await load("database");
const { applyMigrations } = await load("migrate");

async function tools(t, userId, scopes = ["accounts"]) {
	const database = new SqliteDatabase(join(outDir, `${crypto.randomUUID()}.sqlite`));
	t.after(() => database.db.close());
	await applyMigrations(database, join(root, "drizzle/migrations"));
	database.db.exec(`
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, can_manage_users, can_manage_mailboxes, can_manage_domains, created_at) VALUES
			('root', 'root@example.com', 'h', 'Root', 'admin', 1, 1, 1, 1, 1),
			('adm2', 'adm2@example.com', 'h', 'Admin2', 'admin', 0, 1, 1, 1, 1),
			('adm3', 'adm3@example.com', 'h', 'Admin3', 'admin', 0, 0, 0, 0, 1),
			('u1', 'u1@example.com', 'h', 'One', 'user', 0, 0, 0, 0, 1),
			('u2', 'u2@example.com', 'h', 'Two', 'user', 0, 0, 0, 0, 1);
		UPDATE users SET created_by_user_id = 'root' WHERE id IN ('adm2', 'adm3', 'u1', 'u2');
		INSERT INTO domains (id, user_id, hostname, zone_id, status, receiving_provider, routing_enabled, sending_enabled, created_at) VALUES
			('d1', 'root', 'example.com', 'zone-1', 'active', 'smtp', 0, 0, 1);
	`);
	const env = { DB: database };
	globalThis.__kailymailNodeEnv = env;
	t.after(() => { delete globalThis.__kailymailNodeEnv; });
	const row = database.db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
	const user = {
		id: row.id,
		email: row.email,
		name: row.name,
		role: row.role,
		isPrimaryAdmin: !!row.is_primary_admin,
		canManageUsers: !!row.can_manage_users,
		canManageMailboxes: !!row.can_manage_mailboxes,
		canManageDomains: !!row.can_manage_domains,
		createdByUserId: row.created_by_user_id,
		createdAt: new Date(row.created_at),
	};
	const registered = new Map();
	const server = { registerTool: (name, meta, handler) => registered.set(name, { meta, handler }) };
	registerAdminMcpTools(server, { user, scopes }, "http://localhost", "Bearer test");
	const call = async (name, input) => {
		const res = await registered.get(name).handler(input);
		return { isError: !!res.isError, data: JSON.parse(res.content[0].text) };
	};
	return { call, registered, sqlite: database.db };
}

test("parseBulkAccounts handles headers, optional password/personal email, duplicates, and invalid rows", () => {
	assert.equal(BULK_ACCOUNT_LIMIT, 50);
	const parsed = parseBulkAccounts([
		"name,email,personal email,password",
		"Ada,ada@example.com,ada@gmail.com,secretpass",
		"Grace,grace@example.com,,",
		"Dup,ada@example.com,ada2@gmail.com,",
		"Bad,not-an-email,x@gmail.com,",
		"Short,bob@example.com,bob@gmail.com,123",
	].join("\n"));
	assert.equal(parsed.rows.length, 2);
	assert.equal(parsed.rows[0].email, "ada@example.com");
	assert.equal(parsed.rows[1].email, "grace@example.com");
	assert.deepEqual(parsed.invalid.map((item) => item.reason), ["duplicate", "badEmail", "shortPassword"]);
});

test("bulk_create_accounts creates valid rows and reports duplicates, unmanaged domains and bad rows without stopping", async (t) => {
	const { call, sqlite } = await tools(t, "root");
	const { data, isError } = await call("bulk_create_accounts", {
		accounts: [
			{ name: "Ann", username: "ann", domain: "example.com", personalEmail: "ann@gmail.com", sendSetupEmail: false },
			{ email: "ann@example.com", personalEmail: "ann@gmail.com" },
			{ email: "u1@example.com", personalEmail: "u1@gmail.com" },
			{ email: "bob@example.com", personalEmail: "not-an-email" },
			{ email: "cy@elsewhere.org", personalEmail: "cy@gmail.com" },
			{ email: "dee@example.com", personalEmail: "dee@gmail.com", password: "short", sendSetupEmail: false },
			{ email: "eli@example.com", sendSetupEmail: false },
		],
	});
	assert.equal(isError, false, JSON.stringify(data));
	assert.deepEqual(data.results.map((result) => result.status), ["created", "skipped", "skipped", "failed", "failed", "failed", "created"], JSON.stringify(data));
	assert.equal(data.results[1].reason, "Listed twice");
	assert.equal(data.results[2].reason, "Already registered");
	assert.equal(data.results[4].reason, "The domain is not one you manage");
	assert.equal(data.created, 2);
	assert.ok(sqlite.prepare("SELECT 1 FROM users WHERE email = 'eli@example.com'").get());
	assert.equal(sqlite.prepare("SELECT 1 FROM users WHERE email = 'cy@elsewhere.org'").get(), undefined);
});

test("non-primary admin cannot create admin accounts in bulk", async (t) => {
	const { call } = await tools(t, "adm2");
	const { data } = await call("bulk_create_accounts", {
		accounts: [
			{ email: "boss@example.com", role: "admin", sendSetupEmail: false },
			{ email: "fine@example.com", sendSetupEmail: false },
		],
	});
	assert.equal(data.results[0].status, "failed");
	assert.equal(data.results[1].status, "created");
});

test("bulk_disable_accounts refuses primary admin, self, and unmanageable admins", async (t) => {
	const { call, sqlite } = await tools(t, "adm2");
	const { data } = await call("bulk_disable_accounts", {
		accounts: ["root@example.com", "adm2@example.com", "adm3@example.com", "u1@example.com", "u2", "nobody@example.com", "u1@example.com"],
	});
	assert.deepEqual(data.results.map((result) => result.status), ["skipped", "skipped", "skipped", "disabled", "disabled", "skipped", "skipped"]);
	assert.equal(data.results[0].reason, "The primary admin cannot be disabled");
	assert.equal(data.results[1].reason, "This is you");
	assert.equal(data.results[2].reason, "Only the primary admin can manage admin accounts");
	assert.equal(data.disabled, 2);
	const disabled = sqlite.prepare("SELECT id FROM users WHERE disabled ORDER BY id").all().map((row) => row.id);
	assert.deepEqual(disabled, ["u1", "u2"]);
});

test("primary admin may disable another admin but not themself", async (t) => {
	const { call, sqlite } = await tools(t, "root");
	const { data } = await call("bulk_disable_accounts", { accounts: ["adm3@example.com", "root@example.com"] });
	assert.deepEqual(data.results.map((result) => result.status), ["disabled", "skipped"]);
	assert.equal(sqlite.prepare("SELECT disabled FROM users WHERE id = 'root'").get().disabled, 0);
});

test("without the accounts scope the bulk tools are not registered", async (t) => {
	const { registered } = await tools(t, "root", ["domains"]);
	assert.equal(registered.has("bulk_create_accounts"), false);
	assert.equal(registered.has("bulk_disable_accounts"), false);
});

test("an admin without user-management rights is denied", async (t) => {
	const { call, sqlite } = await tools(t, "adm3");
	for (const [name, input] of [
		["bulk_create_accounts", { accounts: [{ email: "z@example.com" }] }],
		["bulk_disable_accounts", { accounts: ["u1@example.com"] }],
	]) {
		const { data, isError } = await call(name, input);
		assert.equal(isError, true);
		assert.match(data.error, /Permission denied/);
	}
	assert.equal(sqlite.prepare("SELECT disabled FROM users WHERE id = 'u1'").get().disabled, 0);
});
