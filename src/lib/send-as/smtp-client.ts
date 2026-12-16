import { getEmailAddress } from "@/lib/email/address";
import type { OutboundProviderAttachment, OutboundProviderMessage } from "@/lib/email/outbound-provider-types";
import { assertImapHostResolvesPublic, assertSafeImapHost } from "@/lib/import/imap-host";
import { isNodeRuntime, isVercelRuntime } from "@/lib/runtime";
import type { SmtpSecurity } from "./utils";

export type SmtpLoginConfig = {
	hostname: string;
	port: number;
	security: SmtpSecurity;
	username: string;
	password: string;
	clientName: string;
};

type WorkersSocket = Socket & { startTls?: () => WorkersSocket };
type CloudflareSocketConnect = (
	address: { hostname: string; port: number },
	options: { secureTransport: "on" | "off" | "starttls"; allowHalfOpen: boolean },
) => WorkersSocket;

function encodeBase64Utf8(value: string): string {
	const bytes = new TextEncoder().encode(value);
	let binary = "";
	for (let offset = 0; offset < bytes.length; offset += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
	}
	return btoa(binary);
}

function bufferToBase64Lines(buffer: ArrayBuffer): string {
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let offset = 0; offset < bytes.length; offset += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
	}
	const encoded = btoa(binary);
	return encoded.match(/.{1,76}/g)?.join("\r\n") ?? "";
}

function encodeHeaderValue(value: string): string {
	// Strip CR/LF to prevent header injection, keeping valid printable/UTF-8 text.
	const clean = value.replace(/[\r\n]+/g, " ").trim();
	return /^[\x20-\x7e]*$/.test(clean) ? clean : `=?UTF-8?B?${encodeBase64Utf8(clean)}?=`;
}

