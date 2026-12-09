export type ActivityMetadata = {
	ipAddress?: string;
	city?: string | null;
	country?: string | null;
	device?: string;
	platform?: string;
	userAgent?: string;
	email?: string;
	hostname?: string;
	domainId?: string;
	setting?: string;
	reason?: string;
	method?: string;
	[key: string]: unknown;
};

export type ActivityLog = {
	id: string;
	action: string;
	metadata: string | null;
	createdAt: string;
	actorUserId?: string | null;
	targetUserId?: string | null;
	mailboxId?: string | null;
	messageId?: string | null;
	actorEmail: string | null;
	targetEmail?: string | null;
	mailboxLocalPart?: string | null;
	mailboxHostname?: string | null;
};

export type ActivityFilters = {
	action: string;
	email: string;
	resource: string;
	from: string;
	to: string;
	cursor?: string | null;
	limit?: number;
};

export type ActivityResponse = {
	activities: ActivityLog[];
	nextCursor: string | null;
	hasMore: boolean;
	limit: number;
	offset: number;
};
