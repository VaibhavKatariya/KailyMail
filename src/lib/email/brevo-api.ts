import type { BrevoDomain, BrevoDomainSummary } from "@/lib/email/brevo-api-types";

const BREVO_DEFAULT_BASE_URL = "https://api.brevo.com/v3";
const RATE_LIMIT_RETRIES = 3;

type BrevoEnv = { BREVO_BASE_URL?: string };

/** Base URL and key carried on Brevo API v3 requests. */
export type BrevoClient = { apiKey: string; baseUrl: string };

export class BrevoApiError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly code?: string,
	) {
		super(message);
		this.name = "BrevoApiError";
	}
}

/** BREVO_BASE_URL redirects Brevo requests for custom endpoints or test servers. */
export function brevoBaseUrl(env: object): string {
	return ((env as BrevoEnv).BREVO_BASE_URL?.trim() || BREVO_DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function brevoClient(env: object, apiKey: string): BrevoClient {
	return { apiKey, baseUrl: brevoBaseUrl(env) };
}

/** Sends a JSON request to Brevo with retry handling on 429 rate limits. */
export async function brevoFetch(client: BrevoClient, path: string, init?: RequestInit): Promise<Response> {
	const send = () =>
		fetch(`${client.baseUrl}${path}`, {
			...init,
			headers: {
				accept: "application/json",
				"api-key": client.apiKey,
				...(init?.body ? { "content-type": "application/json" } : {}),
				...init?.headers,
			},
		});
	let response = await send();
	// Retrying a rate-limited request is safe because Brevo did not process it.
	for (let attempt = 1; response.status === 429 && attempt <= RATE_LIMIT_RETRIES; attempt += 1) {
		const seconds = Number(response.headers.get("retry-after")) || 1;
		await new Promise((resolve) => setTimeout(resolve, Math.min(seconds, 3) * 1000));
		response = await send();
	}
	return response;
}

async function brevoRequest<T>(client: BrevoClient, path: string, init?: RequestInit): Promise<T> {
	const response = await brevoFetch(client, path, init);
	const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
	if (!response.ok) {
		throw new BrevoApiError(`Brevo: ${body?.message ?? `request failed (${response.status})`}`, response.status, body?.code);
	}
	return body as T;
}

/** Checks whether Brevo accepts the API key against GET /account. */
export async function checkBrevoKey(client: BrevoClient): Promise<{ valid: boolean }> {
	const response = await brevoFetch(client, "/account");
	if (response.ok) return { valid: true };
	if (response.status === 401 || response.status === 403) return { valid: false };
	const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
	throw new BrevoApiError(`Brevo: ${body?.message ?? `request failed (${response.status})`}`, response.status, body?.code);
}

/** Reads one sender domain configuration from Brevo, returning null when absent. */
export async function getBrevoDomain(client: BrevoClient, hostname: string): Promise<BrevoDomain | null> {
	try {
		return await brevoRequest<BrevoDomain>(client, `/senders/domains/${encodeURIComponent(hostname)}`);
	} catch (error) {
		if (error instanceof BrevoApiError && error.status === 404) return null;
		throw error;
	}
}

/** Looks up a domain by hostname across Brevo's sender domains list, then reads its DNS records. */
export async function findBrevoDomain(client: BrevoClient, hostname: string): Promise<BrevoDomain | null> {
	const list = await brevoRequest<{ domains?: BrevoDomainSummary[] }>(client, "/senders/domains");
	const target = hostname.toLowerCase();
	const match = (list?.domains ?? []).find((item) => (item.domain_name ?? item.domain ?? "").toLowerCase() === target);
	if (!match) return null;
	const matchName = match.domain_name ?? match.domain ?? hostname;
	return (await getBrevoDomain(client, matchName)) ?? match;
}

/** Registers a domain in Brevo for sending authentication. */
export async function createBrevoDomain(client: BrevoClient, hostname: string): Promise<BrevoDomain> {
	return brevoRequest<BrevoDomain>(client, "/senders/domains", {
		method: "POST",
		body: JSON.stringify({ name: hostname }),
	});
}

/** Asks Brevo to validate DNS records and authenticate the sender domain. */
export async function authenticateBrevoDomain(client: BrevoClient, hostname: string): Promise<void> {
	await brevoRequest<unknown>(client, `/senders/domains/${encodeURIComponent(hostname)}/authenticate`, {
		method: "PUT",
	});
}

/** Removes a sender domain from Brevo; already-deleted domains succeed. */
export async function deleteBrevoDomain(client: BrevoClient, hostname: string): Promise<void> {
	try {
		await brevoRequest<unknown>(client, `/senders/domains/${encodeURIComponent(hostname)}`, {
			method: "DELETE",
		});
	} catch (error) {
		if (error instanceof BrevoApiError && error.status === 404) return;
		throw error;
	}
}
