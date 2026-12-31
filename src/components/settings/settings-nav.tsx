"use client";

import Link from "next/link";
import { useMemo, useState, type RefObject } from "react";
import {
	Bell,
	ChevronDown,
	Download,
	Inbox,
	KeyRound,
	Mail,
	Palette,
	Search,
	UserRound,
} from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, Input } from "@/design-system";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";
import { InboxSwitcher } from "./inbox-switcher";
import type { SettingsNavIcon, SettingsNavItem } from "./settings-nav-types";
import {
	isActiveSettingsPath,
	isSettingsItemBranchActive,
	settingsNavSections,
} from "./settings-nav-utils";
import type { SettingsSearchItem } from "./settings-search-utils";

type SettingsNavProps = {
	section: string;
	getHref: (section: string) => string;
	query: string;
	onQueryChange: (value: string) => void;
	searchResults: SettingsSearchItem[];
	selectedResultId?: string | null;
	onSelectResult: (item: SettingsSearchItem) => void;
	searchInputRef?: RefObject<HTMLInputElement | null>;
};

function NavIcon({ icon }: { icon?: SettingsNavIcon }) {
	switch (icon) {
		case "appearance":
			return <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />;
		case "account":
			return <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />;
		case "inbox":
			return <Inbox className="h-4 w-4 shrink-0" aria-hidden="true" />;
		case "notifications":
			return <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />;
		case "credentials":
			return <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />;
		case "mailboxes":
			return <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />;
		case "importExport":
			return <Download className="h-4 w-4 shrink-0" aria-hidden="true" />;
		default:
			return null;
	}
}

