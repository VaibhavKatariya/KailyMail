import { createDnsRecord, deleteDnsRecord, listDnsRecords } from "@/lib/cloudflare-dns";
import { isManualZone } from "@/lib/domains/provision";
import type { BrevoDomainView } from "@/lib/domains/brevo-domain-types";
import type { DomainRow } from "@/lib/domains/types";
import {
	BrevoApiError,
	authenticateBrevoDomain,
	brevoClient,
	createBrevoDomain,
	deleteBrevoDomain,
	findBrevoDomain,
	getBrevoDomain,
} from "@/lib/email/brevo-api";
import type { BrevoDnsRecord, BrevoDomain } from "@/lib/email/brevo-api-types";
import { getBrevoClient, getBrevoKeyStatus } from "@/lib/email/outbound-provider";

type NormalizedBrevoRecord = {
	record: string;
	type: "TXT" | "CNAME" | "MX";
	name: string;
	absoluteName: string;
	value: string;
	priority: number | null;
	status: string;
};

const stripQuotes = (value: string) => value.replace(/^"|"$/g, "").trim().toLowerCase().replace(/\.$/, "");
const normalizeHostName = (hostName: string, hostname: string): { display: string; absolute: string } => {
	const clean = hostName.trim().replace(/\.+$/, "");
	if (!clean || clean === "@") return { display: "@", absolute: hostname };
	const lowerClean = clean.toLowerCase();
	const lowerHost = hostname.toLowerCase();
	if (lowerClean === lowerHost) return { display: "@", absolute: hostname };
	if (lowerClean.endsWith(`.${lowerHost}`)) {
		return { display: clean.slice(0, clean.length - lowerHost.length - 1) || "@", absolute: clean };
	}
	return { display: clean, absolute: `${clean}.${hostname}` };
};

const RECORD_ORDER = ["brevo_code", "dkim_record", "dmarc_record"];

function extractRecords(domain: BrevoDomain | null, hostname: string): NormalizedBrevoRecord[] {
	if (!domain?.dns_records) return [];
	const entries = Object.entries(domain.dns_records)
		.filter((pair): pair is [string, BrevoDnsRecord] => Boolean(pair[1]?.value))
		.sort(([a], [b]) => {
			const ia = RECORD_ORDER.indexOf(a);
			const ib = RECORD_ORDER.indexOf(b);
			return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
		});
	return entries.map(([key, rec]) => {
		const { display, absolute } = normalizeHostName(rec.host_name ?? "", hostname);
		const rawType = (rec.type || "TXT").toUpperCase();
		const type: "TXT" | "CNAME" | "MX" = rawType === "CNAME" || rawType === "MX" ? rawType : "TXT";
		return {
			record: key,
			type,
			name: display,
			absoluteName: absolute,
			value: rec.value,
			priority: null,
			status: rec.status ? "verified" : "pending",
		};
	});
}

async function recordExists(env: CloudflareEnv, domain: DomainRow, record: NormalizedBrevoRecord): Promise<boolean> {
	const existing = await listDnsRecords(env, domain.zoneId, { type: record.type, name: record.absoluteName });
	if (existing.some((item) => stripQuotes(item.content ?? "") === stripQuotes(record.value))) return true;
	// Domains may already have a stricter DMARC policy; avoid creating a duplicate _dmarc TXT record.
	if (record.record === "dmarc_record") {
		return existing.some((item) => /^v=dmarc1\b/i.test((item.content ?? "").replace(/^"|"$/g, "").trim()));
	}
	return false;
}

async function countMissingRecords(env: CloudflareEnv, domain: DomainRow, records: NormalizedBrevoRecord[]): Promise<number | null> {
	if (isManualZone(domain.zoneId)) return null;
	try {
		const present = await Promise.all(records.map((record) => recordExists(env, domain, record)));
		return present.filter((exists) => !exists).length;
	} catch {
		return null;
	}
}

async function publishRecords(env: CloudflareEnv, domain: DomainRow, records: NormalizedBrevoRecord[]): Promise<void> {
	for (const record of records) {
		if (await recordExists(env, domain, record)) continue;
		const ttl = 3600;
		if (record.type === "CNAME") {
			await createDnsRecord(env, domain.zoneId, { type: "CNAME", name: record.absoluteName, content: record.value, ttl, proxied: false });
		} else if (record.type === "MX") {
			await createDnsRecord(env, domain.zoneId, { type: "MX", name: record.absoluteName, content: record.value, priority: record.priority ?? 10, ttl });
		} else {
			await createDnsRecord(env, domain.zoneId, { type: "TXT", name: record.absoluteName, content: record.value, ttl });
		}
	}
}

