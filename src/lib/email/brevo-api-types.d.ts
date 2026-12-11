export type BrevoDnsRecord = {
	type: string;
	value: string;
	host_name: string;
	status?: boolean;
};

export type BrevoDomain = {
	id?: number;
	domain?: string;
	domain_name?: string;
	verified?: boolean;
	authenticated?: boolean;
	dns_records?: {
		dkim_record?: BrevoDnsRecord;
		brevo_code?: BrevoDnsRecord;
		dmarc_record?: BrevoDnsRecord;
		[key: string]: BrevoDnsRecord | undefined;
	};
};

export type BrevoDomainSummary = {
	id?: number;
	domain?: string;
	domain_name?: string;
	verified?: boolean;
	authenticated?: boolean;
};

export type BrevoEmailAddress = {
	email: string;
	name?: string;
};

export type BrevoAttachment = {
	name: string;
	content: string;
	contentId?: string;
};
