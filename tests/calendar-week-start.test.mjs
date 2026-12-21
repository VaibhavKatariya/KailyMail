import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "kailymail-calendar-week-start-"));
after(() => rmSync(dir, { recursive: true, force: true }));
await build({
	entryPoints: [join(root, "src/app/(calendar)/calendar/utils.ts")],
	outfile: join(dir, "utils.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	logLevel: "silent",
	alias: { "@": join(root, "src") },
});
const { dateKey, monthGridDates, startOfWeek, WEEKDAY_OPTIONS } = await import(pathToFileURL(join(dir, "utils.mjs")).href);

test("WEEKDAY_OPTIONS starts on Monday and ends on Sunday", () => {
	assert.deepEqual(
		WEEKDAY_OPTIONS.map((option) => option.value),
		[1, 2, 3, 4, 5, 6, 0],
	);
});

test("startOfWeek returns the Monday on or before the given day", () => {
	const cases = [
		["2026-12-21T12:00:00Z", "2026-12-21"], // Monday
		["2026-12-22T12:00:00Z", "2026-12-21"], // Tuesday
		["2026-12-26T12:00:00Z", "2026-12-21"], // Saturday
		["2026-12-27T12:00:00Z", "2026-12-21"], // Sunday -> previous Monday
		["2026-12-28T12:00:00Z", "2026-12-28"], // next Monday
	];
	const originalTZ = process.env.TZ;
	process.env.TZ = "UTC";
	try {
		for (const [input, expected] of cases) {
			assert.equal(dateKey(startOfWeek(new Date(input))), expected, input);
		}
	} finally {
		if (originalTZ === undefined) delete process.env.TZ;
		else process.env.TZ = originalTZ;
	}
});

test("monthGridDates produces 42 days starting on Monday", () => {
	const originalTZ = process.env.TZ;
	process.env.TZ = "UTC";
	try {
		// December 2026 starts on Tuesday (2026-12-01), so grid starts Monday 2026-11-30.
		const dec = monthGridDates(new Date("2026-12-15T12:00:00Z"));
		assert.equal(dec.length, 42);
		assert.equal(dateKey(dec[0]), "2026-11-30");
		assert.equal(dateKey(dec[41]), "2027-01-10");

		// November 2026 starts on Sunday (2026-11-01), so grid starts Monday 2026-10-26.
		const nov = monthGridDates(new Date("2026-11-15T12:00:00Z"));
		assert.equal(nov.length, 42);
		assert.equal(dateKey(nov[0]), "2026-10-26");
		assert.equal(dateKey(nov[6]), "2026-11-01");

		// June 2026 starts on Monday (2026-06-01), so grid starts Monday 2026-06-01.
		const jun = monthGridDates(new Date("2026-06-15T12:00:00Z"));
		assert.equal(jun.length, 42);
		assert.equal(dateKey(jun[0]), "2026-06-01");
	} finally {
		if (originalTZ === undefined) delete process.env.TZ;
		else process.env.TZ = originalTZ;
	}
});
