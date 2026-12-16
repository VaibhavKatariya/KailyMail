import { and, count, eq, isNotNull, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { appSettings, domains, sendAsAddresses, users } from "@/db/schema";
import { getAwsConfig } from "@/lib/aws/config";
import { getSesSendingView, setupSesSending } from "@/lib/aws/ses-sending";
import { findZoneByHostname } from "@/lib/cloudflare-api";
import { isMissingColumnError, isMissingTableError } from "@/lib/database-errors";
import { getBrevoDomainView, setupBrevoDomain, verifyBrevoDomainView } from "@/lib/domains/brevo-domain";
import { getStoredPrimaryDomainId } from "@/lib/domains/primary";
import { getResendDomainView, setupResendDomain, verifyResendDomainView } from "@/lib/domains/resend-domain";
import { addDomainForUser } from "@/lib/domains/service";
import { getBrevoClient, getBrevoKeyStatus, getResendClient, getResendKeyStatus } from "@/lib/email/outbound-provider";
import type { OutboundProviderConfig, OutboundProviderMessage } from "@/lib/email/outbound-provider-types";
import { sendSystemEmail } from "@/lib/email/system-mail";
import { newId } from "@/lib/ids";
import { hasCloudflareCredentials } from "@/lib/runtime";
import { sealSendAsSecret, sendAsEncryptionReady, unsealSendAsSecret } from "./secrets";
import { checkSmtpLogin, sendWithSmtpLogin } from "./smtp-client";
import {
	defaultSmtpPort,
	hashSendAsCode,
	isUnsafeSmtpHost,
	makeSendAsCode,
	normalizeSendAsAddress,
	sameDigest,
	SEND_AS_CODE_TTL_MS,
	SEND_AS_MAX_ADDRESSES,
	SEND_AS_MAX_CODE_ATTEMPTS,
	SEND_AS_MAX_DNS_DOMAINS,
	sendAsDomain,
	type SendAsMethod,
	type SmtpSecurity,
} from "./utils";

type Row = typeof sendAsAddresses.$inferSelect;
type SendingProviderKind = "cloudflare" | "resend" | "ses" | "brevo";
type DnsCapableProvider = "resend" | "ses" | "brevo";

function isDnsCapable(provider: SendingProviderKind | null): provider is DnsCapableProvider {
	return provider === "resend" || provider === "ses" || provider === "brevo";
}

/** A user-facing error whose message is safe to display verbatim. */
export class SendAsError extends Error {
	constructor(message: string, readonly status = 400) {
		super(message);
	}
}

export type SendAsView = {
	id: string;
	address: string;
	name: string | null;
	replyTo: string | null;
	method: SendAsMethod | null;
	status: "pending" | "verified";
	smtpHost: string | null;
	domain: string | null;
	createdAt: string;
};

export type SendAsOptions = {
	enabled: boolean;
	provider: SendingProviderKind | null;
	/** Whether the installation's sending provider can send for outside addresses. */
	providerConfigured: boolean;
	methods: { code: boolean; dns: boolean; smtp: boolean };
	encryptionReady: boolean;
};

function toView(row: Row, domain: string | null): SendAsView {
	return {
		id: row.id,
		address: row.address,
		name: row.name,
		replyTo: row.replyTo,
		method: row.method === "none" ? null : row.method,
		status: row.status,
		smtpHost: row.method === "smtp" ? row.smtpHost : null,
		domain,
		createdAt: row.createdAt.toISOString(),
	};
}

export async function getSendAsSettings(env: CloudflareEnv): Promise<{ enabled: boolean }> {
	try {
		const [row] = await getDb(env).select({ enabled: appSettings.sendAsEnabled }).from(appSettings).where(eq(appSettings.id, "default")).limit(1);
		return { enabled: row?.enabled ?? false };
	} catch (error) {
		if (!isMissingColumnError(error)) throw error;
		return { enabled: false };
	}
}

/**
 * The provider this installation sends through: the primary domain's, else the oldest hosted sending domain.
 */
export async function getCurrentSendingProvider(env: CloudflareEnv): Promise<SendingProviderKind | null> {
	const db = getDb(env);
	const rows = await db
		.select({ id: domains.id, provider: domains.sendingProvider, createdAt: domains.createdAt })
		.from(domains)
		.where(and(eq(domains.sendAs, false), ne(domains.sendingProvider, "none")));
	if (!rows.length) return null;
	const primaryId = await getStoredPrimaryDomainId(env);
	const chosen = rows.find((row) => row.id === primaryId) ?? rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
	return chosen.provider === "none" ? null : chosen.provider;
}

export async function getSendAsOptions(env: CloudflareEnv): Promise<SendAsOptions> {
	const settings = await getSendAsSettings(env);
	const provider = settings.enabled ? await getCurrentSendingProvider(env) : null;
	const canDns = isDnsCapable(provider);
	return {
		enabled: settings.enabled,
		provider,
		providerConfigured: provider !== null,
		methods: {
			code: true,
			dns: canDns,
			smtp: true,
		},
		encryptionReady: sendAsEncryptionReady(env),
	};
}

async function domainHostnames(env: CloudflareEnv, ids: (string | null)[]): Promise<Map<string, string>> {
	const wanted = new Set(ids.filter((id): id is string => !!id));
	if (!wanted.size) return new Map();
	const rows = await getDb(env).select({ id: domains.id, hostname: domains.hostname }).from(domains);
	return new Map(rows.filter((row) => wanted.has(row.id)).map((row) => [row.id, row.hostname]));
}

export async function listSendAs(env: CloudflareEnv, userId: string): Promise<SendAsView[]> {
	let rows: Row[];
	try {
		rows = await getDb(env).select().from(sendAsAddresses).where(eq(sendAsAddresses.userId, userId));
	} catch (error) {
		if (isMissingTableError(error)) return [];
		throw error;
	}
	const hostnames = await domainHostnames(env, rows.map((row) => row.domainId));
	return rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((row) => toView(row, row.domainId ? hostnames.get(row.domainId) ?? null : null));
}

/** Verified outside addresses the user may pick as From in the composer. */
export async function listVerifiedSendAsAddresses(env: CloudflareEnv, userId: string): Promise<string[]> {
	if (!(await getSendAsSettings(env)).enabled) return [];
	try {
		const rows = await getDb(env)
			.select({ address: sendAsAddresses.address })
			.from(sendAsAddresses)
			.where(and(eq(sendAsAddresses.userId, userId), eq(sendAsAddresses.status, "verified")));
		return rows.map((row) => row.address);
	} catch (error) {
		if (isMissingTableError(error)) return [];
		throw error;
	}
}

/** The user's verified row for an outside address, when Send as is enabled. */
export async function findVerifiedSendAs(env: CloudflareEnv, userId: string, address: string): Promise<Row | null> {
	if (!(await getSendAsSettings(env)).enabled) return null;
	try {
		const [row] = await getDb(env)
			.select()
			.from(sendAsAddresses)
			.where(and(eq(sendAsAddresses.userId, userId), eq(sendAsAddresses.address, address.trim().toLowerCase()), eq(sendAsAddresses.status, "verified")))
			.limit(1);
		return row ?? null;
	} catch (error) {
		if (isMissingTableError(error)) return null;
		throw error;
	}
}

async function mailCode(env: CloudflareEnv, row: Row): Promise<void> {
	const code = makeSendAsCode();
	const expiresAt = new Date(Date.now() + SEND_AS_CODE_TTL_MS);
	await getDb(env)
		.update(sendAsAddresses)
		.set({ codeHash: await hashSendAsCode(code, row.id), codeExpiresAt: expiresAt, codeAttempts: 0 })
		.where(eq(sendAsAddresses.id, row.id));
	const minutes = SEND_AS_CODE_TTL_MS / 60_000;
	let sent: boolean;
	try {
		sent = await sendSystemEmail(env, {
			to: row.address,
			subject: `Your confirmation code is ${code}`,
			text: `Use this code to confirm that you may send mail as ${row.address}:\n\n${code}\n\nIt works for ${minutes} minutes. If you did not ask for it, ignore this message.`,
		});
	} catch (error) {
		console.error("Send-as code email failed", error);
		throw new SendAsError(`The code could not be sent: ${error instanceof Error && error.message ? error.message : "the mail provider refused it"}`, 502);
	}
	if (!sent) throw new SendAsError("No domain can send mail yet, so the code could not be sent. Ask your admin to set up sending.", 503);
}

async function primaryAdminId(env: CloudflareEnv): Promise<string> {
	const [admin] = await getDb(env).select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.isPrimaryAdmin, true))).limit(1);
	if (!admin) throw new SendAsError("No administrator is set up yet", 503);
	return admin.id;
}

