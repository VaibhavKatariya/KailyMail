export type FeaturePlan = "team";

export type KailyMailFeatureConfig = {
	readonly plan: FeaturePlan;
	readonly customBranding: boolean;
	readonly emailForwarding: boolean;
	readonly accountManagement: boolean;
	readonly unlimitedSeats: boolean;
	readonly accountSeatLimit: number | null;
	readonly sharedMailboxes: boolean;
	readonly roleBasedMailboxPermissions: boolean;
	readonly bookingCoHosts: boolean;
	readonly auditLogs: boolean;
	readonly adminControls: boolean;
	readonly teamWideDomains: boolean;
	readonly licenseActivationRequired: boolean;
};

export type FeatureEntitlements = {
	plan: "community" | "pro" | "team";
	canCustomizeBranding: boolean;
	canManageAccounts: boolean;
	canShareMailboxes: boolean;
	accountSeatLimit: number | null;
	canForwardEmail: boolean;
};

/** Authoritative KailyMail feature configuration enabling all Professional and Team capabilities. */
export const KAILYMAIL_FEATURES: KailyMailFeatureConfig = {
	plan: "team",
	customBranding: true,
	emailForwarding: true,
	accountManagement: true,
	unlimitedSeats: true,
	accountSeatLimit: null,
	sharedMailboxes: true,
	roleBasedMailboxPermissions: true,
	bookingCoHosts: true,
	auditLogs: true,
	adminControls: true,
	teamWideDomains: true,
	licenseActivationRequired: false,
} as const;

/** Returns the active KailyMail feature configuration. */
export function getFeatureConfig(): KailyMailFeatureConfig {
	return KAILYMAIL_FEATURES;
}

/** Returns feature entitlements derived from the authoritative KailyMail configuration. */
export function getFeatureEntitlements(): FeatureEntitlements {
	return {
		plan: KAILYMAIL_FEATURES.plan,
		canCustomizeBranding: KAILYMAIL_FEATURES.customBranding,
		canManageAccounts: KAILYMAIL_FEATURES.accountManagement,
		canShareMailboxes: KAILYMAIL_FEATURES.sharedMailboxes,
		accountSeatLimit: KAILYMAIL_FEATURES.unlimitedSeats ? null : KAILYMAIL_FEATURES.accountSeatLimit,
		canForwardEmail: KAILYMAIL_FEATURES.emailForwarding,
	};
}