export function SettingsNav({
	section: activeSection,
	getHref,
	query,
	onQueryChange,
	searchResults,
	selectedResultId,
	onSelectResult,
	searchInputRef,
}: SettingsNavProps) {
	const { t } = useLanguage();
	const user = useCurrentUser();
	const canManageMailboxes = user?.canManageMailboxes === true;
	const activePath = `/settings/${activeSection}`;
	const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
	const trimmedQuery = query.trim();

	function isExpanded(item: SettingsNavItem): boolean {
		if (!item.children?.length) return false;
		if (item.href in expandedMap) return expandedMap[item.href];
		return isSettingsItemBranchActive(activePath, item);
	}

	function toggleExpanded(item: SettingsNavItem) {
		setExpandedMap((prev) => ({
			...prev,
			[item.href]: !isExpanded(item),
		}));
	}

	const sections = settingsNavSections
		.map((section) => ({
			...section,
			items: section.items.filter((item) => !item.requiresMailboxAccess || canManageMailboxes),
		}))
		.filter((section) => section.items.length > 0);

	const groupedSearchResults = useMemo(() => {
		const groups: { labelKey: SettingsSearchItem["sectionLabelKey"]; items: SettingsSearchItem[] }[] = [];
		const indexByLabel = new Map<SettingsSearchItem["sectionLabelKey"], number>();
		for (const item of searchResults) {
			const existingIndex = indexByLabel.get(item.sectionLabelKey);
			if (existingIndex === undefined) {
				indexByLabel.set(item.sectionLabelKey, groups.length);
				groups.push({ labelKey: item.sectionLabelKey, items: [item] });
			} else {
				groups[existingIndex].items.push(item);
			}
		}
		return groups;
	}, [searchResults]);

	return (
		<div className="flex min-h-0 shrink-0 flex-col md:w-64 md:pt-4">
			<div className="relative pl-4 pr-14 pt-3 md:px-4 md:pt-0">
				<Search
					aria-hidden="true"
					className="pointer-events-none absolute left-7 top-1/2 mt-1.5 h-4 w-4 -translate-y-1/2 text-fg-muted md:mt-0"
				/>
				<Input
					ref={searchInputRef}
					type="search"
					value={query}
					onChange={(event) => onQueryChange(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter" && trimmedQuery && searchResults.length > 0) {
							event.preventDefault();
							onSelectResult(searchResults[0]);
						}
					}}
					aria-label={t("settings.nav.search")}
					placeholder={t("settings.nav.searchPlaceholder")}
					className="bg-surface pl-9"
				/>
			</div>

			<div className="flex min-h-0 items-center md:flex-1 md:flex-col md:items-stretch">
				<div className="flex min-h-0 min-w-0 flex-1 gap-4 overflow-x-auto py-3 pl-4 pr-2 md:flex-col md:gap-7 md:overflow-y-auto md:px-4 md:pb-6 md:pt-6">
					{trimmedQuery ? (
						groupedSearchResults.length > 0 ? (
							groupedSearchResults.map((group) => (
								<div key={group.labelKey} className="shrink-0 md:space-y-2">
									<h2 className="hidden px-3 text-sm font-semibold text-fg-muted md:block">
										{t(group.labelKey)}
									</h2>
									<nav aria-label={t(group.labelKey)} className="flex gap-px md:flex-col">
										{group.items.map((item) => {
											const isActive = item.id === selectedResultId;
											return (
												<Button
													key={`${item.section}:${item.id}`}
													type="button"
													variant="ghost"
													onClick={() => onSelectResult(item)}
													aria-current={isActive ? "true" : undefined}
													className={cn(
														"h-auto w-full justify-start whitespace-nowrap rounded-full px-3 py-1.5 text-left text-sm transition-colors",
														isActive
															? "bg-accent-selected font-semibold text-accent-strong hover:bg-accent-selected hover:text-accent-strong"
															: "font-medium text-fg hover:bg-surface-muted",
													)}
												>
													<span className="truncate">{t(item.titleKey)}</span>
												</Button>
											);
										})}
									</nav>
								</div>
							))
						) : (
							<p className="px-3 py-2 text-sm text-fg-muted">{t("settings.nav.noResults")}</p>
						)
					) : (
						sections.map((section) => (
							<div key={section.labelKey} className="shrink-0 md:space-y-3">
								<h2 className="hidden px-3 text-sm font-semibold text-fg-muted md:block">
									{t(section.labelKey)}
								</h2>
								<nav aria-label={t(section.labelKey)} className="flex gap-px md:flex-col">
									{section.items.map((item) => {
										const hasChildren = Boolean(item.children?.length);
										const expanded = isExpanded(item);
										const branchActive = isSettingsItemBranchActive(activePath, item);
										const exactActive = isActiveSettingsPath(activePath, item.href, true);
										const parentActive = hasChildren ? (exactActive && !expanded) : branchActive;

										return (
											<div key={item.href} className="flex gap-px md:flex-col md:gap-0">
												<div className="relative flex items-center">
													<Link
														href={getHref(item.href.replace("/settings/", ""))}
														replace
														scroll={false}
														aria-current={parentActive ? "page" : undefined}
														className={cn(
															"flex flex-1 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors",
															hasChildren && "md:pr-9",
															parentActive
																? "bg-accent-selected font-semibold text-accent-strong"
																: "font-medium text-fg hover:bg-surface-muted",
														)}
													>
														<NavIcon icon={item.icon} />
														{t(item.labelKey)}
													</Link>
													{hasChildren && (
														<Button
															type="button"
															variant="ghost"
															size="icon"
															aria-label={t(item.labelKey)}
															aria-expanded={expanded}
															onClick={() => toggleExpanded(item)}
															className="absolute right-2 hidden h-6 w-6 rounded-full p-1 text-fg-muted opacity-70 hover:bg-transparent hover:text-fg md:inline-flex"
														>
															<ChevronDown
																aria-hidden="true"
																className={cn(
																	"h-3 w-3 transition-transform",
																	!expanded && "-rotate-90",
																)}
															/>
														</Button>
													)}
												</div>
												{hasChildren && expanded && item.children && (
													<>
														{item.children.map((child, index) => {
															const childActive = isActiveSettingsPath(activePath, child.href, child.exact);
															const isLast = index === item.children!.length - 1;
															return (
																<Link
																	key={`${item.href}:${child.href}`}
																	href={getHref(child.href.replace("/settings/", ""))}
																	replace
																	scroll={false}
																	aria-current={childActive ? "page" : undefined}
																	className={cn(
																		"flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors",
																		childActive
																			? "bg-accent-selected font-semibold text-accent-strong"
																			: "font-medium text-fg hover:bg-surface-muted",
																	)}
																>
																	<span
																		aria-hidden="true"
																		className="relative -my-1.5 flex w-4 shrink-0 items-center justify-center self-stretch max-md:hidden"
																	>
																		<span className="absolute left-1/2 top-0 h-1/2 w-px -translate-x-1/2 bg-line" />
																		{!isLast && (
																			<span className="absolute bottom-0 left-1/2 h-1/2 w-px -translate-x-1/2 bg-line" />
																		)}
																		<span className="relative h-1.5 w-1.5 rounded-full bg-line" />
																	</span>
																	{t(child.labelKey)}
																</Link>
															);
														})}
													</>
												)}
											</div>
										);
									})}
								</nav>
							</div>
						))
					)}
				</div>
			</div>

			<div className="shrink-0 px-4 pb-3 md:pb-4 md:pt-2">
				<InboxSwitcher compact placement="top" />
			</div>
		</div>
	);
}
