import type { TranslationKey } from "@/lib/i18n/types";

export type SettingsNavIcon =
	| "appearance"
	| "account"
	| "inbox"
	| "notifications"
	| "credentials"
	| "mailboxes"
	| "importExport";

export type SettingsNavChild = {
	href: string;
	labelKey: TranslationKey;
	exact?: boolean;
};

export type SettingsNavItem = {
	href: string;
	labelKey: TranslationKey;
	icon?: SettingsNavIcon;
	requiresMailboxAccess?: boolean;
	children?: SettingsNavChild[];
};

export type SettingsNavSection = {
	labelKey: TranslationKey;
	items: SettingsNavItem[];
};
