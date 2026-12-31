import type { TranslationKey } from "@/lib/i18n/types";
import type { SettingsSection } from "./settings-modal-utils";

export type SettingsSearchItem = {
	id: string;
	section: SettingsSection;
	sectionLabelKey: TranslationKey;
	titleKey: TranslationKey;
	descriptionKey?: TranslationKey;
	keywords?: readonly string[];
	requiresMailboxAccess?: boolean;
};

export const SETTINGS_SEARCH_INDEX: readonly SettingsSearchItem[] = [
	// Account
	{
		id: "profile",
		section: "account",
		sectionLabelKey: "settings.nav.account",
		titleKey: "settings.account.profileTitle",
		descriptionKey: "settings.account.detailsDescription",
		keywords: ["profile", "name", "display name", "avatar", "picture", "photo", "email", "recovery", "reset email"],
	},
	{
		id: "forwarding",
		section: "account",
		sectionLabelKey: "settings.nav.account",
		titleKey: "settings.account.forwardingTitle",
		descriptionKey: "settings.forwarding.hint",
		keywords: ["forward", "forwarding", "redirect", "external"],
	},
	{
		id: "signature",
		section: "account",
		sectionLabelKey: "settings.nav.account",
		titleKey: "settings.account.signatureTitle",
		descriptionKey: "settings.account.signatureDescription",
		keywords: ["signature", "footer", "sign-off", "signoff"],
	},
	{
		id: "language",
		section: "account",
		sectionLabelKey: "settings.nav.account",
		titleKey: "language.label",
		descriptionKey: "settings.account.generalDescription",
		keywords: ["language", "locale", "translation"],
	},
	{
		id: "time-zone",
		section: "account",
		sectionLabelKey: "settings.nav.account",
		titleKey: "settings.timeZone.title",
		descriptionKey: "settings.account.generalDescription",
		keywords: ["time zone", "timezone", "clock", "date", "time", "region"],
	},

	// Appearance
	{
		id: "appearance",
		section: "appearance",
		sectionLabelKey: "settings.nav.appearance",
		titleKey: "settings.theme.label",
		descriptionKey: "settings.theme.description",
		keywords: ["appearance", "theme", "dark", "light", "system", "mode", "color", "colour", "night"],
	},
	{
		id: "text-size",
		section: "appearance",
		sectionLabelKey: "settings.nav.appearance",
		titleKey: "settings.textSize.label",
		descriptionKey: "settings.theme.description",
		keywords: ["text size", "font size", "font", "zoom", "scale", "small", "normal", "large", "accessibility"],
	},
	{
		id: "date-format",
		section: "appearance",
		sectionLabelKey: "settings.nav.appearance",
		titleKey: "settings.dateFormat.label",
		descriptionKey: "settings.theme.description",
		keywords: ["date format", "date", "order", "dmy", "mdy", "ymd", "dd/mm/yyyy", "mm/dd/yyyy", "yyyy-mm-dd"],
	},
	{
		id: "time-format",
		section: "appearance",
		sectionLabelKey: "settings.nav.appearance",
		titleKey: "settings.timeFormat.label",
		descriptionKey: "settings.theme.description",
		keywords: ["time format", "time", "clock", "12-hour", "24-hour", "12h", "24h", "am", "pm"],
	},
	{
		id: "reading-layout",
		section: "appearance",
		sectionLabelKey: "settings.nav.appearance",
		titleKey: "settingsPage.inbox.readingLayout",
		descriptionKey: "settingsPage.inbox.readingLayoutDescription",
		keywords: ["reading", "layout", "pane", "split", "preview", "side", "auto-advance", "auto advance"],
	},
	{
		id: "threading",
		section: "appearance",
		sectionLabelKey: "settings.nav.appearance",
		titleKey: "settingsPage.inbox.threading",
		descriptionKey: "settingsPage.inbox.threadingDescription",
		keywords: ["thread", "threading", "conversation", "group", "sort", "latest"],
	},

	// Inbox
	{
		id: "addresses",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.addresses",
		descriptionKey: "settingsPage.inbox.addressesDescription",
		keywords: ["address", "recipient", "to", "cc", "bcc", "display"],
	},
	{
		id: "compose",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.compose",
		descriptionKey: "settingsPage.inbox.composeDescription",
		keywords: ["compose", "composer", "reply", "send", "draft", "default", "undo send", "read receipt"],
	},
	{
		id: "send-as",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.sendAs",
		descriptionKey: "settingsPage.inbox.sendAsDescription",
		keywords: ["send as", "alias", "smtp", "external", "from address"],
	},
	{
		id: "shortcuts",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.shortcuts",
		descriptionKey: "settingsPage.inbox.shortcutsDescription",
		keywords: ["shortcut", "shortcuts", "keyboard", "hotkeys", "keybindings"],
	},
	{
		id: "spam-protection",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.spamProtection",
		descriptionKey: "settingsPage.inbox.spamProtectionDescription",
		keywords: ["spam", "junk", "filter", "protection", "strictness"],
	},
	{
		id: "promotions",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.promotions",
		descriptionKey: "settingsPage.inbox.promotionsDescription",
		keywords: ["promotions", "promo", "bulk", "newsletter", "marketing", "category"],
	},
	{
		id: "remote-content",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.remoteContent",
		descriptionKey: "settingsPage.inbox.remoteContentDescription",
		keywords: ["remote", "content", "images", "pictures", "tracking", "privacy", "pixels"],
	},
	{
		id: "cleanup",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.cleanup",
		descriptionKey: "settingsPage.inbox.cleanupDescription",
		keywords: ["trash", "spam", "retention", "clean", "cleanup", "auto-delete", "empty"],
	},
	{
		id: "auto-reply",
		section: "inbox",
		sectionLabelKey: "settings.nav.inbox",
		titleKey: "settingsPage.inbox.autoReply",
		descriptionKey: "settingsPage.inbox.autoReplyDescription",
		keywords: ["auto reply", "auto-reply", "automatic", "vacation", "out of office", "ooo", "responder"],
	},

	// Notifications
	{
		id: "notifications",
		section: "notifications",
		sectionLabelKey: "settings.nav.notifications",
		titleKey: "settingsPage.inbox.notifications",
		descriptionKey: "settingsPage.inbox.notificationsDescription",
		keywords: ["notification", "notifications", "browser", "push", "alerts", "desktop"],
	},

	// Rules & Routing
	{
		id: "rules",
		section: "rules",
		sectionLabelKey: "settings.nav.rules",
		titleKey: "settings.nav.rules",
		keywords: ["rules", "routing", "filters", "domain routing", "automation"],
	},

	// Security
	{
		id: "password",
		section: "security",
		sectionLabelKey: "settings.nav.security",
		titleKey: "signIn.passwordTitle",
		descriptionKey: "settingsPage.security.changePasswordDescription",
		keywords: ["password", "change password", "reset", "login"],
	},
	{
		id: "passkeys",
		section: "security",
		sectionLabelKey: "settings.nav.security",
		titleKey: "passkey.settingsTitle",
		descriptionKey: "passkey.settingsDescription",
		keywords: ["passkey", "passkeys", "webauthn", "biometric", "face id", "touch id", "security key"],
	},
	{
		id: "two-step",
		section: "security",
		sectionLabelKey: "settings.nav.security",
		titleKey: "settingsPage.security.mfa",
		descriptionKey: "settingsPage.security.mfaDescription",
		keywords: ["2fa", "mfa", "totp", "two-factor", "two-step", "authenticator", "recovery codes"],
	},
	{
		id: "devices",
		section: "devices",
		sectionLabelKey: "settings.nav.credentials",
		titleKey: "settingsPage.security.devices",
		descriptionKey: "settingsPage.security.devicesDescription",
		keywords: ["device", "devices", "mobile", "phone", "tablet", "sessions", "sign out"],
	},

	// Keys & Passwords
	{
		id: "api-keys",
		section: "api-keys",
		sectionLabelKey: "settings.nav.credentials",
		titleKey: "settings.nav.apiKeys",
		keywords: ["api", "api key", "token", "developer"],
	},
	{
		id: "app-passwords",
		section: "app-passwords",
		sectionLabelKey: "settings.nav.credentials",
		titleKey: "settingsPage.appPasswords.title",
		descriptionKey: "settingsPage.appPasswords.description",
		keywords: ["app password", "jmap", "imap", "smtp", "client", "desktop", "mobile"],
	},
	{
		id: "mcp-credentials",
		section: "mcp-credentials",
		sectionLabelKey: "settings.nav.credentials",
		titleKey: "mcp.settings.title",
		descriptionKey: "mcp.settings.description",
		keywords: ["mcp", "assistant", "ai", "server", "tools", "credentials", "token"],
	},

	// Mailboxes
	{
		id: "mailboxes",
		section: "mailboxes",
		sectionLabelKey: "admin.nav.mailboxes",
		titleKey: "admin.nav.mailboxes",
		keywords: ["mailbox", "mailboxes", "shared", "alias", "addresses"],
		requiresMailboxAccess: true,
	},

	// Import & Export
	{
		id: "import",
		section: "import-export",
		sectionLabelKey: "settings.nav.importExport",
		titleKey: "importPage.title",
		descriptionKey: "importPage.description",
		keywords: ["import", "eml", "mbox", "imap", "takeout", "google", "migration", "upload"],
	},
	{
		id: "export",
		section: "import-export",
		sectionLabelKey: "settings.nav.importExport",
		titleKey: "export.title",
		descriptionKey: "export.description",
		keywords: ["export", "download", "backup", "mbox"],
	},
];