export type AddSendAsInput = { address: string; name?: string | null; replyTo?: string | null };

/** Adds an outside address in pending state; verification method is chosen next. */
export async function addSendAs(env: CloudflareEnv, userId: string, input: AddSendAsInput): Promise<SendAsView> {
	const options = await getSendAsOptions(env);
	if (!options.enabled) throw new SendAsError("Send as is turned off", 403);
	const address = normalizeSendAsAddress(input.address);
	if (!address) throw new SendAsError("Enter a valid email address");
	const replyTo = input.replyTo?.trim() ? normalizeSendAsAddress(input.replyTo) : null;
	if (input.replyTo?.trim() && !replyTo) throw new SendAsError("Enter a valid reply-to address");

	const db = getDb(env);
	const [own] = await db.select({ sendAs: domains.sendAs }).from(domains).where(eq(domains.hostname, sendAsDomain(address))).limit(1);
	if (own && !own.sendAs) throw new SendAsError("This domain is managed here. Ask your admin for an alias instead.");
	const [{ total }] = await db.select({ total: count() }).from(sendAsAddresses).where(eq(sendAsAddresses.userId, userId));
	if (Number(total) >= SEND_AS_MAX_ADDRESSES) throw new SendAsError(`You can add at most ${SEND_AS_MAX_ADDRESSES} addresses`);
	const [existing] = await db.select({ id: sendAsAddresses.id }).from(sendAsAddresses).where(and(eq(sendAsAddresses.userId, userId), eq(sendAsAddresses.address, address))).limit(1);
	if (existing) throw new SendAsError("This address is already added");

	const row: Row = {
		id: newId("sas"),
		userId,
		address,
		name: input.name?.trim().slice(0, 100) || null,
		replyTo,
		method: "none",
		status: "pending",
		codeHash: null,
		codeExpiresAt: null,
		codeAttempts: 0,
		smtpHost: null,
		smtpPort: null,
		smtpSecurity: null,
		smtpUsername: null,
		smtpPassword: null,
		domainId: null,
		verifiedAt: null,
		createdAt: new Date(),
	};
	await db.insert(sendAsAddresses).values(row);
	return toView(row, null);
}

