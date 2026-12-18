"use client";

import { useState } from "react";
import clsx from "clsx";
import { ListFilter } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import {
	Badge,
	Button,
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/design-system";
import { DRIVE_CATEGORIES } from "@/lib/drive/category-names";
import type { DriveCategory } from "@/lib/drive/category-names";

/** Multi-select filter by kind of file (photos, videos, documents, others). */
export function DriveTypeFilter({ value: applied, onChange }: { value: DriveCategory[]; onChange: (next: DriveCategory[]) => void }) {
	const { t } = useLanguage();
	// Local copy so quick successive clicks build on each other while the URL update is still in flight.
	const [value, setValue] = useState(applied);
	const appliedKey = applied.join(",");
	const [syncedKey, setSyncedKey] = useState(appliedKey);
	if (syncedKey !== appliedKey) {
		setSyncedKey(appliedKey);
		setValue(appliedKey ? (appliedKey.split(",") as DriveCategory[]) : []);
	}
	const update = (next: DriveCategory[]) => { setValue(next); onChange(next); };
	const labels: Record<DriveCategory, string> = { photos: t("drive.photos"), videos: t("drive.videos"), documents: t("drive.documents"), others: t("drive.others") };
	const active = value.length > 0;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button type="button" variant={active ? "secondary" : "outline"} size="sm" aria-label={t("drive.typeFilter")} className={clsx("h-9 shrink-0 gap-2", active && "border border-line-strong text-fg")}>
					<ListFilter size={16} />{t("drive.typeFilter")}{active && <Badge variant="default" className="px-1.5 py-0">{value.length}</Badge>}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" variant="raised" className="min-w-48">
				{DRIVE_CATEGORIES.map((category) => (
					<DropdownMenuCheckboxItem
						key={category}
						checked={value.includes(category)}
						onCheckedChange={(checked) => update(checked ? [...value, category] : value.filter((entry) => entry !== category))}
						onSelect={(event) => event.preventDefault()}
					>
						{labels[category]}
					</DropdownMenuCheckboxItem>
				))}
				{active && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={() => update([])}>{t("drive.clearFilter")}</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
