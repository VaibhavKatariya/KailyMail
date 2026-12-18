"use client";

import { ChevronDown, ShieldAlert } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n/types";
import { getSenderWarning, type SenderWarningReason } from "./message-details-utils";
import { useMessageAuthentication } from "./use-message-authentication";
import type { SenderCheckBadgeProps, SenderCheckNoticeProps } from "./sender-check-types";

const reasonKeys: Record<SenderWarningReason, TranslationKey> = {
	authentication: "message.senderCheckAuthenticationFailed",
	senderName: "message.detailsSenderWarning",
	domain: "message.detailsDomainMismatch",
	replyTo: "message.detailsReplyToWarning",
};

/** Compact warning for a collapsed thread card. */
export function SenderCheckBadge({ message, className }: SenderCheckBadgeProps) {
	const { t } = useLanguage();
	const { authentication } = useMessageAuthentication(message.id, message.direction, false);
	const warning = getSenderWarning(message, authentication);
	if (!warning) return null;
	return (
		<span
			title={warning.reasons.map((reason) => t(reasonKeys[reason])).join(" ")}
			className={cn("mt-1 inline-flex items-center gap-1 rounded-full border border-warning-line bg-warning-tint px-2 py-0.5 text-xs font-medium text-warning", className)}
		>
			<ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
			{t("message.senderCheckShort")}
		</span>
	);
}

/** Keep the live region mounted so late authentication warnings are announced. */
export function SenderCheckNotice({
	message,
	detailsOpen = false,
	onViewDetails,
	announce = false,
	className,
}: SenderCheckNoticeProps) {
	const { t } = useLanguage();
	const { authentication } = useMessageAuthentication(message.id, message.direction, announce || detailsOpen);
	const warning = getSenderWarning(message, authentication);

	return (
		<div role={announce ? "status" : undefined} className={warning ? className : undefined}>
			{warning && (
				<Button
					type="button"
					variant="ghost"
					onClick={onViewDetails}
					aria-expanded={detailsOpen}
					aria-label={t("message.senderCheckTitle")}
					className={cn(
						"flex h-auto w-full items-center justify-start gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium whitespace-normal transition-colors",
						"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/40",
						detailsOpen
							? "border-warning-line bg-warning-tint text-warning hover:bg-warning-tint hover:text-warning"
							: "border-warning-line bg-warning-tint/70 text-warning hover:bg-warning-tint hover:text-warning",
					)}
				>
					<ShieldAlert className="h-4 w-4 shrink-0 text-warning-accent" aria-hidden="true" />
					<span className="min-w-0 flex-1 break-words">{t("message.senderCheckTitle")}</span>
					<ChevronDown
						aria-hidden="true"
						className={cn("h-4 w-4 shrink-0 transition-transform", detailsOpen && "rotate-180")}
					/>
				</Button>
			)}
		</div>
	);
}