async function ownRow(env: CloudflareEnv, userId: string, id: string): Promise<Row> {
	const [row] = await getDb(env).select().from(sendAsAddresses).where(and(eq(sendAsAddresses.id, id), eq(sendAsAddresses.userId, userId))).limit(1);
	if (!row) throw new SendAsError("Address not found", 404);
	return row;
}

export type VerifySendAsInput = {
	method: SendAsMethod;
	smtp?: { host: string; port?: number | null; security: SmtpSecurity; username: string; password: string };
};

/** Starts (or restarts) verifying a pending address with the chosen method. */
export async function startSendAsVerification(env: CloudflareEnv, userId: string, id: string, input: VerifySendAsInput): Promise<SendAsView> {
	const options = await getSendAsOptions(env);
	if (!options.enabled) throw new SendAsError("Send as is turned off", 403);
	const db = getDb(env);
	const row = await ownRow(env, userId, id);
	if (row.status === "verified") throw new SendAsError("This address is already verified");
	if (!options.methods[input.method]) throw new SendAsError("That way of verifying an address is not available with your sending provider.");
	const cleared = { codeHash: null, codeExpiresAt: null, codeAttempts: 0, smtpHost: null, smtpPort: null, smtpSecurity: null, smtpUsername: null, smtpPassword: null, domainId: null };

	if (input.method === "smtp") {
		if (!options.encryptionReady) throw new SendAsError("Saving SMTP logins needs KAILYMAIL_ENCRYPTION_KEY on the server. Ask your admin.");
		const smtp = input.smtp;
		if (!smtp?.host.trim() || !smtp.username.trim() || !smtp.password) throw new SendAsError("Enter the SMTP server, username and password");
		const host = smtp.host.trim().toLowerCase();
		if (isUnsafeSmtpHost(host)) throw new SendAsError("Use the public host name of the SMTP server");
		const port = smtp.port ?? defaultSmtpPort(smtp.security);
		if (!Number.isInteger(port) || port < 1 || port > 65535 || port === 25) throw new SendAsError("Enter a valid SMTP port (465 or 587)");
		const check = await checkSmtpLogin(env, {
			hostname: host,
			port,
			security: smtp.security,
			username: smtp.username.trim(),
			password: smtp.password,
			clientName: sendAsDomain(row.address),
		});
		if (!check.ok) throw new SendAsError(`The SMTP server did not accept the login: ${check.error}`);
		const set = {
			...cleared,
			method: "smtp" as const,
			status: "verified" as const,
			smtpHost: host,
			smtpPort: port,
			smtpSecurity: smtp.security,
			smtpUsername: smtp.username.trim(),
			smtpPassword: await sealSendAsSecret(env, smtp.password, `${row.id}:${row.address}:${host}:${port}`),
			verifiedAt: new Date(),
		};
		await db.update(sendAsAddresses).set(set).where(eq(sendAsAddresses.id, id));
		return toView({ ...row, ...set }, null);
	}

	if (input.method === "dns") {
		if (!options.methods.dns) throw new SendAsError("Your sending provider cannot verify addresses with DNS records.");
		const set = { ...cleared, method: "dns" as const };
		await db.update(sendAsAddresses).set(set).where(eq(sendAsAddresses.id, id));
		return toView({ ...row, ...set }, sendAsDomain(row.address));
	}

	const set = { ...cleared, method: "code" as const };
	await db.update(sendAsAddresses).set(set).where(eq(sendAsAddresses.id, id));
	try {
		await mailCode(env, { ...row, ...set });
	} catch (error) {
		await db.update(sendAsAddresses).set({ method: "none", codeHash: null, codeExpiresAt: null, codeAttempts: 0 }).where(eq(sendAsAddresses.id, id));
		throw error;
	}
	return toView({ ...row, ...set }, null);
}

