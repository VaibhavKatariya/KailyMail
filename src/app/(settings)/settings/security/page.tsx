"use client";

import { SettingsHeading } from "@/components/settings/settings-heading";
import { useLanguage } from "@/components/language-provider";
import { PasswordSettings } from "@/components/settings/password-settings";
import { PasskeySettings } from "@/components/settings/passkey-settings";
import { TwoStepSettings } from "@/components/settings/two-step-settings";
import { DeviceSettings } from "@/components/settings/device-settings";
import { Panel, PanelSection, SectionHeading } from "@/design-system";

export default function SecuritySettingsPage() {
	const { t } = useLanguage();
	return <div className="space-y-8 pb-4">
		<section className="space-y-4">
			<SettingsHeading title={t("settingsPage.security.title")} description={t("settingsPage.security.description")} />
			<Panel className="space-y-6">
				<SectionHeading title={t("signIn.methodsTitle")} description={t("signIn.methodsDescription")} />
				<div className="divide-y divide-line-subtle">
					<PanelSection title={t("signIn.passwordTitle")}>
						<PasswordSettings />
					</PanelSection>
					<PanelSection id="passkeys" className="scroll-mt-6" title={t("passkey.settingsTitle")} description={t("passkey.settingsDescription")}>
						<PasskeySettings />
					</PanelSection>
				</div>
			</Panel>
			<Panel>
				<TwoStepSettings />
			</Panel>
			<Panel className="space-y-4">
				<SectionHeading title={t("settingsPage.security.devices")} description={t("settingsPage.security.devicesDescription")} />
				<DeviceSettings />
			</Panel>
		</section>
	</div>;
}
