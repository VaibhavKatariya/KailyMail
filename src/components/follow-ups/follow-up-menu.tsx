"use client";

import type { ReactNode } from "react";
import { X } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/design-system";
import { FOLLOW_UP_DAY_OPTIONS } from "@/lib/follow-ups/follow-up-utils";
import { followUpOptionKey } from "./follow-up-client-utils";

/**
 * Picks how many days without a reply before a reminder. `trigger` must be a
 * single focusable element; `onClear` adds a "no reminder" entry.
 */
export function FollowUpMenu({ trigger, onPick, onClear, disabled }: {
	trigger: ReactNode;
	onPick: (days: number) => void;
	onClear?: () => void;
	disabled?: boolean;
}) {
	const { t } = useLanguage();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild disabled={disabled}>{trigger}</DropdownMenuTrigger>
			<DropdownMenuContent align="start" sideOffset={6} className="min-w-56">
				<DropdownMenuLabel className="text-xs">{t("followUp.remindMe")}</DropdownMenuLabel>
				{FOLLOW_UP_DAY_OPTIONS.map((days) => (
					<DropdownMenuItem key={days} onSelect={() => onPick(days)}>
						{t(followUpOptionKey(days))}
					</DropdownMenuItem>
				))}
				{onClear && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuItem icon={<X className="h-4 w-4" />} onSelect={onClear}>
							{t("followUp.none")}
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