function sanitizeParam(value: string): string {
	return value.replace(/["\r\n\\]/g, "_");
}

function buildBodyPart(text?: string, html?: string): string {
	if (text && html) {
		const altBoundary = `=_alt_${crypto.randomUUID()}`;
		return [
			`Content-Type: multipart/alternative; boundary="${altBoundary}"`,
			"",
			`--${altBoundary}`,
			"Content-Type: text/plain; charset=UTF-8",
			"Content-Transfer-Encoding: base64",
			"",
			bufferToBase64Lines(new TextEncoder().encode(text).buffer),
			`--${altBoundary}`,
			"Content-Type: text/html; charset=UTF-8",
			"Content-Transfer-Encoding: base64",
			"",
			bufferToBase64Lines(new TextEncoder().encode(html).buffer),
			`--${altBoundary}--`,
		].join("\r\n");
	}
	const isHtml = Boolean(html);
	const body = html ?? text ?? " ";
	return [
		`Content-Type: ${isHtml ? "text/html" : "text/plain"}; charset=UTF-8`,
		"Content-Transfer-Encoding: base64",
		"",
		bufferToBase64Lines(new TextEncoder().encode(body).buffer),
	].join("\r\n");
}

function buildAttachmentPart(attachment: OutboundProviderAttachment): string {
	const name = sanitizeParam(attachment.filename);
	const lines = [
		`Content-Type: ${encodeHeaderValue(attachment.type || "application/octet-stream")}; name="${name}"`,
		"Content-Transfer-Encoding: base64",
		attachment.disposition === "inline" && attachment.contentId
			? `Content-Disposition: inline; filename="${name}"`
			: `Content-Disposition: attachment; filename="${name}"`,
		...(attachment.disposition === "inline" && attachment.contentId ? [`Content-ID: <${attachment.contentId.replace(/[<>]/g, "")}>`] : []),
		"",
		bufferToBase64Lines(attachment.content),
	];
	return lines.join("\r\n");
}

/** Builds an RFC 5322 message for SMTP submission and returns it with the Message-ID. */
export function buildRfc822Message(message: OutboundProviderMessage): { messageId: string; raw: string } {
	const fromDomain = getEmailAddress(message.from).split("@")[1] || "kailymail.local";
	const callerMessageId = Object.entries(message.headers ?? {}).find(([k]) => k.toLowerCase() === "message-id")?.[1]?.trim();
	const messageId = callerMessageId || `<${crypto.randomUUID()}@${fromDomain}>`;
	const reserved = new Set(["from", "to", "cc", "bcc", "subject", "message-id", "date", "mime-version", "content-type"]);
	const headers: string[] = [
		`From: ${encodeHeaderValue(message.from)}`,
		`To: ${message.to.map(encodeHeaderValue).join(", ")}`,
		...(message.cc?.length ? [`Cc: ${message.cc.map(encodeHeaderValue).join(", ")}`] : []),
		`Subject: ${encodeHeaderValue(message.subject)}`,
		`Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
		`Message-ID: ${messageId}`,
		"MIME-Version: 1.0",
		...Object.entries(message.headers ?? {})
			.filter(([name, value]) => !reserved.has(name.toLowerCase()) && value.trim())
			.map(([name, value]) => `${name.replace(/[\r\n:]/g, "")}: ${encodeHeaderValue(value)}`),
	];

	const attachments = message.attachments ?? [];
	let contentSection: string;
	if (!attachments.length) {
		contentSection = buildBodyPart(message.text, message.html);
	} else {
		const mixedBoundary = `=_mix_${crypto.randomUUID()}`;
		contentSection = [
			`Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
			"",
			`--${mixedBoundary}`,
			buildBodyPart(message.text, message.html),
			...attachments.flatMap((attachment) => [`--${mixedBoundary}`, buildAttachmentPart(attachment)]),
			`--${mixedBoundary}--`,
		].join("\r\n");
	}
	return { messageId, raw: `${headers.join("\r\n")}\r\n${contentSection}\r\n` };
}

class SmtpSocketClient {
	private reader: ReadableStreamDefaultReader<Uint8Array>;
	private writer: WritableStreamDefaultWriter<Uint8Array>;
	private decoder = new TextDecoder();
	private encoder = new TextEncoder();
	private buffer = "";

	constructor(private socket: WorkersSocket) {
		this.reader = socket.readable.getReader();
		this.writer = socket.writable.getWriter();
	}

	async upgradeTls(): Promise<void> {
		if (typeof this.socket.startTls !== "function") {
			throw new Error("STARTTLS is not supported by the active socket runtime");
		}
		this.reader.releaseLock();
		this.writer.releaseLock();
		this.socket = this.socket.startTls();
		this.reader = this.socket.readable.getReader();
		this.writer = this.socket.writable.getWriter();
		this.buffer = "";
	}

	private async readLine(): Promise<string> {
		while (true) {
			const idx = this.buffer.indexOf("\n");
			if (idx !== -1) {
				const line = this.buffer.slice(0, idx).replace(/\r$/, "");
				this.buffer = this.buffer.slice(idx + 1);
				return line;
			}
			const { value, done } = await this.reader.read();
			if (done) throw new Error("SMTP server closed the connection unexpectedly");
			this.buffer += this.decoder.decode(value, { stream: true });
		}
	}

	async readResponse(expectedPrefixes: string[]): Promise<{ code: number; lines: string[] }> {
		const lines: string[] = [];
		let code = 0;
		while (true) {
			const line = await this.readLine();
			lines.push(line);
			const match = line.match(/^(\d{3})([ -])/);
			if (!match) continue;
			code = Number(match[1]);
			if (match[2] === " ") break;
		}
		const text = lines.map((l) => l.slice(4)).join(" ").trim();
		if (!expectedPrefixes.some((prefix) => String(code).startsWith(prefix))) {
			throw new Error(text || `SMTP error ${code}`);
		}
		return { code, lines };
	}

	async writeRaw(text: string): Promise<void> {
		await this.writer.write(this.encoder.encode(text));
	}

	async command(cmd: string, expectedPrefixes = ["2"]): Promise<{ code: number; lines: string[] }> {
		await this.writeRaw(`${cmd}\r\n`);
		return this.readResponse(expectedPrefixes);
	}

	async close(): Promise<void> {
		try {
			await this.socket.close();
		} catch {
			// Ignore close errors.
		}
	}
}

async function getCloudflareSocketConnect(): Promise<CloudflareSocketConnect> {
	const moduleName = "cloudflare:sockets";
	const sockets = (await import(
		/* webpackIgnore: true */
		/* @vite-ignore */
		moduleName
	)) as { connect: CloudflareSocketConnect };
	return sockets.connect;
}

async function authenticateWorkersSmtp(client: SmtpSocketClient, config: SmtpLoginConfig, capabilities: string[]): Promise<void> {
	const caps = capabilities.join(" ").toUpperCase();
	if (caps.includes("PLAIN")) {
		const token = encodeBase64Utf8(`\0${config.username}\0${config.password}`);
		await client.command(`AUTH PLAIN ${token}`, ["2"]);
		return;
	}
	await client.command("AUTH LOGIN", ["3"]);
	await client.command(encodeBase64Utf8(config.username), ["3"]);
	await client.command(encodeBase64Utf8(config.password), ["2"]);
}

async function connectAndAuthWorkers(config: SmtpLoginConfig): Promise<SmtpSocketClient> {
	const connect = await getCloudflareSocketConnect();
	const socket = connect(
		{ hostname: config.hostname, port: config.port },
		{ secureTransport: config.security === "tls" ? "on" : "starttls", allowHalfOpen: false },
	);
	const client = new SmtpSocketClient(socket);
	try {
		await client.readResponse(["2"]);
		let ehlo = await client.command(`EHLO ${config.clientName}`, ["2"]);
		if (config.security === "starttls") {
			await client.command("STARTTLS", ["2"]);
			await client.upgradeTls();
			ehlo = await client.command(`EHLO ${config.clientName}`, ["2"]);
		}
		await authenticateWorkersSmtp(client, config, ehlo.lines);
		return client;
	} catch (error) {
		await client.close();
		throw error;
	}
}

async function loadNodemailer() {
	const moduleName = "nodemailer";
	return (await import(
		/* webpackIgnore: true */
		/* @vite-ignore */
		moduleName
	)) as typeof import("nodemailer");
}

function shouldUseNodemailer(env: CloudflareEnv): boolean {
	return isNodeRuntime(env) || isVercelRuntime(env);
}

async function verifyHostAllowed(hostname: string): Promise<void> {
	assertSafeImapHost(hostname);
	await assertImapHostResolvesPublic(hostname);
}

/** Verifies user-supplied SMTP server credentials without accepting internal hosts. */
export async function checkSmtpLogin(env: CloudflareEnv, config: SmtpLoginConfig): Promise<{ ok: true } | { ok: false; error: string }> {
	await verifyHostAllowed(config.hostname);
	if (shouldUseNodemailer(env)) {
		try {
			const nodemailer = await loadNodemailer();
			const transport = nodemailer.createTransport({
				host: config.hostname,
				port: config.port,
				secure: config.security === "tls",
				requireTLS: config.security === "starttls",
				name: config.clientName,
				auth: { user: config.username, pass: config.password },
				connectionTimeout: 10_000,
				greetingTimeout: 10_000,
				socketTimeout: 15_000,
			});
			await transport.verify();
			return { ok: true };
		} catch (error) {
			return { ok: false, error: error instanceof Error ? error.message : "Authentication failed" };
		}
	}
	try {
		const client = await connectAndAuthWorkers(config);
		await client.command("QUIT", ["2"]).catch(() => undefined);
		await client.close();
		return { ok: true };
	} catch (error) {
		return { ok: false, error: error instanceof Error ? error.message : "Authentication failed" };
	}
}

/** Sends one message through an authenticated user SMTP server. */
export async function sendWithSmtpLogin(
	env: CloudflareEnv,
	config: SmtpLoginConfig,
	message: OutboundProviderMessage,
): Promise<{ messageId: string }> {
	await verifyHostAllowed(config.hostname);
	if (shouldUseNodemailer(env)) {
		const nodemailer = await loadNodemailer();
		const transport = nodemailer.createTransport({
			host: config.hostname,
			port: config.port,
			secure: config.security === "tls",
			requireTLS: config.security === "starttls",
			name: config.clientName,
			auth: { user: config.username, pass: config.password },
			connectionTimeout: 15_000,
			greetingTimeout: 15_000,
			socketTimeout: 30_000,
		});
		const info = await transport.sendMail({
			from: message.from,
			to: message.to,
			cc: message.cc,
			bcc: message.bcc,
			subject: message.subject,
			html: message.html,
			text: message.text,
			headers: message.headers,
			attachments: message.attachments?.map((attachment) => ({
				filename: attachment.filename,
				contentType: attachment.type,
				content: Buffer.from(attachment.content),
				contentDisposition: attachment.disposition,
				cid: attachment.disposition === "inline" && attachment.contentId ? attachment.contentId : undefined,
			})),
		});
		const fallbackDomain = getEmailAddress(message.from).split("@")[1] || "kailymail.local";
		return { messageId: info.messageId || `<${crypto.randomUUID()}@${fallbackDomain}>` };
	}

	const client = await connectAndAuthWorkers(config);
	try {
		const envelopeFrom = getEmailAddress(message.from);
		const recipients = [...message.to, ...(message.cc ?? []), ...(message.bcc ?? [])].map(getEmailAddress);
		await client.command(`MAIL FROM:<${envelopeFrom}>`, ["2"]);
		for (const recipient of recipients) {
			await client.command(`RCPT TO:<${recipient}>`, ["2"]);
		}
		await client.command("DATA", ["3"]);
		const { messageId, raw } = buildRfc822Message(message);
		// RFC 5321 transparency: double leading dots on any line inside DATA.
		const stuffed = raw.replace(/\r?\n/g, "\r\n").replace(/(^|\r\n)\./g, "$1..");
		const terminator = stuffed.endsWith("\r\n") ? ".\r\n" : "\r\n.\r\n";
		await client.writeRaw(`${stuffed}${terminator}`);
		await client.readResponse(["2"]);
		await client.command("QUIT", ["2"]).catch(() => undefined);
		return { messageId };
	} finally {
		await client.close();
	}
}
