"use client";

import { useLanguage } from "@/components/language-provider";
import { InfoRow, Switch } from "@/design-system";
import { useTwoColumnReading } from "@/components/messages/use-two-column-reading";
import { useAutoAdvanceEnabled } from "@/components/messages/use-auto-advance";

export function InboxReadingLayoutSettings() {
	const { t } = useLanguage();
	const [twoColumnReading, setTwoColumnReading] = useTwoColumnReading();
	const [autoAdvance, setAutoAdvance] = useAutoAdvanceEnabled();

	return (
		<div className="space-y-3">
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.reading.title")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("settings.reading.description")}
						</span>
					</span>
					<Switch checked={twoColumnReading} onCheckedChange={setTwoColumnReading} aria-label={t("settings.reading.title")} />
				</label>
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
