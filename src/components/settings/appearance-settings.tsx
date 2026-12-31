"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/language-provider";
import { useIsSettingVisible } from "@/components/settings/settings-modal-context";
import { Input, Select } from "@/design-system";
import type { TranslationKey } from "@/lib/i18n/types";
import {
	readDateOrderPreference,
	readHourPreference,
	saveDateOrderPreference,
	saveHourPreference,
	type DateOrderPreference,
	type HourPreference,
} from "@/lib/time/utils";
import { cn } from "@/lib/utils";
import {
	readTextSizePreference,
	saveTextSizePreference,
	type TextSizePreference,
} from "@/components/text-size-utils";
import {
	isThemePreference,
	readThemePreference,
	saveThemePreference,
	THEME_CHANGED_EVENT,
	type ThemePreference,
} from "@/components/theme-utils";

const OPTIONS: { value: ThemePreference; labelKey: TranslationKey }[] = [
	{ value: "system", labelKey: "settings.theme.system" },
	{ value: "light", labelKey: "settings.theme.light" },
	{ value: "dark", labelKey: "settings.theme.dark" },
];

function subscribeThemePreference(onChange: () => void) {
	window.addEventListener(THEME_CHANGED_EVENT, onChange);
	return () => window.removeEventListener(THEME_CHANGED_EVENT, onChange);
}

const serverThemePreference = (): ThemePreference => "system";

function ThemeThumbnailFrame({ variant }: { variant: "light" | "dark" }) {
	const isLight = variant === "light";
	return (
		<span
			className={cn(
				"flex h-full w-full p-2",
				isLight ? "bg-preview-light-frame" : "bg-preview-dark-frame",
			)}
		>
			<span
				className={cn(
					"flex flex-1 overflow-hidden rounded-sm shadow-sm",
					isLight ? "bg-preview-light" : "bg-preview-dark",
				)}
			>
				<span
					className={cn(
						"w-3 shrink-0",
						isLight ? "bg-preview-light-side" : "bg-preview-dark-side",
					)}
				/>
				<span className="flex flex-1 flex-col gap-1 p-1.5">
					<span className="h-0.5 w-1/2 self-end rounded-full bg-preview-accent" />
					<span
						className={cn(
							"h-0.5 w-2/3 rounded-full",
							isLight ? "bg-preview-light-line" : "bg-preview-dark-line",
						)}
					/>
					<span
						className={cn(
							"h-0.5 w-1/3 rounded-full",
							isLight ? "bg-preview-light-line" : "bg-preview-dark-line",
						)}
					/>
					<span
						className={cn(
							"h-0.5 w-3/4 rounded-full",
							isLight ? "bg-preview-light-line" : "bg-preview-dark-line",
						)}
					/>
					<span className="h-0.5 w-2/3 self-end rounded-full bg-preview-accent" />
					<span className="h-0.5 w-1/3 self-end rounded-full bg-preview-accent" />
				</span>
			</span>
		</span>
	);
}

function ThemePreview({ value }: { value: ThemePreference }) {
	if (value === "system") {
		return (
			<span aria-hidden="true" className="relative block h-full w-full">
				<ThemeThumbnailFrame variant="light" />
				<span className="absolute inset-0" style={{ clipPath: "inset(0 0 0 50%)" }}>
					<ThemeThumbnailFrame variant="dark" />
				</span>
			</span>
		);
	}
	return (
		<span aria-hidden="true" className="block h-full w-full">
			<ThemeThumbnailFrame variant={value} />
		</span>
	);
}

const TEXT_SIZE_OPTIONS: { value: TextSizePreference; labelKey: TranslationKey }[] = [
	{ value: "small", labelKey: "settings.textSize.small" },
	{ value: "normal", labelKey: "settings.textSize.normal" },
	{ value: "large", labelKey: "settings.textSize.large" },
];

