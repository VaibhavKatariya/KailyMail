"use client";

import { useLanguage } from "@/components/language-provider";
import { DeviceSettings } from "@/components/settings/device-settings";
import { SettingsHeading, SettingsPageHeader } from "@/components/settings/settings-heading";
import { Panel } from "@/design-system";

export default function SettingsDevicesPage() {
	const { t } = useLanguage();

	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settings.nav.devices")} />
			<section id="devices" className="scroll-mt-20 space-y-3">
				<SettingsHeading title={t("settingsPage.security.devices")} description={t("settingsPage.security.devicesDescription")} />
				<Panel radius="2xl" className="border-0">
					<DeviceSettings />
				</Panel>
			</section>
		</div>
	);
}