async function deleteRecordsFromZone(env: CloudflareEnv, domain: DomainRow, records: NormalizedBrevoRecord[]): Promise<void> {
	if (isManualZone(domain.zoneId)) return;
	for (const record of records) {
		// Leave DMARC intact: KailyMail checks DMARC on the domain independently of the sender.
		if (record.record === "dmarc_record") continue;
		const existing = await listDnsRecords(env, domain.zoneId, { type: record.type, name: record.absoluteName });
		for (const item of existing) {
			if (item.id && stripQuotes(item.content ?? "") === stripQuotes(record.value)) {
				await deleteDnsRecord(env, domain.zoneId, item.id);
			}
		}
	}
}

function toView(domain: BrevoDomain | null, records: NormalizedBrevoRecord[], zoneManaged: boolean, missingDns: number | null): BrevoDomainView {
	const verified = !!domain?.verified;
	const authenticated = !!domain?.authenticated;
	return {
		registered: !!domain,
		verified,
		authenticated,
		status: !domain ? "not_registered" : authenticated ? "verified" : "pending",
		records: records.map(({ record, type, name, value, priority, status }) => ({ record, type, name, value, priority, status })),
		dnsManaged: zoneManaged,
		missingDns,
	};
}

async function viewFor(env: CloudflareEnv, domain: DomainRow, brevo: BrevoDomain | null): Promise<BrevoDomainView> {
	const records = extractRecords(brevo, domain.hostname);
	return toView(brevo, records, !isManualZone(domain.zoneId), brevo ? await countMissingRecords(env, domain, records) : null);
}

/**
 * The domain's authentication status in Brevo ("verified", "pending", or "not_registered");
 * null when it cannot be checked (no key configured or Brevo could not be reached).
 */
export async function getBrevoDomainStatus(env: CloudflareEnv, domain: DomainRow): Promise<string | null> {
	const { apiKey } = await getBrevoKeyStatus(env);
	if (!apiKey) return null;
	const client = brevoClient(env, apiKey);
	try {
		const brevo = await findBrevoDomain(client, domain.hostname);
		if (!brevo) return "not_registered";
		return brevo.authenticated ? "verified" : "pending";
	} catch {
		return null;
	}
}

export async function getBrevoDomainView(env: CloudflareEnv, domain: DomainRow): Promise<BrevoDomainView> {
	const client = await getBrevoClient(env);
	return viewFor(env, domain, await findBrevoDomain(client, domain.hostname));
}

async function tryAuthenticate(client: ReturnType<typeof brevoClient>, hostname: string): Promise<void> {
	try {
		await authenticateBrevoDomain(client, hostname);
	} catch (error) {
		// Brevo answers 400 until new DNS records have propagated; keep setup/verify non-fatal so the caller sees current record states.
		if (error instanceof BrevoApiError && error.status === 400) return;
		throw error;
	}
}

/**
 * Registers the domain with Brevo if needed, publishes its TXT/DKIM records to
 * Cloudflare (when KailyMail manages DNS), and asks Brevo to authenticate it.
 */
export async function setupBrevoDomain(env: CloudflareEnv, domain: DomainRow): Promise<BrevoDomainView> {
	const client = await getBrevoClient(env);
	let brevo = await findBrevoDomain(client, domain.hostname);
	if (!brevo) {
		const created = await createBrevoDomain(client, domain.hostname);
		brevo = (await getBrevoDomain(client, domain.hostname)) ?? created;
	}
	if (!isManualZone(domain.zoneId)) {
		await publishRecords(env, domain, extractRecords(brevo, domain.hostname));
	}
	await tryAuthenticate(client, domain.hostname);
	const refreshed = (await getBrevoDomain(client, domain.hostname)) ?? brevo;
	return viewFor(env, domain, refreshed);
}

export async function verifyBrevoDomainView(env: CloudflareEnv, domain: DomainRow): Promise<BrevoDomainView> {
	const client = await getBrevoClient(env);
	const brevo = await findBrevoDomain(client, domain.hostname);
	if (!brevo) return viewFor(env, domain, null);
	await tryAuthenticate(client, domain.hostname);
	const refreshed = (await getBrevoDomain(client, domain.hostname)) ?? brevo;
	return viewFor(env, domain, refreshed);
}

/** Deletes Brevo's sending DNS records from Cloudflare (if managed) and removes the domain from Brevo. */
export async function removeBrevoConfig(env: CloudflareEnv, domain: DomainRow): Promise<void> {
	const client = await getBrevoClient(env);
	const brevo = await findBrevoDomain(client, domain.hostname);
	if (!brevo) return;
	await deleteRecordsFromZone(env, domain, extractRecords(brevo, domain.hostname));
	await deleteBrevoDomain(client, brevo.domain_name ?? brevo.domain ?? domain.hostname);
}
