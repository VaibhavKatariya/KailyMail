"use client";

import { Mail, X } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import { MessageUnsubscribeButton } from "./unsubscribe-button";

/**
 * Gmail-style notice pinned to the top of an open message that carries a
 * List-Unsubscribe header. Closing it hides the banner for that message; the
 * small inline unsubscribe button next to the sender takes its place.
 */
export function MailingListBanner({ messageId, onDismiss }: { messageId: string; onDismiss: () => void }) {
	const { t } = useLanguage();
	return (
		<div className="mx-4 mb-3 flex items-center gap-3 rounded-xl border border-line bg-surface-subtle px-4 py-2.5 text-sm text-fg-body sm:mx-0 sm:ml-[var(--reader-indent,30px)]">
			<Mail className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
			<span className="min-w-0 flex-1">{t("message.mailingListNotice")}</span>
			<MessageUnsubscribeButton messageId={messageId} variant="row" />
			<Button
				type="button"
				aria-label={t("navigation.close")}
				onClick={onDismiss}
				variant="round"
				size="round"
				className="text-fg-muted hover:text-fg"
			>
				<X className="h-4 w-4" aria-hidden="true" />
			</Button>
		</div>
	);
}