export function AppearanceSettings() {
	const { t } = useLanguage();
	const groupName = useId();
	const preference = useSyncExternalStore(subscribeThemePreference, readThemePreference, serverThemePreference);
	const [textSize, setTextSize] = useState<TextSizePreference>(readTextSizePreference);
	const [dateOrder, setDateOrder] = useState<DateOrderPreference>(readDateOrderPreference);
	const [hourFormat, setHourFormat] = useState<HourPreference>(readHourPreference);
	const showTheme = useIsSettingVisible("appearance");
	const showTextSize = useIsSettingVisible("text-size");
	const showDateFormat = useIsSettingVisible("date-format");
	const showTimeFormat = useIsSettingVisible("time-format");

	return (
		<div className="space-y-6">
			{showTheme && (
			<div className="grid items-start gap-x-8 gap-y-3 md:grid-cols-2">
				<div className="space-y-1">
					<span className="block text-sm font-medium leading-none text-fg">{t("settings.theme.label")}</span>
					<p className="text-sm text-fg-muted">{t("settings.theme.description")}</p>
				</div>
				<div className="flex md:justify-end">
					<div className="w-full max-w-64 md:hidden">
						<Select
							value={preference}
							aria-label={t("settings.theme.label")}
							className="py-1.5 text-sm text-fg"
							onChange={(event) => {
								const next = event.target.value;
								if (!isThemePreference(next)) return;
								saveThemePreference(next);
							}}
						>
							{OPTIONS.map((option) => (
								<option key={option.value} value={option.value}>
									{t(option.labelKey)}
								</option>
							))}
						</Select>
					</div>
					<div role="radiogroup" aria-label={t("settings.theme.label")} className="flex justify-end gap-3 max-md:hidden">
						{OPTIONS.map((option) => {
							const label = t(option.labelKey);
							const selected = preference === option.value;
							return (
								<label
									key={option.value}
									title={label}
									className={cn(
										"block h-16 w-24 cursor-pointer overflow-hidden rounded-lg border-2 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-focus has-focus-visible:ring-offset-2",
										selected ? "border-accent" : "border-transparent hover:border-line-strong",
									)}
								>
									<Input
										type="radio"
										name={groupName}
										value={option.value}
										checked={selected}
										aria-label={label}
										className="sr-only"
										onChange={() => saveThemePreference(option.value)}
									/>
									<ThemePreview value={option.value} />
								</label>
							);
						})}
					</div>
				</div>
			</div>
			)}

			{showTextSize && (
			<div id="text-size" className="grid scroll-mt-20 items-center gap-x-8 gap-y-3 md:grid-cols-2">
				<span className="block text-sm font-medium leading-none text-fg">{t("settings.textSize.label")}</span>
				<div className="flex md:justify-end">
					<div className="w-full max-w-64">
						<Select
							value={textSize}
							aria-label={t("settings.textSize.label")}
							className="py-1.5 text-sm text-fg"
							onChange={(event) => {
								const next = event.target.value as TextSizePreference;
								setTextSize(next);
								saveTextSizePreference(next);
							}}
						>
							{TEXT_SIZE_OPTIONS.map((option) => (
								<option key={option.value} value={option.value}>
									{t(option.labelKey)}
								</option>
							))}
						</Select>
					</div>
				</div>
			</div>
			)}

			{showDateFormat && (
			<div id="date-format" className="grid scroll-mt-20 items-center gap-x-8 gap-y-3 md:grid-cols-2">
				<span className="block text-sm font-medium leading-none text-fg">{t("settings.dateFormat.label")}</span>
				<div className="flex md:justify-end">
					<div className="w-full max-w-64">
						<Select
							value={dateOrder}
							aria-label={t("settings.dateFormat.label")}
							className="py-1.5 text-sm text-fg"
							onChange={(event) => {
								const next = event.target.value as DateOrderPreference;
								setDateOrder(next);
								saveDateOrderPreference(next);
							}}
						>
							<option value="auto">{t("settings.dateFormat.auto")}</option>
							<option value="dmy">DD/MM/YYYY</option>
							<option value="mdy">MM/DD/YYYY</option>
							<option value="ymd">YYYY-MM-DD</option>
						</Select>
					</div>
				</div>
			</div>
			)}

			{showTimeFormat && (
			<div id="time-format" className="grid scroll-mt-20 items-center gap-x-8 gap-y-3 md:grid-cols-2">
				<span className="block text-sm font-medium leading-none text-fg">{t("settings.timeFormat.label")}</span>
				<div className="flex md:justify-end">
					<div className="w-full max-w-64">
						<Select
							value={hourFormat}
							aria-label={t("settings.timeFormat.label")}
							className="py-1.5 text-sm text-fg"
							onChange={(event) => {
								const next = event.target.value as HourPreference;
								setHourFormat(next);
								saveHourPreference(next);
							}}
						>
							<option value="auto">{t("settings.timeFormat.auto")}</option>
							<option value="12h">{t("settings.timeFormat.12h")}</option>
							<option value="24h">{t("settings.timeFormat.24h")}</option>
						</Select>
					</div>
				</div>
			</div>
			)}
		</div>
	);
}
