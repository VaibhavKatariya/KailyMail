export type LicensePlan = "community" | "pro" | "team";

export type LicenseState = "inactive" | "active" | "invalid" | "expired" | "deactivated";

export type LicenseStatus = {
	plan: LicensePlan;
	state: LicenseState;
	features: string[];
	/** Account seats; null is unlimited. */
	seatLimit: number | null;
	instanceId: string;
	instanceUrl: string | null;
	active: boolean;
	activatedAt: Date | null;
	validatedAt: Date | null;
};

export type LicenseEntitlements = {
	plan: LicensePlan;
	canCustomizeBranding: boolean;
	canManageAccounts: boolean;
	/** Shared inboxes, mailbox sharing and booking hosts. */
	canShareMailboxes: boolean;
	/** Maximum enabled accounts; null is unlimited. */
	accountSeatLimit: number | null;
	canForwardEmail: boolean;
};
