"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, zLayer } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { formatUserDate } from "@/lib/time/utils";
import { useDialogFocus } from "@/components/use-dialog-focus";
import { htmlToPlainText } from "@/components/compose/rich-text-utils";
import { cn } from "@/lib/utils";
import type { SendReviewProps } from "./send-review-types";

export function SendReview({ approvalId, snapshot, unfamiliarRecipients: provided, onClose, onSent }: SendReviewProps) {
	const { t } = useLanguage();
	const [fetched, setFetched] = useState<string[]>([]);
	const unfamiliarRecipients = provided ?? fetched;
	useEffect(() => {
		if (provided) return;
		// Callers that only hold the snapshot still get the "never written to" warning.
		void authFetch(`/api/agent/approvals/${approvalId}`).then(async (response) => {
			const data = await response.json() as { unfamiliarRecipients?: string[] };
			if (response.ok) setFetched(data.unfamiliarRecipients ?? []);
		}).catch(() => undefined);
	}, [approvalId, provided]);
	const [busy, setBusy] = useState(false);
	const dialogRef = useRef<HTMLDivElement>(null);
	const cancelRef = useRef<HTMLButtonElement>(null);
	// Start on Cancel (or the dialog itself), never on the irreversible Confirm.
	useDialogFocus(dialogRef, onClose ? cancelRef : dialogRef);
	const [error, setError] = useState<string | null>(null);
	async function confirm() {
		setBusy(true);
		setError(null);
		try {
			const response = await authFetch(`/api/agent/approvals/${approvalId}/confirm`, { method: "POST" });
			const result = await response.json() as { status?: string; messageId?: string; error?: string };
			if (!response.ok || result.status !== "sent" || !result.messageId) throw new Error(result.error || t("agent.review.deliveryNeedsReview"));
			window.dispatchEvent(new Event("kailymail:messages-changed"));
			onSent?.(result.messageId);
		} catch (cause) { setError(cause instanceof Error ? cause.message : t("agent.review.couldNotSend")); }
		finally { setBusy(false); }
	}
	return (
		<div
			ref={dialogRef}
			tabIndex={-1}
			onKeyDown={(event) => {
				if (event.key === "Escape" && onClose && !busy) {
					event.stopPropagation();
					onClose();
				}
			}}
			className={cn("fixed inset-0 flex outline-none items-center justify-center bg-black/60 p-4", zLayer.menuRaised)}
			role="dialog"
			aria-modal="true"
			aria-label={t("agent.review.dialog")}
		>
			<div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-6 text-fg shadow-floating">
				<h2 className="text-lg font-semibold tracking-tight">{snapshot.scheduledAt ? t("agent.review.reviewSchedule") : t("agent.review.reviewSend")}</h2>
				<p className="mt-1 text-sm text-fg-muted">{snapshot.scheduledAt ? t("agent.review.confirmScheduled") : t("agent.review.confirmDelivered")}</p>
				<Alert tone="warning" className="mt-3 px-3 py-2">{t("agent.review.aiWritten")}</Alert>
				{unfamiliarRecipients.length > 0 && (
					<Alert tone="danger" role="alert" className="mt-2 px-3 py-2">
						{t("agent.review.unfamiliarRecipients", { list: unfamiliarRecipients.join(", ") })}
					</Alert>
				)}
				<dl className="mt-4 grid grid-cols-[5rem_1fr] gap-2 text-sm break-words">
					<dt className="text-fg-muted">{t("agent.review.from")}</dt><dd>{snapshot.from}</dd>
					<dt className="text-fg-muted">{t("agent.review.to")}</dt><dd>{snapshot.to}</dd>
					{snapshot.cc && <><dt className="text-fg-muted">{t("agent.review.cc")}</dt><dd>{snapshot.cc}</dd></>}
					{snapshot.bcc && <><dt className="text-fg-muted">{t("agent.review.bcc")}</dt><dd>{snapshot.bcc}</dd></>}
					<dt className="text-fg-muted">{t("agent.review.subject")}</dt><dd>{snapshot.subject}</dd>
					{snapshot.scheduledAt && <><dt className="text-fg-muted">{t("agent.review.sendAt")}</dt><dd>{formatUserDate(snapshot.scheduledAt, { dateStyle: "medium", timeStyle: "short" })}</dd></>}
				</dl>
				<pre className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface-subtle p-3 text-sm text-fg-body">{snapshot.text || htmlToPlainText(snapshot.html || "")}</pre>
				{snapshot.attachments.length > 0 && <p className="mt-3 text-sm text-fg-body">{t("agent.review.attachments", { list: snapshot.attachments.map((item) => `${item.filename} (${Math.max(1, Math.round(item.size / 1024))} KB)`).join(", ") })}</p>}
				{error && <p role="alert" className="mt-3 text-sm text-danger-text">{error}</p>}
				<div className="mt-5 flex justify-end gap-3">
					{onClose && <Button ref={cancelRef} type="button" variant="outline" onClick={onClose} disabled={busy}>{t("common.cancel")}</Button>}
					<Button type="button" onClick={() => void confirm()} disabled={busy}>
						{busy ? snapshot.scheduledAt ? t("agent.review.scheduling") : t("agent.review.sending") : snapshot.scheduledAt ? t("agent.review.confirmSchedule") : t("agent.review.confirmSend")}
					</Button>
				</div>
			</div>
		</div>
	);
}
