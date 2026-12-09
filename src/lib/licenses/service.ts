import { getFeatureConfig, getFeatureEntitlements } from "@/lib/features/config";
import type { LicenseEntitlements, LicenseStatus } from "./types";
import { buildLicenseEntitlementsFromConfig, buildLicenseStatusFromConfig } from "./utils";

/** Returns the active KailyMail feature status without external license checks. */
export async function getLicenseStatus(_env?: CloudflareEnv): Promise<LicenseStatus> {
	return buildLicenseStatusFromConfig(getFeatureConfig());
}

/** Returns KailyMail feature entitlements backed by the authoritative feature config. */
export async function getLicenseEntitlements(_env?: CloudflareEnv): Promise<LicenseEntitlements> {
	return buildLicenseEntitlementsFromConfig(getFeatureEntitlements());
}
