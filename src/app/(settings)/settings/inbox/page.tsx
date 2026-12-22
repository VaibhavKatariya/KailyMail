"use client";

import { SettingsHeading, SettingsPageHeader } from "@/components/settings/settings-heading";
import { useLanguage } from "@/components/language-provider";
import { Panel, PanelSection } from "@/design-system";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { InboxThreadingSettings } from "@/components/settings/inbox-threading-settings";
import { RemoteContentSettings } from "@/components/settings/remote-content-settings";
import { RecipientAddressSettings } from "@/components/settings/recipient-address-settings";
import { ComposeDefaultsSettings } from "@/components/settings/compose-defaults-settings";
import { InboxReadingLayoutSettings } from "@/components/settings/inbox-reading-layout-settings";
import { InboxShortcutsSettings } from "@/components/settings/inbox-shortcuts-settings";
import { MailboxAutoReplyForm } from "@/components/settings/mailbox-auto-reply-form";
import { SpamFilterSettings } from "@/components/settings/spam-filter-settings";
import { TrashRetentionSettings } from "@/components/settings/trash-retention-settings";
import { PromotionsSettings } from "@/components/settings/promotions-settings";
import { PushNotificationSettings } from "@/components/settings/push-notification-settings";
import { SendAsSection } from "@/components/settings/send-as-settings";
import { BrowserNotificationSettings } from "@/components/settings/browser-notification-settings";

export default function SettingsInboxPage() {
	const { t } = useLanguage();
	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settings.nav.inbox")} />
			<div className="flex flex-col gap-6">
				<section className="space-y-3">
					<SettingsHeading title={t("settingsPage.inbox.experience")} description={t("settingsPage.inbox.experienceDescription")} />
					<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
						<PanelSection title={t("settingsPage.inbox.appearance")} description={t("settingsPage.inbox.appearanceDescription")}>
							<AppearanceSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.readingLayout")} description={t("settingsPage.inbox.readingLayoutDescription")}>
							<InboxReadingLayoutSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.threading")} description={t("settingsPage.inbox.threadingDescription")}>
							<InboxThreadingSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.addresses")} description={t("settingsPage.inbox.addressesDescription")}>
							<RecipientAddressSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.compose")} description={t("settingsPage.inbox.composeDescription")}>
							<ComposeDefaultsSettings />
						</PanelSection>
						<SendAsSection />
						<PanelSection title={t("settingsPage.inbox.shortcuts")} description={t("settingsPage.inbox.shortcutsDescription")}>
							<InboxShortcutsSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.notifications")} description={t("settingsPage.inbox.notificationsDescription")}>
							<BrowserNotificationSettings />
							<div className="mt-4">
								<PushNotificationSettings />
							</div>
						</PanelSection>
					</Panel>
				</section>
				<section className="space-y-3">
					<SettingsHeading title={t("settingsPage.inbox.handling")} description={t("settingsPage.inbox.handlingDescription")} />
					<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
						<PanelSection title={t("settingsPage.inbox.spamProtection")} description={t("settingsPage.inbox.spamProtectionDescription")}>
							<SpamFilterSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.promotions")} description={t("settingsPage.inbox.promotionsDescription")}>
							<PromotionsSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.remoteContent")} description={t("settingsPage.inbox.remoteContentDescription")}>
							<RemoteContentSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.cleanup")} description={t("settingsPage.inbox.cleanupDescription")}>
							<TrashRetentionSettings />
						</PanelSection>
						<PanelSection title={t("settingsPage.inbox.autoReply")} description={t("settingsPage.inbox.autoReplyDescription")}>
							<MailboxAutoReplyForm />
						</PanelSection>
					</Panel>
				</section>
			</div>
		</div>
	);
}
