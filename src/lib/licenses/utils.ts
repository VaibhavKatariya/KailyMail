import type { KailyMailFeatureConfig } from "@/lib/features/config";
import type { LicenseEntitlements, LicenseStatus } from "./types";

/** Lists enabled feature keys from the authoritative feature configuration. */
export function getEnabledFeatureKeys(config: KailyMailFeatureConfig): string[] {
	return Object.entries(config)
		.filter(([, value]) => value === true)
		.map(([key]) => key);
}

/** Builds a LicenseStatus snapshot from the authoritative feature configuration. */
export function buildLicenseStatusFromConfig(config: KailyMailFeatureConfig): LicenseStatus {
	return {
		plan: "team",
		state: "active",
		features: getEnabledFeatureKeys(config),
		seatLimit: config.unlimitedSeats ? null : config.accountSeatLimit,
		instanceId: "kailymail",
		instanceUrl: null,
		active: true,
		activatedAt: null,
		validatedAt: null,
	};
}

/** Maps feature entitlements into the LicenseEntitlements shape. */
export function buildLicenseEntitlementsFromConfig(entitlements: LicenseEntitlements): LicenseEntitlements {
	return {
		plan: entitlements.plan,
		canCustomizeBranding: entitlements.canCustomizeBranding,
		canManageAccounts: entitlements.canManageAccounts,
		canShareMailboxes: entitlements.canShareMailboxes,
		accountSeatLimit: entitlements.accountSeatLimit,
		canForwardEmail: entitlements.canForwardEmail,
	};
}