function scoreItem(
	item: SettingsSearchItem,
	tokens: string[],
	fullQuery: string,
	t: (key: TranslationKey) => string,
): number {
	const title = t(item.titleKey).toLowerCase();
	const description = item.descriptionKey ? t(item.descriptionKey).toLowerCase() : "";
	const sectionLabel = t(item.sectionLabelKey).toLowerCase();
	const keywords = item.keywords?.join(" ").toLowerCase() ?? "";
	const combined = `${title} ${description} ${sectionLabel} ${keywords}`;

	if (!tokens.every((token) => combined.includes(token))) return 0;

	let score = 1;
	if (title === fullQuery) score += 100;
	else if (title.startsWith(fullQuery)) score += 60;
	else if (title.includes(fullQuery)) score += 40;
	else if (item.keywords?.some((kw) => kw.toLowerCase() === fullQuery)) score += 35;
	else if (item.keywords?.some((kw) => kw.toLowerCase().includes(fullQuery))) score += 20;
	else if (description.includes(fullQuery)) score += 15;
	else if (sectionLabel.includes(fullQuery)) score += 10;

	return score;
}

export function searchSettings(
	query: string,
	t: (key: TranslationKey) => string,
	canManageMailboxes: boolean,
): SettingsSearchItem[] {
	const trimmed = query.trim().toLowerCase();
	if (!trimmed) return [];
	const tokens = trimmed.split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return [];

	return SETTINGS_SEARCH_INDEX
		.filter((item) => !item.requiresMailboxAccess || canManageMailboxes)
		.map((item) => ({ item, score: scoreItem(item, tokens, trimmed, t) }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.map(({ item }) => item);
}
