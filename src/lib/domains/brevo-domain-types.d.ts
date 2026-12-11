export type BrevoDomainView = {
	registered: boolean;
	verified: boolean;
	authenticated: boolean;
	/** "verified" when authenticated in Brevo, "pending" when added, or "not_registered". */
	status: "verified" | "pending" | "not_registered";
	records: {
		record: string;
		type: "MX" | "TXT" | "CNAME";
		name: string;
		value: string;
		priority: number | null;
		status: string;
	}[];
	/** KailyMail can write the records to the Cloudflare zone itself. */
	dnsManaged: boolean;
	/** Required Brevo records missing from the Cloudflare zone; null when DNS is manual or unchecked. */
	missingDns: number | null;
};
