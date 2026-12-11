import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSettings, domains } from "@/db/schema";
import { requireAwsConfig } from "@/lib/aws/config";
import { sendSesEmail } from "@/lib/aws/ses";
import { getEmailAddress, parseEmailAddressParts } from "@/lib/email/address";
import { brevoClient, brevoFetch, type BrevoClient } from "@/lib/email/brevo-api";
import type { BrevoEmailAddress } from "@/lib/email/brevo-api-types";
import { fetchSentMessageId, resendClient, resendOmittedHeaders, resendSetsMessageId, type ResendClient } from "@/lib/email/resend-api";
import type { BrevoKeyStatus, OutboundProviderConfig, OutboundProviderMessage, ProviderKeyStatus, ResendKeyStatus } from "@/lib/email/outbound-provider-types";

async function getProviderApiKeyStatus(
	env: CloudflareEnv,
	provider: "resend" | "brevo",
): Promise<ProviderKeyStatus & { apiKey: string | null }> {
	const [settings] = await getDb(env)
		.select({ resendApiKey: appSettings.resendApiKey, brevoApiKey: appSettings.brevoApiKey })
		.from(appSettings)
		.where(eq(appSettings.id, "default"))
		.limit(1);
	const saved = (provider === "brevo" ? settings?.brevoApiKey : settings?.resendApiKey)?.trim();
	const envRecord = env as { RESEND_API_KEY?: string; BREVO_API_KEY?: string };
	const fromEnv = (provider === "brevo" ? envRecord.BREVO_API_KEY : envRecord.RESEND_API_KEY)?.trim();
	return {
		configured: !!(fromEnv || saved),
		source: fromEnv ? "environment" : saved ? "settings" : null,
		apiKey: fromEnv || saved || null,
	};
}

/**
 * Each domain picks its own sender: Cloudflare Email Sending, Resend, Amazon SES,
 * Brevo, or none (receive-only). The Resend or Brevo key is shared across domains;
 * an environment secret takes precedence over the saved admin setting.
 */
export async function getResendKeyStatus(env: CloudflareEnv): Promise<ResendKeyStatus & { apiKey: string | null }> {
	return getProviderApiKeyStatus(env, "resend");
}

export async function getResendClient(env: CloudflareEnv): Promise<ResendClient> {
	const { apiKey } = await getResendKeyStatus(env);
	if (!apiKey) throw new Error("Resend is selected but no API key is configured");
	return resendClient(env, apiKey);
}

export async function getBrevoKeyStatus(env: CloudflareEnv): Promise<BrevoKeyStatus & { apiKey: string | null }> {
	return getProviderApiKeyStatus(env, "brevo");
}

export async function getBrevoClient(env: CloudflareEnv): Promise<BrevoClient> {
	const { apiKey } = await getBrevoKeyStatus(env);
	if (!apiKey) throw new Error("Brevo is selected but no API key is configured");
	return brevoClient(env, apiKey);
}

/** The provider for the domain a message is sent from. */
export async function getOutboundProviderConfig(env: CloudflareEnv, fromAddress: string): Promise<OutboundProviderConfig> {
	const hostname = getEmailAddress(fromAddress).split("@")[1]?.toLowerCase();
	const [domain] = hostname
		? await getDb(env).select({ provider: domains.sendingProvider }).from(domains).where(eq(domains.hostname, hostname)).limit(1)
		: [];
	if (!domain || domain.provider === "none") {
		throw new Error(`Sending is not set up for ${hostname ?? "this domain"}. Choose a sending provider on the Domains page.`);
	}
	if (domain.provider === "resend") return { provider: "resend", apiKey: (await getResendClient(env)).apiKey };
	if (domain.provider === "ses") return { provider: "ses", config: await requireAwsConfig(env) };
	if (domain.provider === "brevo") return { provider: "brevo", apiKey: (await getBrevoClient(env)).apiKey };
	return { provider: "cloudflare" };
}

function toBase64(buffer: ArrayBuffer): string {
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let offset = 0; offset < bytes.length; offset += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
	}
	return btoa(binary);
}

/** Resend does not return the RFC 5322 Message-ID, so we mint one for replies to thread against. */
function mintMessageId(from: string): string {
	const domain = getEmailAddress(from).split("@")[1] || "kailymail.local";
	return `<${crypto.randomUUID()}@${domain}>`;
}

function resendPayload(message: OutboundProviderMessage, messageIdHeader: string | null, omitted: Set<string>) {
	// Drop any caller-supplied Message-ID so only the one decided here is sent,
	// and any header the configured service refuses.
	const headers = Object.fromEntries(Object.entries(message.headers ?? {})
		.filter(([name]) => name !== "Message-ID" && !omitted.has(name.toLowerCase())));
	return {
		from: message.from,
		to: message.to,
		...(message.cc?.length ? { cc: message.cc } : {}),
		...(message.bcc?.length ? { bcc: message.bcc } : {}),
		subject: message.subject,
		html: message.html,
		text: message.text,
		headers: messageIdHeader ? { ...headers, "Message-ID": messageIdHeader } : headers,
		attachments: message.attachments?.map((attachment) => ({
			filename: attachment.filename,
			content: toBase64(attachment.content),
			content_type: attachment.type,
			...(attachment.disposition === "inline" && attachment.contentId ? { content_id: attachment.contentId } : {}),
		})),
	};
}

