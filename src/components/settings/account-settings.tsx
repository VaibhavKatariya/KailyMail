"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { LanguageSelector } from "@/components/language-selector";
import { Alert, Panel, PanelSection } from "@/design-system";
import { ForwardingEmailForm } from "./forwarding-email-form";
import { MailboxSignatureForm } from "./mailbox-signature-form";
import { ProfileForm } from "./profile-form";
import { SettingsHeading } from "./settings-heading";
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
		<div className="space-y-8 pb-4">
			<h1 className="sr-only">{t("settings.nav.account")}</h1>

			<section className="space-y-4">
				<SettingsHeading title={t("settings.account.detailsTitle")} description={t("settings.account.detailsDescription")} />
				<Panel className="divide-y divide-line-subtle">
					<ProfileForm initialResetEmail={user ? user.resetEmail ?? "" : undefined} />
					{user?.canForwardEmail && (
						<ForwardingEmailForm initialForwardingEmail={user.forwardingEmail ?? ""} />
					)}
					<PanelSection title={t("settings.account.signatureTitle")} description={t("settings.account.signatureDescription")}>
						<MailboxSignatureForm />
					</PanelSection>
				</Panel>
			</section>

			<section className="space-y-4">
				<SettingsHeading title={t("settings.account.generalTitle")} description={t("settings.account.generalDescription")} />
				<Panel className="divide-y divide-line-subtle">
					<PanelSection title={t("language.label")}>
						<div className="max-w-xs [&>div]:px-0 [&_label]:sr-only"><LanguageSelector /></div>
					</PanelSection>
					<TimeZoneForm userId={user?.id} initialTimeZone={user?.timeZone} />
				</Panel>
			</section>
		</div>
	);
}
