"use client";

import Link from "next/link";
import { Mail, X } from "@/components/icons";
import { IconButton, zLayer } from "@/design-system";
import { getEmailDisplayName } from "@/lib/email/address";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";
import type { NewMessagePopupProps } from "./new-message-popup-types";

export function NewMessagePopup({
	notification,
	onDismiss,
}: NewMessagePopupProps) {
	const { t } = useLanguage();
	return (
		<div className={cn("fixed right-5 top-5 w-[min(380px,calc(100vw-40px))] rounded-xl border border-line bg-surface p-4 shadow-floating", zLayer.tooltip)}>
			<div className="flex items-start gap-3">
				<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface-subtle text-fg">
					<Mail className="h-5 w-5" />
				</div>
				<Link
					href={`/inbox/${notification.messageId}`}
					onClick={onDismiss}
					className="min-w-0 flex-1"
				>
					<p className="text-sm font-semibold text-fg">
						{t("notification.newEmail")}
					</p>
					<p className="mt-0.5 truncate text-sm text-fg-body">
						{notification.subject || t("list.noSubject")}
					</p>
					<p className="mt-1 truncate text-xs text-fg-muted">
						{/* In-app popup keeps the short name; OS notifications add the real address. */}
						{t("notification.from", { sender: notification.fromName ?? getEmailDisplayName(notification.from) })}
					</p>
				</Link>
				<IconButton
					onClick={onDismiss}
					aria-label={t("notification.dismiss")}
					className="p-1 text-fg-muted hover:text-fg"
				>
					<X className="h-4 w-4" />
				</IconButton>
			</div>
		</div>
	);
}
