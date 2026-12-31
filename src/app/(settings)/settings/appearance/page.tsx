"use client";

import { useLanguage } from "@/components/language-provider";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { InboxReadingLayoutSettings } from "@/components/settings/inbox-reading-layout-settings";
import { InboxThreadingSettings } from "@/components/settings/inbox-threading-settings";
import { SettingsHeading, SettingsPageHeader } from "@/components/settings/settings-heading";
import { useIsSettingVisible } from "@/components/settings/settings-modal-context";
import { Panel, PanelSection } from "@/design-system";

export default function SettingsAppearancePage() {
	const { t } = useLanguage();
	const showTheme = useIsSettingVisible("appearance");
	const showTextSize = useIsSettingVisible("text-size");
	const showDateFormat = useIsSettingVisible("date-format");
	const showTimeFormat = useIsSettingVisible("time-format");
	const showAppearance = showTheme || showTextSize || showDateFormat || showTimeFormat;
	const showReadingLayout = useIsSettingVisible("reading-layout");
	const showThreading = useIsSettingVisible("threading");
	const showPrimary = showAppearance || showReadingLayout;

	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settingsPage.inbox.appearance")} />
			<div className="flex flex-col gap-6">
				{showPrimary && (
					<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
						{showAppearance && (
							<div id="appearance" className="scroll-mt-20 py-5 first:pt-0 last:pb-0">
								<AppearanceSettings />
							</div>
						)}
						{showReadingLayout && (
							<PanelSection id="reading-layout" className="scroll-mt-20" title={t("settingsPage.inbox.readingLayout")} description={t("settingsPage.inbox.readingLayoutDescription")}>
								<InboxReadingLayoutSettings />
							</PanelSection>
						)}
					</Panel>
				)}
				{showThreading && (
					<section className="space-y-3">
						<SettingsHeading title={t("settingsPage.inbox.threading")} description={t("settingsPage.inbox.threadingDescription")} />
						<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
							<div id="threading" className="scroll-mt-20">
								<InboxThreadingSettings />
							</div>
						</Panel>
					</section>
				)}
			</div>
		</div>
	);
}
