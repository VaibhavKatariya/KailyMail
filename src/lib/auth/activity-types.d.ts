export type AuthActivityAction =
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
	| "auth.app_password_revoked";

export type AuthActivityMetadata = {
	ipAddress: string;
	city: string | null;
	country: string | null;
	device: string;
	platform: string;
	userAgent: string;
};
