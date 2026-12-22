"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { LanguageSelector } from "@/components/language-selector";
import { Alert, Panel, PanelSection } from "@/design-system";
import { ForwardingEmailForm } from "./forwarding-email-form";
import { MailboxSignatureForm } from "./mailbox-signature-form";
import { ProfileForm } from "./profile-form";
import { SettingsHeading, SettingsPageHeader } from "./settings-heading";
import { useIsSettingVisible } from "./settings-modal-context";
import { TimeZoneForm } from "./time-zone-form";
import type { AccountSettingsResponse } from "./types";
import { loadAccountSettings } from "./utils";

export function AccountSettings() {
	const { t } = useLanguage();
	const [user, setUser] = useState<AccountSettingsResponse["user"]>();
	const [error, setError] = useState<string | null>(null);
	const showProfile = useIsSettingVisible("profile");
	const showForwarding = useIsSettingVisible("forwarding");
	const showSignature = useIsSettingVisible("signature");
	const showDetails = showProfile || showForwarding || showSignature;
	const showLanguage = useIsSettingVisible("language");
	const showTimeZone = useIsSettingVisible("time-zone");
	const showGeneral = showLanguage || showTimeZone;

	useEffect(() => {
		let cancelled = false;

		loadAccountSettings()
			.then((nextUser) => {
				if (!cancelled) setUser(nextUser);
			})
			.catch((err) => {
				if (!cancelled) setError(err instanceof Error ? err.message : t("settings.account.loadFailed"));
			});

		return () => {
			cancelled = true;
		};
	}, [t]);

	if (error) {
		return <Alert tone="danger" role="alert" className="my-4">{error}</Alert>;
	}

	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settings.nav.account")} />

			<div className="flex flex-col gap-6">
				{showDetails && (
					<section className="space-y-3">
						<SettingsHeading title={t("settings.account.detailsTitle")} description={t("settings.account.detailsDescription")} />
						<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
							{showProfile && (
								<div id="profile" className="scroll-mt-20">
									<ProfileForm initialResetEmail={user ? user.resetEmail ?? "" : undefined} />
								</div>
							)}
							{showForwarding && user?.canForwardEmail && (
								<div id="forwarding" className="scroll-mt-20">
									<ForwardingEmailForm initialForwardingEmail={user.forwardingEmail ?? ""} />
								</div>
							)}
							{showSignature && (
								<PanelSection id="signature" className="scroll-mt-20" title={t("settings.account.signatureTitle")} description={t("settings.account.signatureDescription")}>
									<MailboxSignatureForm />
								</PanelSection>
							)}
						</Panel>
					</section>
				)}

				{showGeneral && (
					<section className="space-y-3">
						<SettingsHeading title={t("settings.account.generalTitle")} description={t("settings.account.generalDescription")} />
						<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
							{showLanguage && (
								<PanelSection id="language" className="scroll-mt-20" title={t("language.label")}>
									<div className="max-w-xs [&>div]:px-0 [&_label]:sr-only"><LanguageSelector /></div>
								</PanelSection>
							)}
							{showTimeZone && (
								<div id="time-zone" className="scroll-mt-20">
									<TimeZoneForm userId={user?.id} initialTimeZone={user?.timeZone} />
								</div>
							)}
						</Panel>
					</section>
				)}
			</div>
		</div>
	);
}
