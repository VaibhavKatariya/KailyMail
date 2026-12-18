"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { useIsMobile } from "@/components/sidebar-mobile-utils";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Input } from "@/design-system";
import { ScheduleSendSheet } from "@/components/compose/schedule-send-sheet";
import { formatDateTimeLocal, formatScheduledSend, getScheduleSendOptions, isPastSchedule, parseDateTimeLocal } from "@/components/compose/schedule-send-utils";
import { getUserTimeZone } from "@/lib/time/utils";

const buttonClass = "h-auto shrink-0 px-1.5 py-0.5 text-sm font-medium text-accent hover:bg-transparent hover:text-accent-strong hover:underline";

/** Reschedule control on a scheduled message: the bottom sheet on phones, a
 * dropdown with preset times and a date picker on desktop. */
export function ScheduledSendReschedule({ scheduledAt, disabled, onPick }: { scheduledAt: string; disabled?: boolean; onPick: (date: Date) => void }) {
	const { t } = useLanguage();
	const isPhone = useIsMobile();
	const [sheetOpen, setSheetOpen] = useState(false);
	const [menuOpen, setMenuOpen] = useState(false);
	const [pickedText, setPickedText] = useState<string | null>(null);
	const options = getScheduleSendOptions();
	const picked = pickedText === null ? null : parseDateTimeLocal(pickedText);
	const pastPicked = picked !== null && isPastSchedule(picked);

	// The date input fires change for every valid half-typed value, so the time is
	// committed once, on Enter or when the field loses focus.
	function commit() {
		if (pickedText === null) return;
		const parsed = parseDateTimeLocal(pickedText);
		if (!parsed || isPastSchedule(parsed) || parsed.getTime() === new Date(scheduledAt).getTime()) return;
		setMenuOpen(false);
		onPick(parsed);
	}

	if (isPhone) {
		return (
			<>
				<Button type="button" variant="ghost" size="sm" onClick={() => setSheetOpen(true)} disabled={disabled} className={buttonClass}>
					{t("schedule.reschedule")}
				</Button>
				<ScheduleSendSheet
					open={sheetOpen}
					onOpenChange={setSheetOpen}
					value={new Date(scheduledAt)}
					allowClear={false}
					onChange={(date) => { if (date) onPick(date); }}
				/>
			</>
		);
	}

	return (
		<DropdownMenu open={menuOpen} onOpenChange={(next) => { setMenuOpen(next); setPickedText(null); }}>
			<DropdownMenuTrigger asChild>
				<Button type="button" variant="ghost" size="sm" disabled={disabled} className={buttonClass}>
					{t("schedule.reschedule")}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" sideOffset={6} className="min-w-56">
				{options.map((option) => (
					<DropdownMenuItem
						key={option.labelKey}
						onSelect={() => { if (option.value) onPick(option.value); }}
					>
						{t(option.labelKey)}
						<span className="ml-2 text-xs text-fg-muted">{option.value && formatScheduledSend(option.value)}</span>
					</DropdownMenuItem>
				))}
				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs">
					{t("schedule.pick", { timeZone: getUserTimeZone() })}
				</DropdownMenuLabel>
				<div className="px-2 pb-2">
					<Input
						type="datetime-local"
						min={formatDateTimeLocal(new Date())}
						value={pickedText ?? formatDateTimeLocal(new Date(scheduledAt))}
						onChange={(event) => setPickedText(event.target.value)}
						onBlur={commit}
						onKeyDown={(event) => {
							event.stopPropagation();
							if (event.key === "Enter") commit();
						}}
						aria-invalid={pastPicked}
						aria-describedby={pastPicked ? "schedule-past-time" : undefined}
						className="h-9"
					/>
				</div>
				{pastPicked && <p id="schedule-past-time" role="alert" className="mx-2 mb-2 text-xs text-danger-text">{t("schedule.pastTime")}</p>}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
