"use client";

import { useId, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/language-provider";
import { Input, Select } from "@/design-system";
import type { TranslationKey } from "@/lib/i18n/types";
import { cn } from "@/lib/utils";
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

export function AppearanceSettings() {
	const { t } = useLanguage();
	const groupName = useId();
	const preference = useSyncExternalStore(subscribeThemePreference, readThemePreference, serverThemePreference);

	return (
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
	);
}
