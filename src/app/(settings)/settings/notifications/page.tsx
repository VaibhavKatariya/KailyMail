"use client";

import { useLanguage } from "@/components/language-provider";
import { BrowserNotificationSettings } from "@/components/settings/browser-notification-settings";
import { PushNotificationSettings } from "@/components/settings/push-notification-settings";
import { SettingsPageHeader } from "@/components/settings/settings-heading";
import { useIsSettingVisible } from "@/components/settings/settings-modal-context";
import { Panel } from "@/design-system";

export default function SettingsNotificationsPage() {
	const { t } = useLanguage();
	const showNotifications = useIsSettingVisible("notifications");

	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settingsPage.inbox.notifications")} />
			<div className="flex flex-col gap-6">
				{showNotifications && (
					<Panel radius="2xl" className="border-0">
						<div id="notifications" className="scroll-mt-20 space-y-6">
							<BrowserNotificationSettings />
							<PushNotificationSettings />
						</div>
					</Panel>
				)}
			</div>
		</div>
	);
}