export async function confirmSendAsCode(env: CloudflareEnv, userId: string, id: string, code: string): Promise<SendAsView> {
	const db = getDb(env);
	const row = await ownRow(env, userId, id);
	if (row.status === "verified") return toView(row, null);
	if (row.method !== "code" || !row.codeHash || !row.codeExpiresAt) throw new SendAsError("This address does not wait for a code");
	if (row.codeExpiresAt.getTime() < Date.now()) throw new SendAsError("The code has expired. Send a new one.");
	// Claim an attempt before comparing so parallel requests cannot exceed the retry cap.
	const claimed = await db
		.update(sendAsAddresses)
		.set({ codeAttempts: row.codeAttempts + 1 })
		.where(and(eq(sendAsAddresses.id, id), eq(sendAsAddresses.codeAttempts, row.codeAttempts)))
		.returning({ id: sendAsAddresses.id });
	if (!claimed.length) throw new SendAsError("Try again", 409);
	if (row.codeAttempts >= SEND_AS_MAX_CODE_ATTEMPTS) throw new SendAsError("Too many wrong codes. Send a new one.", 429);
	if (!sameDigest(await hashSendAsCode(code, row.id), row.codeHash)) throw new SendAsError("That code is not right");
	const verifiedAt = new Date();
	await db.update(sendAsAddresses).set({ status: "verified", codeHash: null, codeExpiresAt: null, verifiedAt }).where(eq(sendAsAddresses.id, id));
	return toView({ ...row, status: "verified", verifiedAt }, null);
}

export async function resendSendAsCode(env: CloudflareEnv, userId: string, id: string): Promise<void> {
	const row = await ownRow(env, userId, id);
	if (row.method !== "code" || row.status !== "pending") throw new SendAsError("This address does not wait for a code");
	if (row.codeExpiresAt && row.codeExpiresAt.getTime() - SEND_AS_CODE_TTL_MS + 60_000 > Date.now()) {
		throw new SendAsError("Wait a minute before asking for another code", 429);
	}
	await mailCode(env, row);
}

export type SendAsDns = {
	status: string;
	verified: boolean;
	registered: boolean;
	dnsManaged: boolean;
	missingDns: number | null;
	records: { type: string; name: string; value: string; priority: number | null; status?: string }[];
	provider: string;
};

