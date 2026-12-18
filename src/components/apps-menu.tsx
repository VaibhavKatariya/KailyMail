"use client";

import Link from "next/link";
import { CalendarDays, HardDrive, Inbox, More01, UsersRound } from "@/components/icons";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
	IconButton,
} from "@/design-system";
import { useLanguage } from "@/components/language-provider";
import type { AppsMenuProps } from "./mailbox-selector-types";

export function AppsMenu({ user }: AppsMenuProps) {
	const { t } = useLanguage();

	const items = [
		{ href: "/inbox", label: t("navigation.inbox"), icon: Inbox, show: true },
		{ href: "/calendar", label: t("account.calendar"), icon: CalendarDays, show: user?.calendarEnabled !== false },
		{ href: "/drive", label: t("account.drive"), icon: HardDrive, show: user?.driveEnabled !== false },
		{ href: "/contacts", label: t("navigation.contacts"), icon: UsersRound, show: true },
	].filter((item) => item.show);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<IconButton aria-label={t("account.openApps")}>
					<More01 size={20} />
				</IconButton>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				{items.map(({ href, label, icon: Icon }) => (
					<DropdownMenuItem key={href} asChild>
						<Link href={href} className="gap-3">
							<Icon size={16} className="shrink-0 text-fg-secondary" />
							<span>{label}</span>
						</Link>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
