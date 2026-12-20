import { getEmailAddress, splitEmailAddressList } from "@/lib/email/address";

export type ParsedMailto = {
	to: string[];
	cc: string[];
	bcc: string[];
	subject: string;
	body: string;
};

export type MailtoRegistrationResult =
	| { status: "registered" }
	| { status: "unsupported" }
	| { status: "error"; error: unknown };

export const MAILTO_HANDLER_PATH = "/compose?mailto=%s";

function safeDecodeURIComponent(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

function dedupeRecipients(entries: string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const raw of entries) {
		const trimmed = raw.trim();
		if (!trimmed) continue;
		const key = getEmailAddress(trimmed).trim().toLowerCase();
		if (!key || seen.has(key)) continue;
		seen.add(key);
		result.push(trimmed);
	}
	return result;
}

function parseRecipientValue(value: string): string[] {
	return dedupeRecipients(splitEmailAddressList(value));
}

/**
 * Safely parse a `mailto:` URI (with or without the `mailto:` scheme prefix,
 * including once- or twice-encoded values handed in by protocol handlers).
 * Returns `null` when there is no usable recipient or field.
 */
export function parseMailtoUri(raw: string | null | undefined): ParsedMailto | null {
	if (!raw) return null;
	let value = raw.trim();
	if (!value) return null;

	// If a protocol handler double-encoded the URI (e.g. `mailto%3A...`), decode once.
	if (/^mailto%3a/i.test(value)) {
		value = safeDecodeURIComponent(value).trim();
	}

	// Strip the `mailto:` scheme if present.
	if (/^mailto:/i.test(value)) {
		value = value.slice("mailto:".length);
	}

	const queryIndex = value.indexOf("?");
	const rawPath = queryIndex >= 0 ? value.slice(0, queryIndex) : value;
	const rawQuery = queryIndex >= 0 ? value.slice(queryIndex + 1) : "";

	const toEntries: string[] = [];
	const ccEntries: string[] = [];
	const bccEntries: string[] = [];
	let subject = "";
	let body = "";

	const decodedPath = safeDecodeURIComponent(rawPath);
	if (decodedPath.trim()) {
		toEntries.push(...parseRecipientValue(decodedPath));
	}

	if (rawQuery) {
		for (const pair of rawQuery.split("&")) {
			if (!pair) continue;
			const eqIndex = pair.indexOf("=");
			const rawKey = eqIndex >= 0 ? pair.slice(0, eqIndex) : pair;
			const rawParamValue = eqIndex >= 0 ? pair.slice(eqIndex + 1) : "";
			const key = safeDecodeURIComponent(rawKey).trim().toLowerCase();
			// Decode percent-encoding while preserving literal `+` characters (RFC 6068).
			const paramValue = safeDecodeURIComponent(rawParamValue);

			if (key === "to") {
				toEntries.push(...parseRecipientValue(paramValue));
			} else if (key === "cc") {
				ccEntries.push(...parseRecipientValue(paramValue));
			} else if (key === "bcc") {
				bccEntries.push(...parseRecipientValue(paramValue));
			} else if (key === "subject" && !subject) {
				subject = paramValue;
			} else if (key === "body" && !body) {
				body = paramValue;
			}
		}
	}

	const to = dedupeRecipients(toEntries);
	const cc = dedupeRecipients(ccEntries);
	const bcc = dedupeRecipients(bccEntries);

	if (to.length === 0 && cc.length === 0 && bcc.length === 0 && !subject && !body) {
		return null;
	}

	return { to, cc, bcc, subject, body };
}

/**
 * Ask the browser to register this origin's `/compose?mailto=%s` route as a
 * handler for `mailto:` links. Must be called from a user click handler.
 */
export function registerMailtoProtocolHandler(appName = "KailyMail"): MailtoRegistrationResult {
	if (
		typeof window === "undefined" ||
		typeof navigator === "undefined" ||
		typeof navigator.registerProtocolHandler !== "function"
	) {
		return { status: "unsupported" };
	}

	try {
		// Standard DOM types now declare 2 args (title was deprecated in HTML spec),
		// though passing the app name as a 3rd arg remains widely supported.
		const register = navigator.registerProtocolHandler as unknown as (
			scheme: string,
			url: string,
			title?: string,
		) => void;
		register.call(navigator, "mailto", `${window.location.origin}${MAILTO_HANDLER_PATH}`, appName);
		return { status: "registered" };
	} catch (error) {
		return { status: "error", error };
	}
}
