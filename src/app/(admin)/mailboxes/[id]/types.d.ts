export type SharedInboxPermission = "read_only" | "send_on_behalf" | "send_as" | "full_access";

export type MailboxDetail = {
	id: string;
	userId: string;
	domainId: string;
	localPart: string;
	displayName: string | null;
	useAllDomains: boolean;
	hasAvatar?: boolean;
	type?: "personal" | "shared";
	permission?: SharedInboxPermission | null;
	canManageSharing?: boolean;
	disabled?: boolean;
	createdAt: string;
	hostname: string;
	isPrimary?: boolean;
	/** The primary admin's primary mailbox: it cannot be deleted. */
	isProtected?: boolean;
};

export type MailboxDetailResponse = {
	mailbox?: MailboxDetail;
	error?: string;
};

export type MailboxAvatarFormProps = {
	mailboxId: string;
	hasAvatar: boolean;
	name: string;
};

export type MailboxAvatarUploadResponse = {
	error?: string;
};

export type MailboxAlias = {
	id: string;
	domainId: string;
	localPart: string;
	label: string | null;
	enabled: boolean;
	masked: boolean;
	hostname: string;
	createdAt: string;
};

export type MailboxAliasDomain = {
	id: string;
	hostname: string;
};

export type MailboxAliasesResponse = {
	aliases: MailboxAlias[];
	availableDomains: MailboxAliasDomain[];
	error?: string;
};

export type SharedInboxMember = {
	id: string;
	userId: string;
	userEmail: string;
	userName: string;
	permission: SharedInboxPermission;
	createdAt: string;
};

export type SharedInboxAccount = {
	id: string;
	email: string;
	name: string;
	role: "admin" | "user";
};

export type SharedInboxAccessResponse = {
	members: SharedInboxMember[];
	availableUsers: SharedInboxAccount[];
	error?: string;
};
