"use client";

import { useState } from "react";
import { ChevronDown, X } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Input } from "@/design-system";
import { NewTemplateDialog } from "./new-template-dialog";
import { TemplateMenu } from "./template-menu";
import {
	formatDateTimeLocal,
	formatScheduledSend,
	getScheduleSendOptions,
	isPastSchedule,
	parseDateTimeLocal,
} from "./schedule-send-utils";
import type { ScheduleSendMenuProps } from "./schedule-send-types";
import { useIsMobile } from "@/components/sidebar-mobile-utils";
import { ScheduleSendSheet } from "./schedule-send-sheet";
import { getUserTimeZone } from "@/lib/time/utils";

const triggerClass = "rounded-l-none border-l border-on-fill/20 px-2 max-md:h-10 max-md:px-2.5";

export function ScheduleSendMenu({ disabled, value, onChange, mailboxId, from, onApplyTemplate }: ScheduleSendMenuProps) {
	const { t } = useLanguage();
	const [newTemplateOpen, setNewTemplateOpen] = useState(false);
	const [sheetOpen, setSheetOpen] = useState(false);
	const isPhone = useIsMobile();
	const [pickedText, setPickedText] = useState<string | null>(null);
	const options = getScheduleSendOptions();
	const picked = pickedText === null ? null : parseDateTimeLocal(pickedText);
	const pastPicked = picked !== null && isPastSchedule(picked);

	function pick(text: string) {
		const parsed = parseDateTimeLocal(text);
		setPickedText(text);
		if (!parsed) onChange(null);
		else if (!isPastSchedule(parsed)) onChange(parsed);
	}

	if (isPhone) {
		return (
			<>
				<Button type="button" size="sm" disabled={disabled} aria-label={t("schedule.optionsLabel")} onClick={() => setSheetOpen(true)} className={triggerClass}>
					<ChevronDown className="h-4 w-4" />
				</Button>
				<ScheduleSendSheet open={sheetOpen} onOpenChange={setSheetOpen} value={value} onChange={onChange} onApplyTemplate={onApplyTemplate} onNewTemplate={() => setNewTemplateOpen(true)} />
				<NewTemplateDialog open={newTemplateOpen} onOpenChange={setNewTemplateOpen} mailboxId={mailboxId} from={from} />
			</>
		);
	}

	return (
		<>
		<DropdownMenu onOpenChange={() => setPickedText(null)}>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					size="sm"
					disabled={disabled}
					aria-label={t("schedule.optionsLabel")}
					className={triggerClass}
				>
					<ChevronDown className="h-4 w-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" sideOffset={6} className="min-w-56">
				<TemplateMenu onApply={onApplyTemplate} onNew={() => setNewTemplateOpen(true)} />
				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs">{t("schedule.heading")}</DropdownMenuLabel>
				{value && (
					<>
						<DropdownMenuItem icon={<X className="h-4 w-4" />} onSelect={() => onChange(null)}>
							{t("schedule.clear")}
						</DropdownMenuItem>
						<DropdownMenuSeparator />
					</>
				)}
				{options.map((option) => (
					<DropdownMenuItem
						key={option.labelKey}
						onSelect={() => onChange(option.value)}
					>
						{t(option.labelKey)}
						<span className="ml-2 text-xs text-fg-muted">
							{option.value && formatScheduledSend(option.value)}
						</span>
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
						value={pickedText ?? (value ? formatDateTimeLocal(value) : "")}
						onChange={(event) => pick(event.target.value)}
						onKeyDown={(event) => event.stopPropagation()}
						aria-invalid={pastPicked}
						aria-describedby={pastPicked ? "schedule-past-time" : undefined}
						className="h-9"
					/>
				</div>
				{pastPicked && <p id="schedule-past-time" role="alert" className="mx-2 mb-2 text-xs text-danger-text">{t("schedule.pastTime")}</p>}
			</DropdownMenuContent>
		</DropdownMenu>
		<NewTemplateDialog open={newTemplateOpen} onOpenChange={setNewTemplateOpen} mailboxId={mailboxId} from={from} />
		</>
	);
}
