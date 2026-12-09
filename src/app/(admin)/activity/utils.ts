import { authFetch } from "@/lib/auth/client";
import { defaultTranslator, type Translator } from "@/lib/i18n/utils";
import { formatUserDate } from "@/lib/time/utils";
import type { ActivityFilters, ActivityLog, ActivityMetadata, ActivityResponse } from "./types";

export const ACTIVITY_ACTION_OPTIONS: { value: string; label: string }[] = [
	{ value: "", label: "All events" },
	{ value: "auth", label: "Authentication (all)" },
	{ value: "auth.login", label: "Sign in" },
	{ value: "auth.logout", label: "Sign out" },
	{ value: "auth.failed", label: "Sign in failed" },
	{ value: "auth.second_factor_failed", label: "Second factor failed" },
	{ value: "auth.second_factor_verified", label: "Second factor verified" },
	{ value: "domain", label: "Domains (all)" },
	{ value: "domain.create", label: "Domain created" },
	{ value: "domain.update", label: "Domain updated" },
	{ value: "domain.delete", label: "Domain deleted" },
	{ value: "mailbox", label: "Mailboxes (all)" },
	{ value: "mailbox.create", label: "Mailbox created" },
	{ value: "mailbox.update", label: "Mailbox updated" },
	{ value: "mailbox.delete", label: "Mailbox deleted" },
	{ value: "mailbox.access", label: "Mailbox access granted" },
	{ value: "mailbox.access_revoked", label: "Mailbox access revoked" },
	{ value: "account", label: "Accounts (all)" },
	{ value: "account.create", label: "Account created" },
	{ value: "account.update", label: "Account updated" },
	{ value: "account.disable", label: "Account disabled" },
	{ value: "account.restore", label: "Account restored" },
	{ value: "account.delete", label: "Account deleted" },
	{ value: "account.primary_transferred", label: "Primary admin transferred" },
	{ value: "permission.change", label: "Permission changed" },
	{ value: "settings.update", label: "Settings updated" },
	{ value: "email", label: "Email (all)" },
	{ value: "deliverability", label: "Deliverability (all)" },
	{ value: "backup", label: "Backups (all)" },
];

const ACTION_LABELS: Record<string, string> = {
	"auth.failed": "Sign in failed",
	"auth.second_factor_attempt": "2FA check",
	"auth.second_factor_failed": "2FA failed",
	"auth.second_factor_verified": "2FA verified",
	"auth.mfa_verified": "MFA verified",
	"auth.mfa_enabled": "MFA enabled",
	"auth.mfa_disabled": "MFA disabled",
	"auth.mfa_recovery_codes_regenerated": "Recovery codes regenerated",
	"auth.second_factor_toggled": "2FA requirement changed",
	"auth.device_login": "Device sign in",
	"auth.device_logout": "Device sign out",
	"auth.passkey_verified": "Passkey verified",
	"auth.passkey_setup": "Passkey setup",
	"auth.passkey_added": "Passkey added",
	"auth.passkey_removed": "Passkey removed",
	"auth.passkey_renamed": "Passkey renamed",
	"auth.password_set": "Password set",
	"auth.password_changed": "Password changed",
	"auth.password_removed": "Password removed",
	"auth.password_reset": "Password reset",
	"auth.login_email_changed": "Login email changed",
	"auth.recovery_started": "Recovery started",
	"auth.recovery_completed": "Recovery completed",
	"auth.admin_recovery_created": "Admin recovery link created",
	"auth.admin_password_reset": "Admin password reset",
	"auth.app_password_created": "App password created",
	"auth.app_password_revoked": "App password revoked",
	"mailbox.access": "Mailbox access",
	"mailbox.access_revoked": "Access revoked",
	"mailbox.create": "Mailbox created",
	"mailbox.update": "Mailbox updated",
	"mailbox.delete": "Mailbox deleted",
	"domain.create": "Domain created",
	"domain.update": "Domain updated",
	"domain.delete": "Domain deleted",
	"domain.delete_scheduled": "Domain removal scheduled",
	"domain.delete_cancelled": "Domain removal cancelled",
	"domain.force_delete": "Domain force deleted",
	"account.create": "Account created",
	"account.update": "Account updated",
	"account.disable": "Account disabled",
	"account.restore": "Account restored",
	"account.delete": "Account deleted",
	"account.primary_transferred": "Primary transferred",
	"permission.change": "Permission changed",
	"settings.update": "Settings updated",
	"email.send": "Email sent",
	"email.approve_send": "Send approved",
	"email.read": "Email read",
	"email.delete": "Email deleted",
	"backup.restored": "Backup restored",
};

export function buildActivityQueryString(filters: ActivityFilters): string {
	const params = new URLSearchParams();
	params.set("limit", String(filters.limit ?? 50));
	if (filters.action) params.set("action", filters.action);
	if (filters.email.trim()) params.set("email", filters.email.trim());
	if (filters.resource.trim()) params.set("resource", filters.resource.trim());
	if (filters.from) params.set("from", filters.from);
	if (filters.to) params.set("to", filters.to);
	if (filters.cursor) params.set("cursor", filters.cursor);
	return params.toString();
}

export async function fetchActivity(filters: ActivityFilters): Promise<ActivityResponse> {
	const query = buildActivityQueryString(filters);
	const res = await authFetch(`/api/activity?${query}`);
	const json = (await res.json()) as Partial<ActivityResponse> & { error?: string };
	if (!res.ok) throw new Error(json.error ?? "Failed to load activity");
	return {
		activities: json.activities ?? [],
		nextCursor: json.nextCursor ?? null,
		hasMore: Boolean(json.hasMore),
		limit: json.limit ?? 50,
		offset: json.offset ?? 0,
	};
}

export function formatActivityDate(value: string): string {
	return formatUserDate(value, {
		dateStyle: "medium",
		timeStyle: "short",
	});
}

export function getActivityLabel(action: string, t: Translator = defaultTranslator): string {
	if (action === "auth.login") return t("activity.login");
	if (action === "auth.logout") return t("activity.logout");
	return ACTION_LABELS[action] ?? action;
}

export function getActivityMetadata(log: ActivityLog): ActivityMetadata {
	if (!log.metadata) return {};
	try {
		return JSON.parse(log.metadata) as ActivityMetadata;
	} catch {
		return {};
	}
}

export function formatActivityResource(log: ActivityLog, metadata: ActivityMetadata): string | null {
	if (log.mailboxLocalPart && log.mailboxHostname) {
		return `${log.mailboxLocalPart}@${log.mailboxHostname}`;
	}
	if (typeof metadata.hostname === "string" && metadata.hostname) {
		return metadata.hostname;
	}
	if (typeof metadata.setting === "string" && metadata.setting) {
		return metadata.setting.replace(/_/g, " ");
	}
	if (log.mailboxId) return log.mailboxId;
	if (log.messageId) return log.messageId;
	return null;
}
