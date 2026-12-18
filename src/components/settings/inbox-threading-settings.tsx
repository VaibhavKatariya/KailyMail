"use client";

import { useLanguage } from "@/components/language-provider";
import { InfoRow, Switch } from "@/design-system";
import { useConversationView } from "@/components/messages/use-conversation-view";
import { useLatestMessagesFirst } from "@/components/messages/use-latest-messages-first";

export function InboxThreadingSettings() {
	const { t } = useLanguage();
	const [conversationView, setConversationView] = useConversationView();
	const [latestMessagesFirst, setLatestMessagesFirst] = useLatestMessagesFirst();

	return (
		<div className="space-y-3">
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.threading.groupTitle")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("settings.threading.groupDescription")}
						</span>
					</span>
					<Switch checked={conversationView} onCheckedChange={setConversationView} />
				</label>
			</InfoRow>
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.threading.latestTitle")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("settings.threading.latestDescription")}
						</span>
					</span>
					<Switch checked={latestMessagesFirst} onCheckedChange={setLatestMessagesFirst} />
				</label>
			</InfoRow>
		</div>
	);
}