async function ensureSendAsDomain(env: CloudflareEnv, userId: string, row: Row, provider: DnsCapableProvider): Promise<typeof domains.$inferSelect> {
	const db = getDb(env);
	const hostname = sendAsDomain(row.address);
	const [own] = await db.select().from(domains).where(eq(domains.hostname, hostname)).limit(1);
	if (own && !own.sendAs) throw new SendAsError("This domain is managed here. Ask your admin for an alias instead.");
	let domain = own;
	if (!domain) {
		const [{ total }] = await db.select({ total: count() }).from(sendAsAddresses).where(and(eq(sendAsAddresses.userId, userId), eq(sendAsAddresses.method, "dns"), isNotNull(sendAsAddresses.domainId)));
		if (Number(total) >= SEND_AS_MAX_DNS_DOMAINS) throw new SendAsError(`You can set up at most ${SEND_AS_MAX_DNS_DOMAINS} domains`);
		const adminId = await primaryAdminId(env);
		try {
			domain = (await addDomainForUser(env, adminId, hostname, { enableRouting: false, enableSending: false, receivingProvider: "none", sendingProvider: provider })).domain;
		} catch {
			domain = (await addDomainForUser(env, adminId, hostname, { skipDns: true })).domain;
		}
		await db.update(domains).set({ sendAs: true, sendingProvider: provider, receivingProvider: "none" }).where(eq(domains.id, domain.id));
		domain = { ...domain, sendAs: true, sendingProvider: provider, receivingProvider: "none" };
	}
	if (row.domainId !== domain.id) await db.update(sendAsAddresses).set({ domainId: domain.id }).where(eq(sendAsAddresses.id, row.id));
	return domain;
}

async function zoneOnCloudflare(env: CloudflareEnv, hostname: string): Promise<boolean> {
	if (!hasCloudflareCredentials(env)) return false;
	try {
		return !!(await findZoneByHostname(env, hostname));
	} catch {
		return false;
	}
}

async function runProviderDnsAction(
	env: CloudflareEnv,
	domain: typeof domains.$inferSelect,
	provider: DnsCapableProvider,
	action: "view" | "setup" | "verify",
): Promise<SendAsDns> {
	if (provider === "resend") {
		if (!(await getResendKeyStatus(env)).configured) throw new SendAsError("Resend is not set up on this server. Ask your admin.", 503);
		const view = action === "setup" ? await setupResendDomain(env, domain) : action === "verify" ? await verifyResendDomainView(env, domain) : await getResendDomainView(env, domain);
		return {
			status: view.status,
			verified: view.status === "verified",
			registered: view.registered,
			dnsManaged: view.dnsManaged,
			missingDns: view.missingDns,
			records: view.records,
			provider,
		};
	}
	if (provider === "brevo") {
		if (!(await getBrevoKeyStatus(env)).configured) throw new SendAsError("Brevo is not set up on this server. Ask your admin.", 503);
		const view = action === "setup" ? await setupBrevoDomain(env, domain) : action === "verify" ? await verifyBrevoDomainView(env, domain) : await getBrevoDomainView(env, domain);
		return {
			status: view.status,
			verified: view.status === "verified",
			registered: view.registered,
			dnsManaged: view.dnsManaged,
			missingDns: view.missingDns,
			records: view.records,
			provider,
		};
	}
	if (!(await getAwsConfig(env))) throw new SendAsError("Amazon SES is not set up on this server. Ask your admin.", 503);
	const view = action === "setup" ? await setupSesSending(env, domain) : await getSesSendingView(env, domain);
	return {
		status: view.verified ? "verified" : view.registered ? "pending" : "not_registered",
		verified: view.verified,
		registered: view.registered,
		dnsManaged: view.dnsManaged,
		missingDns: view.missingDns,
		records: view.records.map((record) => ({ ...record, priority: null })),
		provider,
	};
}

/**
 * Inspects, creates, or re-verifies the DNS records for a DNS-verified Send-as address.
 */
