import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(tmpdir(), "kailymail-mailto-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

async function loadMailtoModule() {
	const outfile = join(outDir, "mailto.mjs");
	await build({
		entryPoints: [join(root, "src/lib/compose/mailto.ts")],
		bundle: true,
		format: "esm",
		platform: "node",
		outfile,
		alias: { "@": join(root, "src") },
		logLevel: "silent",
	});
	return import(pathToFileURL(outfile).href);
}

test("parseMailtoUri returns null for empty or bare mailto inputs", async () => {
	const { parseMailtoUri } = await loadMailtoModule();
	assert.equal(parseMailtoUri(null), null);
	assert.equal(parseMailtoUri(undefined), null);
	assert.equal(parseMailtoUri(""), null);
	assert.equal(parseMailtoUri("   "), null);
	assert.equal(parseMailtoUri("mailto:"), null);
	assert.equal(parseMailtoUri("MAILTO:?subject="), null);
});

test("parseMailtoUri parses single and multiple recipients and strips mailto prefix", async () => {
	const { parseMailtoUri } = await loadMailtoModule();
	assert.deepEqual(parseMailtoUri("mailto:alice@example.com"), {
		to: ["alice@example.com"],
		cc: [],
		bcc: [],
		subject: "",
		body: "",
	});
	assert.deepEqual(parseMailtoUri("alice@example.com, bob+tag@example.com, ALICE@example.com"), {
		to: ["alice@example.com", "bob+tag@example.com"],
		cc: [],
		bcc: [],
		subject: "",
		body: "",
	});
});

test("parseMailtoUri parses subject, body, cc, bcc, and to query parameters case-insensitively", async () => {
	const { parseMailtoUri } = await loadMailtoModule();
	const parsed = parseMailtoUri(
		"mailto:alice@example.com?Subject=Hello%20World&body=Line%201%0ALine%202&CC=carol%40example.com&bcc=dave%40example.com%2C%20eve%40example.com&to=frank%40example.com",
	);
	assert.deepEqual(parsed, {
		to: ["alice@example.com", "frank@example.com"],
		cc: ["carol@example.com"],
		bcc: ["dave@example.com", "eve@example.com"],
		subject: "Hello World",
		body: "Line 1\nLine 2",
	});
});

test("parseMailtoUri handles double-encoded protocol handler strings and preserves literal plus signs", async () => {
	const { parseMailtoUri } = await loadMailtoModule();
	const inner = "mailto:alice+work@example.com?subject=1+1%20test&body=a%2Bb";
	const parsed = parseMailtoUri(encodeURIComponent(inner));
	assert.deepEqual(parsed, {
		to: ["alice+work@example.com"],
		cc: [],
		bcc: [],
		subject: "1+1 test",
		body: "a+b",
	});
});

test("parseMailtoUri tolerates malformed percent-encoding", async () => {
	const { parseMailtoUri } = await loadMailtoModule();
	const parsed = parseMailtoUri("mailto:alice@example.com?subject=100%");
	assert.deepEqual(parsed, {
		to: ["alice@example.com"],
		cc: [],
		bcc: [],
		subject: "100%",
		body: "",
	});
});

test("registerMailtoProtocolHandler handles unsupported, success, and thrown error", async () => {
	const { registerMailtoProtocolHandler } = await loadMailtoModule();

	const originalWindow = globalThis.window;
	const originalNavigator = globalThis.navigator;
	const restore = () => {
		if (originalWindow === undefined) delete globalThis.window;
		else Object.defineProperty(globalThis, "window", { value: originalWindow, configurable: true, writable: true });
		if (originalNavigator === undefined) delete globalThis.navigator;
		else Object.defineProperty(globalThis, "navigator", { value: originalNavigator, configurable: true, writable: true });
	};

	try {
		delete globalThis.window;
		assert.deepEqual(registerMailtoProtocolHandler("KailyMail"), { status: "unsupported" });

		const calls = [];
		Object.defineProperty(globalThis, "window", {
			value: { location: { origin: "https://mail.example.com" } },
			configurable: true,
			writable: true,
		});
		Object.defineProperty(globalThis, "navigator", {
			value: {
				registerProtocolHandler: (...args) => calls.push(args),
			},
			configurable: true,
			writable: true,
		});

		assert.deepEqual(registerMailtoProtocolHandler("KailyMail"), { status: "registered" });
		assert.deepEqual(calls, [["mailto", "https://mail.example.com/compose?mailto=%s", "KailyMail"]]);

		Object.defineProperty(globalThis, "navigator", {
			value: {
				registerProtocolHandler: () => {
					throw new Error("denied");
				},
			},
			configurable: true,
			writable: true,
		});
		const failed = registerMailtoProtocolHandler("KailyMail");
		assert.equal(failed.status, "error");
	} finally {
		restore();
	}
});