async function sendWithResend(
	env: CloudflareEnv,
	client: ResendClient,
	message: OutboundProviderMessage,
	idempotencyKey?: string,
): Promise<{ messageId: string }> {
	const mintedId = message.headers?.["Message-ID"] ?? mintMessageId(message.from);
	const setsMessageId = resendSetsMessageId(env);
	const response = await fetch(`${client.baseUrl}/emails`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${client.apiKey}`,
			"Content-Type": "application/json",
			...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
		},
		body: JSON.stringify(resendPayload(message, setsMessageId ? mintedId : null, resendOmittedHeaders(env))),
	});
	const body = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
	if (!response.ok) throw new Error(`Resend: ${body?.message ?? `request failed (${response.status})`}`);
	if (setsMessageId || !body?.id) return { messageId: mintedId };
	// Without our own header, thread replies against the ID the provider assigned.
	// It can be missing while the send is still queued; the minted ID is the fallback.
	return { messageId: (await fetchSentMessageId(client, body.id)) ?? mintedId };
}

const BREVO_DISALLOWED_HEADERS = new Set([
	"from",
	"to",
	"cc",
	"bcc",
	"subject",
	"reply-to",
	"message-id",
	"content-type",
	"mime-version",
]);

function toBrevoRecipient(value: string): BrevoEmailAddress {
	const { address, name } = parseEmailAddressParts(value);
	return name ? { email: address, name } : { email: address };
}

function brevoPayload(message: OutboundProviderMessage) {
	let replyToHeader: string | undefined;
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(message.headers ?? {})) {
		const lower = name.toLowerCase();
		if (lower === "reply-to" && value.trim()) {
			replyToHeader = value;
			continue;
		}
		if (!BREVO_DISALLOWED_HEADERS.has(lower) && value.trim()) {
			headers[name] = value;
		}
	}
	return {
		sender: toBrevoRecipient(message.from),
		to: message.to.map(toBrevoRecipient),
		...(message.cc?.length ? { cc: message.cc.map(toBrevoRecipient) } : {}),
		...(message.bcc?.length ? { bcc: message.bcc.map(toBrevoRecipient) } : {}),
		...(replyToHeader ? { replyTo: toBrevoRecipient(replyToHeader) } : {}),
		subject: message.subject,
		...(message.html ? { htmlContent: message.html } : {}),
		...(message.text ? { textContent: message.text } : (!message.html ? { textContent: " " } : {})),
		...(Object.keys(headers).length ? { headers } : {}),
		...(message.attachments?.length
			? {
				attachment: message.attachments.map((attachment) => ({
					name: attachment.filename,
					content: toBase64(attachment.content),
					...(attachment.disposition === "inline" && attachment.contentId ? { contentId: attachment.contentId } : {}),
				})),
			}
			: {}),
	};
}

async function sendWithBrevo(client: BrevoClient, message: OutboundProviderMessage): Promise<{ messageId: string }> {
	const response = await brevoFetch(client, "/smtp/email", {
		method: "POST",
		body: JSON.stringify(brevoPayload(message)),
	});
	const body = (await response.json().catch(() => null)) as { messageId?: string; message?: string } | null;
	if (!response.ok) throw new Error(`Brevo: ${body?.message ?? `request failed (${response.status})`}`);
	return { messageId: body?.messageId?.trim() || mintMessageId(message.from) };
}

export async function sendThroughProvider(
	env: CloudflareEnv,
	config: OutboundProviderConfig,
	message: OutboundProviderMessage,
	idempotencyKey?: string,
): Promise<{ messageId: string }> {
	if (config.provider === "resend") return sendWithResend(env, resendClient(env, config.apiKey), message, idempotencyKey);
	if (config.provider === "ses") return sendSesEmail(config.config, message);
	if (config.provider === "brevo") return sendWithBrevo(brevoClient(env, config.apiKey), message);
	const response = await env.EMAIL.send({
		from: message.from,
		to: message.to,
		...(message.cc?.length ? { cc: message.cc } : {}),
		...(message.bcc?.length ? { bcc: message.bcc } : {}),
		subject: message.subject,
		headers: message.headers && Object.keys(message.headers).length ? message.headers : undefined,
		html: message.html,
		text: message.text,
		attachments: message.attachments?.map((attachment) =>
			attachment.disposition === "inline" && attachment.contentId
				? { filename: attachment.filename, type: attachment.type, content: attachment.content, disposition: "inline" as const, contentId: attachment.contentId }
				: { filename: attachment.filename, type: attachment.type, content: attachment.content, disposition: "attachment" as const },
		),
	});
	return { messageId: response.messageId };
}
