"use client";

import { SettingsHeading, SettingsPageHeader } from "@/components/settings/settings-heading";
import { useIsSettingVisible } from "@/components/settings/settings-modal-context";
import { useLanguage } from "@/components/language-provider";
import { Panel, PanelSection } from "@/design-system";
import { RemoteContentSettings } from "@/components/settings/remote-content-settings";
import { RecipientAddressSettings } from "@/components/settings/recipient-address-settings";
import { ComposeDefaultsSettings } from "@/components/settings/compose-defaults-settings";
import { InboxShortcutsSettings } from "@/components/settings/inbox-shortcuts-settings";
import { MailboxAutoReplyForm } from "@/components/settings/mailbox-auto-reply-form";
import { SpamFilterSettings } from "@/components/settings/spam-filter-settings";
import { TrashRetentionSettings } from "@/components/settings/trash-retention-settings";
import { PromotionsSettings } from "@/components/settings/promotions-settings";
import { SendAsSection } from "@/components/settings/send-as-settings";

export default function SettingsInboxPage() {
	const { t } = useLanguage();
	const showAddresses = useIsSettingVisible("addresses");
	const showShortcuts = useIsSettingVisible("shortcuts");
	const showRemoteContent = useIsSettingVisible("remote-content");
	const showCleanup = useIsSettingVisible("cleanup");
	const showAutoReply = useIsSettingVisible("auto-reply");
	const showGeneral =
		showAddresses ||
		showShortcuts ||
		showRemoteContent ||
		showCleanup ||
		showAutoReply;

	const showCompose = useIsSettingVisible("compose");
	const showSendAs = useIsSettingVisible("send-as");
	const showComposeGroup = showCompose || showSendAs;

	const showSpamProtection = useIsSettingVisible("spam-protection");
	const showPromotions = useIsSettingVisible("promotions");
	const showSpamGroup = showSpamProtection || showPromotions;

	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settings.nav.inbox")} />
			<div className="flex flex-col gap-6">
				{showGeneral && (
					<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
						{showAddresses && (
							<PanelSection id="addresses" className="scroll-mt-20" title={t("settingsPage.inbox.addresses")} description={t("settingsPage.inbox.addressesDescription")}>
								<RecipientAddressSettings />
							</PanelSection>
						)}
						{showShortcuts && (
							<PanelSection id="shortcuts" className="scroll-mt-20" title={t("settingsPage.inbox.shortcuts")} description={t("settingsPage.inbox.shortcutsDescription")}>
								<InboxShortcutsSettings />
							</PanelSection>
						)}
						{showRemoteContent && (
							<PanelSection id="remote-content" className="scroll-mt-20" title={t("settingsPage.inbox.remoteContent")} description={t("settingsPage.inbox.remoteContentDescription")}>
								<RemoteContentSettings />
							</PanelSection>
						)}
						{showCleanup && (
							<PanelSection id="cleanup" className="scroll-mt-20" title={t("settingsPage.inbox.cleanup")} description={t("settingsPage.inbox.cleanupDescription")}>
								<TrashRetentionSettings />
							</PanelSection>
						)}
						{showAutoReply && (
							<PanelSection id="auto-reply" className="scroll-mt-20" title={t("settingsPage.inbox.autoReply")} description={t("settingsPage.inbox.autoReplyDescription")}>
								<MailboxAutoReplyForm />
							</PanelSection>
						)}
					</Panel>
				)}
				{showComposeGroup && (
					<section className="space-y-3">
						<SettingsHeading title={t("settingsPage.inbox.compose")} description={t("settingsPage.inbox.composeDescription")} />
						<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
							{showCompose && (
								<div id="compose" className="scroll-mt-20 py-5 first:pt-0 last:pb-0">
									<ComposeDefaultsSettings />
								</div>
							)}
							{showSendAs && (
								<div id="send-as" className="scroll-mt-20">
									<SendAsSection />
								</div>
							)}
						</Panel>
					</section>
				)}
				{showSpamGroup && (
					<section className="space-y-3">
						<SettingsHeading title={t("settingsPage.inbox.spamProtection")} description={t("settingsPage.inbox.spamProtectionDescription")} />
						<Panel radius="2xl" className="divide-y divide-line-subtle border-0">
							{showSpamProtection && (
								<div id="spam-protection" className="scroll-mt-20 py-5 first:pt-0 last:pb-0">
									<SpamFilterSettings />
								</div>
							)}
							{showPromotions && (
								<PanelSection id="promotions" className="scroll-mt-20" title={t("settingsPage.inbox.promotions")} description={t("settingsPage.inbox.promotionsDescription")}>
									<PromotionsSettings />
								</PanelSection>
							)}
						</Panel>
					</section>
				)}
			</div>
		</div>
	);
}
