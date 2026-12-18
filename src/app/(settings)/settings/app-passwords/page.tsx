"use client";

import { SettingsHeading } from "@/components/settings/settings-heading";
import { useLanguage } from "@/components/language-provider";
import { AppPasswordsSettings } from "@/components/settings/app-passwords-settings";
import { Panel } from "@/design-system";

export default function EmailAppsSettingsPage() {
	const { t } = useLanguage();
	return <div className="space-y-8 pb-4">
		<section className="space-y-4">
			<SettingsHeading title={t("settingsPage.appPasswords.title")} description={t("settingsPage.appPasswords.description")} />
			<Panel className="space-y-4">
				<AppPasswordsSettings />
			</Panel>
		</section>
	</div>;
}
