import type { mailboxes } from "@/db/schema";

export type MailboxPermission = "read_only" | "send_as" | "send_on_behalf" | "full_access";

export type MailboxType = "personal" | "shared";

export type MailboxAccessLevel = {
	mailbox: typeof mailboxes.$inferSelect;
	permission: MailboxPermission;
	isOwner: boolean;
	canRead: boolean;
	canSendAs: boolean;
	canSendOnBehalf: boolean;
	canManage: boolean;
};

export type AuditAction =
	| "auth.login"
	| "auth.logout"
	| "auth.failed"
	| "auth.second_factor_attempt"
	| "auth.second_factor_failed"
	| "auth.second_factor_verified"
	| "auth.mfa_verified"
	| "auth.mfa_enabled"
	| "auth.mfa_disabled"
	| "auth.mfa_recovery_codes_regenerated"
	| "auth.second_factor_toggled"
	| "auth.password_reset"
	| "auth.device_login"
	| "auth.device_logout"
	| "auth.passkey_verified"
	| "auth.passkey_setup"
	| "auth.passkey_added"
	| "auth.passkey_removed"
	| "auth.passkey_renamed"
	| "auth.password_set"
	| "auth.password_changed"
	| "auth.login_email_changed"
	| "auth.password_removed"
	| "auth.recovery_started"
	| "auth.recovery_completed"
	| "auth.admin_recovery_created"
	| "auth.admin_password_reset"
	| "auth.app_password_created"
	| "auth.app_password_revoked"
	| "mailbox.access"
	| "mailbox.access_revoked"
	| "mailbox.create"
	| "mailbox.update"
	| "mailbox.delete"
	| "domain.create"
	| "domain.update"
	| "domain.delete"
	| "domain.delete_scheduled"
	| "domain.delete_cancelled"
	| "domain.force_delete"
	| "account.create"
	| "account.update"
	| "account.disable"
	| "account.restore"
	| "account.delete"
	| "account.primary_transferred"
	| "permission.change"
	| "settings.update"
	| "email.send"
	| "email.approve_send"
	| "email.read"
	| "email.delete";

export type AuditLogInput = {
	actorUserId?: string | null;
	targetUserId?: string | null;
	mailboxId?: string | null;
	messageId?: string | null;
	action: AuditAction | string;
	metadata?: Record<string, unknown>;
};
