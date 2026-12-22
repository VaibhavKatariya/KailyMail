"use client";

import { SettingsPageHeader } from "@/components/settings/settings-heading";
import { useIsSettingVisible } from "@/components/settings/settings-modal-context";
import { useLanguage } from "@/components/language-provider";
import { PasswordSettings } from "@/components/settings/password-settings";
import { PasskeySettings } from "@/components/settings/passkey-settings";
import { TwoStepSettings } from "@/components/settings/two-step-settings";
import { Panel, PanelSection, SectionHeading } from "@/design-system";

export default function SecuritySettingsPage() {
	const { t } = useLanguage();
	const showPassword = useIsSettingVisible("password");
	const showPasskeys = useIsSettingVisible("passkeys");
	const showTwoStep = useIsSettingVisible("two-step");
	const showSignIn = showPassword || showPasskeys;

	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settings.nav.password")} />
			<div className="flex flex-col gap-6">
				{showSignIn && (
					<Panel radius="2xl" className="space-y-6 border-0">
						<SectionHeading title={t("signIn.methodsTitle")} description={t("signIn.methodsDescription")} />
						<div className="divide-y divide-line-subtle">
							{showPassword && (
								<PanelSection id="password" className="scroll-mt-20" title={t("signIn.passwordTitle")}>
									<PasswordSettings />
								</PanelSection>
							)}
							{showPasskeys && (
								<PanelSection id="passkeys" className="scroll-mt-20" title={t("passkey.settingsTitle")} description={t("passkey.settingsDescription")}>
									<PasskeySettings />
								</PanelSection>
							)}
						</div>
					</Panel>
				)}
				{showTwoStep && (
					<Panel radius="2xl" id="two-step" className="scroll-mt-20 border-0">
						<TwoStepSettings />
					</Panel>
				)}
			</div>
		</div>
	);
}
