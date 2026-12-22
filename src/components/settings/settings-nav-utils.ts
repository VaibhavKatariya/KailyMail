import type { SettingsNavItem, SettingsNavSection } from "./settings-nav-types";

export const settingsNavSections: SettingsNavSection[] = [
	{
		labelKey: "settings.nav.general",
		items: [
			{
				href: "/settings/appearance",
				labelKey: "settings.nav.appearance",
				icon: "appearance",
			},
			{
				href: "/settings/account",
				labelKey: "settings.nav.account",
				icon: "account",
			},
			{
				href: "/settings/inbox",
				labelKey: "settings.nav.inbox",
				icon: "inbox",
				children: [
					{
						href: "/settings/inbox",
						labelKey: "settings.nav.inboxGeneral",
						exact: true,
					},
					{
						href: "/settings/rules",
						labelKey: "settings.nav.rules",
					},
				],
			},
			{
				href: "/settings/notifications",
				labelKey: "settings.nav.notifications",
				icon: "notifications",
			},
			{
				href: "/settings/security",
				labelKey: "settings.nav.credentials",
				icon: "credentials",
				children: [
					{
						href: "/settings/security",
						labelKey: "settings.nav.password",
						exact: true,
					},
					{
						href: "/settings/api-keys",
						labelKey: "settings.nav.apiKeys",
					},
					{
						href: "/settings/app-passwords",
						labelKey: "settings.nav.appPasswords",
					},
					{
						href: "/settings/mcp-credentials",
						labelKey: "settings.nav.mcpCredentials",
					},
					{
						href: "/settings/devices",
						labelKey: "settings.nav.devices",
					},
				],
			},
			{
				href: "/settings/mailboxes",
				labelKey: "admin.nav.mailboxes",
				icon: "mailboxes",
				requiresMailboxAccess: true,
			},
			{
				href: "/settings/import-export",
				labelKey: "settings.nav.importExport",
				icon: "importExport",
			},
		],
	},
];

export function isActiveSettingsPath(pathname: string, href: string, exact = false): boolean {
	if (exact) return pathname === href;
	return pathname === href || pathname.startsWith(`${href}/`);
}

export function isSettingsItemBranchActive(pathname: string, item: SettingsNavItem): boolean {
	if (isActiveSettingsPath(pathname, item.href)) return true;
	return item.children?.some((child) => isActiveSettingsPath(pathname, child.href, child.exact)) ?? false;
}
