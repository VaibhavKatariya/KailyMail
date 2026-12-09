import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "node_modules", "kailymail-migrations-tracking-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

await build({
	stdin: {
		contents: `export * from "./src/lib/migrations/service.ts";`,
		resolveDir: root,
		sourcefile: "migrations-tracking-entry.ts",
	},
	outfile: join(outDir, "migrations.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node24",
	tsconfig: join(root, "tsconfig.json"),
	packages: "external",
	logLevel: "silent",
});

const { migrationDialect, getMigrationStatus, applyPendingMigrations } = await import(
	pathToFileURL(join(outDir, "migrations.mjs")).href
);

const pgBundle = JSON.parse(readFileSync(join(root, "src/lib/migrations/bundle-postgres.json"), "utf8"));
const mysqlBundle = JSON.parse(readFileSync(join(root, "src/lib/migrations/bundle-mysql.json"), "utf8"));

/**
 * Minimal external DB mock implementing `isExternalDatabase` + D1 `prepare`/`batch`
 * for PostgreSQL and MySQL migration tracking tests.
 */
function createMockExternalDb(dialect, initialTables = {}) {
	const tables = new Map();
	for (const [name, rows] of Object.entries(initialTables)) {
		tables.set(name, rows.map((nameValue) => ({ name: nameValue })));
	}
	const executedSql = [];

	const runStatement = (sql, values) => {
		const trimmed = sql.trim();
		executedSql.push(trimmed);

		// Check table existence in information_schema.tables
		const existsMatch = trimmed.match(/table_name = '([^']+)'/);
		if (trimmed.startsWith("SELECT table_name AS name FROM information_schema.tables") && existsMatch) {
			const tableName = existsMatch[1];
			return { first: tables.has(tableName) ? { name: tableName } : null, results: [] };
		}

		// Read migration names
		const selectAllMatch = trimmed.match(/^SELECT name FROM ([a-z_]+)$/);
		if (selectAllMatch) {
			const rows = tables.get(selectAllMatch[1]) ?? [];
			return { first: rows[0] ?? null, results: rows.map((row) => ({ ...row })) };
		}

		const selectWhereMatch = trimmed.match(/^SELECT name FROM ([a-z_]+) WHERE name = \?$/);
		if (selectWhereMatch) {
			const rows = tables.get(selectWhereMatch[1]) ?? [];
			const found = rows.find((row) => row.name === values[0]) ?? null;
			return { first: found, results: found ? [found] : [] };
		}

		// Rename legacy migration table
		const renameMatch = trimmed.match(/^ALTER TABLE ([a-z_]+) RENAME TO ([a-z_]+)$/);
		if (renameMatch) {
			const [, fromTable, toTable] = renameMatch;
			const rows = tables.get(fromTable) ?? [];
			tables.delete(fromTable);
			tables.set(toTable, rows);
			return { first: null, results: [] };
		}

		// Create migration ledger table
		const createMatch = trimmed.match(/^CREATE TABLE IF NOT EXISTS ([a-z_]+)/);
		if (createMatch) {
			const tableName = createMatch[1];
			if (!tables.has(tableName)) tables.set(tableName, []);
			return { first: null, results: [] };
		}

		// Record applied migration
		const insertMatch = trimmed.match(/^INSERT INTO ([a-z_]+) \(name\) VALUES \(\?\)$/);
		if (insertMatch) {
			const tableName = insertMatch[1];
			const rows = tables.get(tableName) ?? [];
			if (rows.some((row) => row.name === values[0])) {
				throw new Error(`Duplicate migration ${values[0]}`);
			}
			rows.push({ name: values[0] });
			tables.set(tableName, rows);
			return { first: null, results: [] };
		}

		// DDL/DML statement from migration bundle
		return { first: null, results: [] };
	};

	const prepare = (sql) => {
		const statement = {
			sql,
			values: [],
			bind(...values) {
				statement.values = values;
				return statement;
			},
			async all() {
				return { results: runStatement(sql, statement.values).results, success: true, meta: {} };
			},
			async run() {
				runStatement(sql, statement.values);
				return { results: [], success: true, meta: { changes: 1 } };
			},
			async first(column) {
				const row = runStatement(sql, statement.values).first;
				return (column ? row?.[column] : row) ?? null;
			},
		};
		return statement;
	};

	return {
		tables,
		executedSql,
		config: { dialect },
		createDrizzle() {
			return {};
		},
		prepare,
		async batch(statements) {
			const results = [];
			for (const statement of statements) {
				results.push(await statement.run());
			}
			return results;
		},
	};
}

for (const [dialect, bundle] of [
	["postgres", pgBundle],
	["mysql", mysqlBundle],
]) {
	test(`fresh ${dialect} initialization creates and records migrations in kailymail_migrations`, async () => {
		const db = createMockExternalDb(dialect);
		assert.equal(migrationDialect(db), dialect);

		const initial = await getMigrationStatus(db);
		assert.equal(initial.ready, false);
		assert.equal(initial.pending.length, bundle.migrations.length);
		assert.deepEqual(initial.unknown, []);

		const result = await applyPendingMigrations(db);
		assert.equal(result.ready, true);
		assert.deepEqual(result.pending, []);
		assert.deepEqual(result.unknown, []);
		assert.equal(result.applied.length, bundle.migrations.length);

		assert.equal(db.tables.has("kailymail_migrations"), true);
		assert.equal(db.tables.has("kailymail_migrations"), false);
		assert.equal(db.tables.get("kailymail_migrations").length, bundle.migrations.length);
		assert.ok(db.executedSql.some((sql) => sql.startsWith("CREATE TABLE IF NOT EXISTS kailymail_migrations")));
	});

	test(`existing ${dialect} database with kailymail_migrations safely renames ledger to kailymail_migrations and applies only newer migrations`, async () => {
		const splitIndex = Math.max(1, bundle.migrations.length - 2);
		const alreadyApplied = bundle.migrations.slice(0, splitIndex).map((m) => m.name);
		const expectedPending = bundle.migrations.slice(splitIndex).map((m) => m.name);

		const db = createMockExternalDb(dialect, { kailymail_migrations: alreadyApplied });

		// getAppliedMigrationNames reads legacy table before upgrade.
		const before = await getMigrationStatus(db);
		assert.equal(before.ready, false);
		assert.deepEqual(before.pending, expectedPending);
		assert.deepEqual(before.unknown, []);

		// applyPendingMigrations renames kailymail_migrations -> kailymail_migrations and applies only newer pending migrations.
		const upgraded = await applyPendingMigrations(db);
		assert.equal(upgraded.ready, true);
		assert.deepEqual(upgraded.pending, []);
		assert.deepEqual(upgraded.unknown, []);
		assert.deepEqual(upgraded.applied, expectedPending);

		assert.equal(db.tables.has("kailymail_migrations"), false);
		assert.equal(db.tables.has("kailymail_migrations"), true);
		assert.deepEqual(
			db.tables.get("kailymail_migrations").map((row) => row.name),
			bundle.migrations.map((m) => m.name),
		);
		assert.ok(db.executedSql.includes("ALTER TABLE kailymail_migrations RENAME TO kailymail_migrations"));
	});
}