export async function sendAsDns(env: CloudflareEnv, userId: string, id: string, action: "view" | "setup" | "verify"): Promise<{ dns: SendAsDns; address: SendAsView }> {
	const db = getDb(env);
	const row = await ownRow(env, userId, id);
	if (row.method !== "dns") throw new SendAsError("This address is not verified with DNS records");
	const provider = await getCurrentSendingProvider(env);
	const [existing] = row.domainId ? await db.select().from(domains).where(eq(domains.id, row.domainId)).limit(1) : [];
	const candidate = existing && existing.sendingProvider !== "none" ? existing.sendingProvider : provider;
	if (!candidate || !isDnsCapable(candidate)) throw new SendAsError("Your sending provider has no DNS records to add for this domain.");
	const hostname = sendAsDomain(row.address);

	if (!existing && action !== "setup") {
		if (action === "verify") throw new SendAsError("Set up the domain first.");
		const dns: SendAsDns = { status: "not_registered", verified: false, registered: false, dnsManaged: await zoneOnCloudflare(env, hostname), missingDns: null, records: [], provider: candidate };
		return { dns, address: toView(row, hostname) };
	}
	const domain = existing ?? (await ensureSendAsDomain(env, userId, row, candidate));
	const dns = await runProviderDnsAction(env, domain, candidate, action);

	let current = row.domainId === domain.id ? row : { ...row, domainId: domain.id };
	if (dns.verified && row.status !== "verified") {
		const verifiedAt = new Date();
		await db.update(domains).set({ sendingEnabled: true }).where(eq(domains.id, domain.id));
		await db.update(sendAsAddresses).set({ status: "verified", verifiedAt }).where(eq(sendAsAddresses.id, id));
		current = { ...current, status: "verified", verifiedAt };
	}
	return { dns, address: toView(current, domain.hostname) };
}

export async function updateSendAs(env: CloudflareEnv, userId: string, id: string, patch: { name?: string | null; replyTo?: string | null }): Promise<SendAsView> {
	const row = await ownRow(env, userId, id);
	const set: Partial<Row> = {};
	if (patch.name !== undefined) set.name = patch.name?.trim().slice(0, 100) || null;
	if (patch.replyTo !== undefined) {
		const replyTo = patch.replyTo?.trim() ? normalizeSendAsAddress(patch.replyTo) : null;
		if (patch.replyTo?.trim() && !replyTo) throw new SendAsError("Enter a valid reply-to address");
		set.replyTo = replyTo;
	}
	if (Object.keys(set).length) await getDb(env).update(sendAsAddresses).set(set).where(eq(sendAsAddresses.id, id));
	return toView({ ...row, ...set }, null);
}

/** Keeps any created domain row because removing DNS records belongs to an admin. */
export async function removeSendAs(env: CloudflareEnv, userId: string, id: string): Promise<void> {
	await ownRow(env, userId, id);
	await getDb(env).delete(sendAsAddresses).where(and(eq(sendAsAddresses.id, id), eq(sendAsAddresses.userId, userId)));
}

export type SendAsRoute =
	| { kind: "smtp"; send: (message: OutboundProviderMessage) => Promise<{ messageId: string }> }
	| { kind: "provider"; config: OutboundProviderConfig };

async function configForProvider(env: CloudflareEnv, provider: SendingProviderKind): Promise<OutboundProviderConfig> {
	if (provider === "resend") return { provider: "resend", apiKey: (await getResendClient(env)).apiKey };
	if (provider === "ses") return { provider: "ses", config: await getAwsConfig(env).then((cfg) => cfg ?? Promise.reject(new Error("AWS credentials are not configured"))) };
	if (provider === "brevo") return { provider: "brevo", apiKey: (await getBrevoClient(env)).apiKey };
	return { provider: "cloudflare" };
}

/** Resolves whether a verified outside address sends via user SMTP credentials or the installation's provider. */
export async function resolveSendAsRoute(env: CloudflareEnv, row: Row): Promise<SendAsRoute> {
	if (row.method === "smtp") {
		if (!row.smtpHost || !row.smtpPort || !row.smtpSecurity || !row.smtpUsername || !row.smtpPassword) {
			throw new Error("The SMTP login for this address is incomplete");
		}
		const password = await unsealSendAsSecret(env, row.smtpPassword, `${row.id}:${row.address}:${row.smtpHost}:${row.smtpPort}`);
		const config = {
			hostname: row.smtpHost,
			port: row.smtpPort,
			security: row.smtpSecurity,
			username: row.smtpUsername,
			password,
			clientName: sendAsDomain(row.address),
		};
		return { kind: "smtp", send: (message) => sendWithSmtpLogin(env, config, message) };
	}
	const provider = (await getSendAsSettings(env)).enabled ? await getCurrentSendingProvider(env) : null;
	if (!provider) throw new Error("Send as is not set up: no domain sends mail yet.");
	if (row.method === "dns" && !isDnsCapable(provider)) {
		throw new Error("The current sending provider cannot send for addresses set up by DNS records");
	}
	return { kind: "provider", config: await configForProvider(env, provider) };
}
