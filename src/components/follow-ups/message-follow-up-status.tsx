"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Check } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import type { MessageFollowUp } from "@/lib/follow-ups/types";
import { formatUserDate } from "@/lib/time/utils";
import { FollowUpMenu } from "./follow-up-menu";
import { clearMessageFollowUp, fetchMessageFollowUp, FOLLOW_UPS_CHANGED_EVENT, setMessageFollowUp } from "./follow-up-client-utils";

const DATE_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" };
const LINK_CLASS = "h-auto px-1 py-0 text-xs font-medium text-accent hover:bg-transparent hover:text-accent-strong hover:underline";

/** Reminder state of a sent message, with a way to set, move or remove it. */
export function MessageFollowUpStatus({ messageId }: { messageId: string }) {
	const { t } = useLanguage();
	const [followUp, setFollowUp] = useState<MessageFollowUp | null | undefined>(undefined);
	const [failed, setFailed] = useState(false);

	const latestRequest = useRef(0);

	const load = useCallback(() => {
		// Only the newest request may set state, so a slow response for another message is dropped.
		const request = ++latestRequest.current;
		void fetchMessageFollowUp(messageId)
			.then((next) => { if (request === latestRequest.current) setFollowUp(next); })
			.catch(() => { if (request === latestRequest.current) setFollowUp(null); });
	}, [messageId]);

	useEffect(() => {
		load();
		window.addEventListener(FOLLOW_UPS_CHANGED_EVENT, load);
		return () => window.removeEventListener(FOLLOW_UPS_CHANGED_EVENT, load);
	}, [load]);

	function run(action: Promise<void>) {
		setFailed(false);
		void action.catch(() => setFailed(true));
	}

	if (followUp === undefined) return null;
	const open = followUp?.status === "pending" || followUp?.status === "due";

	return (
		<p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
			{followUp?.status === "replied" ? (
				<>
					<Check className="h-3.5 w-3.5" aria-hidden />
					{t("followUp.replied")}
				</>
			) : open ? (
				<>
					<BellRing className="h-3.5 w-3.5 text-warning-accent" aria-hidden />
					{followUp.status === "due"
						? t("followUp.noReplyYet")
						: t("followUp.scheduledFor", { date: formatUserDate(followUp.dueAt, DATE_FORMAT) })}
					<FollowUpMenu
						trigger={<Button type="button" variant="ghost" size="sm" className={LINK_CLASS}>{t("followUp.change")}</Button>}
						onPick={(days) => run(setMessageFollowUp(messageId, days))}
						onClear={() => run(clearMessageFollowUp(messageId))}
					/>
				</>
			) : (
				<FollowUpMenu
					trigger={
						<Button type="button" variant="ghost" size="sm" className="h-auto px-1 py-0 text-xs text-fg-muted hover:bg-transparent hover:text-fg">
							<BellRing className="h-3.5 w-3.5" aria-hidden />
							{t("followUp.remindMe")}
						</Button>
					}
					onPick={(days) => run(setMessageFollowUp(messageId, days))}
				/>
			)}
			{failed && <span role="alert" className="text-danger-text">{t("followUp.failed")}</span>}
		</p>
	);
}
