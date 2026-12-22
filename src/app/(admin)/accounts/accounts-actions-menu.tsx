"use client";

import { Ban, MoreVertical, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/design-system";
import type { AccountsActionsMenuProps } from "./accounts-table-types";

export function AccountsActionsMenu({ selectedCount, disabling = false, onDisableSelected, onDeleteSelected }: AccountsActionsMenuProps) {
	const { t } = useLanguage();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="outline" size="icon" className="h-10 w-10" aria-label={t("accounts.moreActions")}>
					<MoreVertical className="h-4 w-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" sideOffset={6} className="min-w-48 normal-case">
				<DropdownMenuItem
					disabled={!selectedCount || disabling}
					onSelect={onDisableSelected}
					icon={<Ban className="h-4 w-4" />}
				>
					{t("accounts.disableSelected")}
				</DropdownMenuItem>
				<DropdownMenuItem
					destructive
					disabled={!selectedCount}
					onSelect={onDeleteSelected}
					icon={<Trash2 className="h-4 w-4" />}
				>
					{t("accounts.deleteSelected")}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
