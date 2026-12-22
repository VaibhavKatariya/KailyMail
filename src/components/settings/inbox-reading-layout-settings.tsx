"use client";

import { useLanguage } from "@/components/language-provider";
import { InfoRow, Select, Switch } from "@/design-system";
import { useReadingLayout, type ReadingLayout } from "@/components/messages/use-two-column-reading";
import { useAutoAdvanceEnabled } from "@/components/messages/use-auto-advance";

export function InboxReadingLayoutSettings() {
	const { t } = useLanguage();
	const [readingLayout, setReadingLayout] = useReadingLayout();
	const [autoAdvance, setAutoAdvance] = useAutoAdvanceEnabled();

	return (
		<div className="space-y-3">
			<InfoRow>
				<span className="flex-1">
					<span className="block text-sm font-medium text-fg">{t("settings.reading.title")}</span>
					<span className="mt-1 block text-sm text-fg-muted">
						{t("settings.reading.description")}
					</span>
				</span>
				<Select
					value={readingLayout}
					onChange={(event) => setReadingLayout(event.target.value as ReadingLayout)}
					aria-label={t("settings.reading.title")}
					className="w-40 shrink-0"
				>
					<option value="columns">{t("settings.reading.columns")}</option>
					<option value="split">{t("settings.reading.split")}</option>
					<option value="rows">{t("settings.reading.rows")}</option>
				</Select>
			</InfoRow>
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.reading.autoAdvanceTitle")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("settings.reading.autoAdvanceDescription")}
						</span>
					</span>
					<Switch checked={autoAdvance} onCheckedChange={setAutoAdvance} aria-label={t("settings.reading.autoAdvanceTitle")} />
				</label>
			</InfoRow>
		</div>
	);
}
