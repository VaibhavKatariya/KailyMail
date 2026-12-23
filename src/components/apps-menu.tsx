"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, CalendarDays, HardDrive, Mail, More01, UsersRound } from "@/components/icons";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
	IconButton,
} from "@/design-system";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";
import type { AppsMenuProps } from "./mailbox-selector-types";

function isActiveRoute(pathname: string, href: string) {
	if (href === "/inbox") {
		return pathname === "/inbox" || pathname.startsWith("/inbox/");
	}
	return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppsMenu({ user }: AppsMenuProps) {
	const { t } = useLanguage();
	const pathname = usePathname();

	const items = [
		{
			href: "/inbox",
			label: t("account.apps.mail"),
			description: t("account.apps.mailDesc"),
			icon: Mail,
			show: true,
		},
		{
			href: "/contacts",
			label: t("navigation.contacts"),
			description: t("account.apps.contactsDesc"),
			icon: UsersRound,
			show: true,
		},
		{
			href: "/calendar",
			label: t("account.calendar"),
			description: t("account.apps.calendarDesc"),
			icon: CalendarDays,
			show: user?.calendarEnabled !== false,
		},
		{
			href: "/booking",
			label: t("calendar.bookings"),
			description: t("account.apps.bookingsDesc"),
			icon: CalendarClock,
			show: user?.calendarEnabled !== false,
		},
		{
			href: "/drive",
			label: t("account.drive"),
			description: t("account.apps.driveDesc"),
			icon: HardDrive,
			show: user?.driveEnabled !== false,
		},
	].filter((item) => item.show);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<IconButton aria-label={t("account.openApps")}>
					<More01 size={20} />
				</IconButton>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-80 p-2">
				<div className="px-2 pb-1.5 pt-0.5 text-xs font-medium text-fg-muted">
					{t("account.workspaceTitle")}
				</div>
				<div className="grid grid-cols-2 gap-1">
					{items.map(({ href, label, description, icon: Icon }) => {
						const active = isActiveRoute(pathname, href);
						return (
							<DropdownMenuItem
								key={href}
								asChild
								className={cn(
									"items-start gap-2.5 rounded-lg p-2.5",
									active && "bg-accent-tint text-accent",
								)}
							>
								<Link href={href} aria-current={active ? "page" : undefined}>
									<span
										className={cn(
											"mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
											active
												? "border-accent/25 bg-surface text-accent"
												: "border-line bg-surface-subtle text-fg-secondary",
										)}
										aria-hidden="true"
									>
										<Icon className="h-4 w-4" />
									</span>
									<span className="min-w-0 flex-1">
										<span className="block truncate text-xs font-medium text-fg">
											{label}
										</span>
										<span className="block truncate text-xs text-fg-muted">
											{description}
										</span>
									</span>
								</Link>
							</DropdownMenuItem>
						);
					})}
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
