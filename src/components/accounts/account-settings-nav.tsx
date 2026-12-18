"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";
import { SectionNavSheet } from "../section-nav-sheet";
import {
	accountSettingsNavItems,
	getAccountSettingsHref,
	isActiveAccountSettingsPath,
} from "./account-settings-nav-utils";

export function AccountSettingsNav() {
	const { t } = useLanguage();
	const { id } = useParams<{ id: string }>();
	const pathname = usePathname();
	const currentItem = accountSettingsNavItems.find((item) => isActiveAccountSettingsPath(pathname, getAccountSettingsHref(id, item.segment)));
	const currentLabel = t(currentItem?.labelKey ?? "accountSettings.title");

	return (
		<SectionNavSheet title={t("accountSettings.menu")} label={currentLabel} className="w-full shrink-0 px-4 py-4 md:w-48 md:px-0 md:py-0">
			<div className="sticky top-6 space-y-3">
				<h2 className="px-3 text-eyebrow">
					{t("accountSettings.title")}
				</h2>
				<nav className="space-y-1">
					{accountSettingsNavItems.map((item) => {
						const href = getAccountSettingsHref(id, item.segment);
						const active = isActiveAccountSettingsPath(pathname, href);
						return (
							<Link
								key={item.segment || "details"}
								href={href}
								aria-current={active ? "page" : undefined}
								className={cn(
									"block rounded-md px-3 py-2 text-sm transition-colors",
									active
										? "bg-surface-muted font-medium text-fg"
										: "text-fg-body hover:bg-canvas-hover hover:text-fg",
								)}
							>
								{t(item.labelKey)}
							</Link>
						);
					})}
				</nav>
			</div>
		</SectionNavSheet>
	);
}
