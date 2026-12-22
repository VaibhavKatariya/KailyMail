"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { LanguageSelector } from "@/components/language-selector";
import { Alert, Panel, PanelSection } from "@/design-system";
import { ForwardingEmailForm } from "./forwarding-email-form";
import { MailboxSignatureForm } from "./mailbox-signature-form";
import { ProfileForm } from "./profile-form";
import { SettingsHeading, SettingsPageHeader } from "./settings-heading";
import { TimeZoneForm } from "./time-zone-form";
import type { AccountSettingsResponse } from "./types";
import { loadAccountSettings } from "./utils";

export function AccountSettings() {
	const { t } = useLanguage();
	const [user, setUser] = useState<AccountSettingsResponse["user"]>();
	const [error, setError] = useState<string | null>(null);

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
				<section className="space-y-3">
					<SettingsHeading title={t("settings.account.detailsTitle")} description={t("settings.account.detailsDescription")} />
					<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
						<ProfileForm initialResetEmail={user ? user.resetEmail ?? "" : undefined} />
						{user?.canForwardEmail && (
							<ForwardingEmailForm initialForwardingEmail={user.forwardingEmail ?? ""} />
						)}
						<PanelSection title={t("settings.account.signatureTitle")} description={t("settings.account.signatureDescription")}>
							<MailboxSignatureForm />
						</PanelSection>
					</Panel>
				</section>

				<section className="space-y-3">
					<SettingsHeading title={t("settings.account.generalTitle")} description={t("settings.account.generalDescription")} />
					<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
						<PanelSection title={t("language.label")}>
							<div className="max-w-xs [&>div]:px-0 [&_label]:sr-only"><LanguageSelector /></div>
						</PanelSection>
						<TimeZoneForm userId={user?.id} initialTimeZone={user?.timeZone} />
					</Panel>
				</section>
			</div>
		</div>
	);
}
