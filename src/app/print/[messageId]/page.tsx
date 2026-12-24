"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Printer } from "@/components/icons";
import { useBranding } from "@/components/branding-provider";
import { useLanguage } from "@/components/language-provider";
import { Button, Spinner } from "@/design-system";
import { EmailHtmlRenderer } from "@/components/messages/email-html-renderer";
import { PreviousMessage } from "@/components/previous-message";
import {
	fetchMessageDetail,
	formatAttachmentSize,
	getMessageBodyDisplay,
	getMessageHeaderParties,
	resolveInlineAttachmentUrls,
} from "@/app/(dashboard)/inbox/[messageId]/utils";
import { extractCloudAttachments } from "@/app/(dashboard)/inbox/[messageId]/cloud-attachment-utils";
import type { MessageAttachment, MessageDetailResponse } from "@/app/(dashboard)/inbox/[messageId]/types";
import { splitEmailAddressList } from "@/lib/email/address";
import { formatRecipientAddressList } from "@/lib/email/recipient-display";
import { formatUserDate } from "@/lib/time/utils";

const EMPTY_ATTACHMENTS: MessageAttachment[] = [];

export default function PrintMessagePage() {
	const params = useParams<{ messageId: string }>();
	return <PrintMessageContent key={params.messageId} messageId={params.messageId} />;
}

function PrintMessageContent({ messageId }: { messageId: string }) {
	const { t } = useLanguage();
	const { appName, iconUrl } = useBranding();
	const [data, setData] = useState<MessageDetailResponse | null>(null);
	const [loading, setLoading] = useState(true);
	const printedRef = useRef(false);

	useEffect(() => {
		let cancelled = false;

		async function load() {
			setLoading(true);
			try {
				const result = await fetchMessageDetail(messageId, true);
				if (!cancelled) setData(result);
			} catch {
				if (!cancelled) setData({ error: t("message.notFound") });
			} finally {
				if (!cancelled) setLoading(false);
			}
		}

		void load();
		return () => {
			cancelled = true;
		};
	}, [messageId, t]);

	const message = data?.message;
	const body = data?.body;
	const attachments = data?.attachments ?? EMPTY_ATTACHMENTS;
	const subject = message?.subject?.trim() || t("list.noSubject");

	useEffect(() => {
		if (!message) return;
		const previousTitle = document.title;
		document.title = subject;
		return () => {
			document.title = previousTitle;
		};
	}, [message, subject]);

	useEffect(() => {
		if (loading || !message || printedRef.current) return;
		printedRef.current = true;
		let innerFrame = 0;
		const timeout = window.setTimeout(() => {
			innerFrame = window.requestAnimationFrame(() => {
				window.print();
			});
		}, 250);
		return () => {
			window.clearTimeout(timeout);
			if (innerFrame) window.cancelAnimationFrame(innerFrame);
		};
	}, [loading, message]);

	const headerParties = message ? getMessageHeaderParties(message) : null;
	const fromName = headerParties?.fromName ?? "";
	const fromAddress = headerParties?.fromAddress ?? "";

	const bodyDisplay = useMemo(
		() => getMessageBodyDisplay(body?.textBody, body?.htmlBody, message?.snippet),
		[body?.textBody, body?.htmlBody, message?.snippet],
	);
	const htmlBody = useMemo(
		() => resolveInlineAttachmentUrls(bodyDisplay.htmlBody, message?.id ?? "", attachments),
		[attachments, bodyDisplay.htmlBody, message?.id],
	);
	const quotedHtml = useMemo(
		() => resolveInlineAttachmentUrls(bodyDisplay.quotedHtml, message?.id ?? "", attachments),
		[attachments, bodyDisplay.quotedHtml, message?.id],
	);
	const cloudAttachmentResult = useMemo(
		() => extractCloudAttachments(bodyDisplay.latestContent),
		[bodyDisplay.latestContent],
	);

	if (loading) {
		return (
			<main className="print-sheet flex min-h-screen items-center justify-center bg-surface p-8 text-fg">
				<div className="flex items-center gap-2 text-sm text-fg-muted">
					<Spinner />
					<span>{t("common.loading")}</span>
				</div>
			</main>
		);
	}

	if (!message) {
		return (
			<main className="print-sheet flex min-h-screen items-center justify-center bg-surface p-8 text-fg">
				<p className="text-sm text-fg-muted">{data?.error ?? t("message.notFound")}</p>
			</main>
		);
	}

	const toList = formatRecipientAddressList(message.toAddr, "full");
	const ccList = splitEmailAddressList(message.ccAddr).length > 0
		? formatRecipientAddressList(message.ccAddr, "full")
		: "";
	const bccList = splitEmailAddressList(message.bccAddr).length > 0
		? formatRecipientAddressList(message.bccAddr, "full")
		: "";
	const replyToList = splitEmailAddressList(message.replyTo).length > 0
		? formatRecipientAddressList(message.replyTo, "full")
		: "";
	const formattedDate = formatUserDate(message.createdAt, {
		weekday: "short",
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});

	return (
		<main className="print-sheet min-h-screen bg-surface text-fg">
			<div className="mx-auto max-w-3xl px-6 py-6 sm:px-10 sm:py-8">
				<header className="flex items-center justify-between gap-4 border-b border-line pb-4">
					<div className="flex items-center gap-2.5">
						<img src={iconUrl} alt="" className="h-7 w-7 rounded-md object-contain" />
						<span className="text-lg font-semibold tracking-tight text-fg">{appName}</span>
					</div>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="print:hidden"
						onClick={() => window.print()}
					>
						<Printer className="h-4 w-4" />
						{t("message.print")}
					</Button>
				</header>

				<article className="py-5">
					<h1 className="text-xl font-semibold tracking-tight text-fg">
						{subject}
					</h1>

					<div className="mt-4 border-y border-line py-3 text-sm">
						<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
							<div className="min-w-0 break-words">
								<span className="font-semibold text-fg">{fromName}</span>
								{fromAddress && fromAddress !== fromName && (
									<span className="ml-1.5 text-fg-muted">&lt;{fromAddress}&gt;</span>
								)}
							</div>
							<time className="shrink-0 text-xs text-fg-muted" dateTime={message.createdAt}>
								{formattedDate}
							</time>
						</div>

						<dl className="mt-2 space-y-1 text-xs text-fg-muted">
							{toList && (
								<div className="flex gap-2">
									<dt className="shrink-0 font-medium text-fg-body">{t("source.to")}:</dt>
									<dd className="min-w-0 break-words">{toList}</dd>
								</div>
							)}
							{ccList && (
								<div className="flex gap-2">
									<dt className="shrink-0 font-medium text-fg-body">{t("message.cc")}:</dt>
									<dd className="min-w-0 break-words">{ccList}</dd>
								</div>
							)}
							{bccList && (
								<div className="flex gap-2">
									<dt className="shrink-0 font-medium text-fg-body">{t("message.bcc")}:</dt>
									<dd className="min-w-0 break-words">{bccList}</dd>
								</div>
							)}
							{replyToList && (
								<div className="flex gap-2">
									<dt className="shrink-0 font-medium text-fg-body">{t("message.detailsReplyTo")}:</dt>
									<dd className="min-w-0 break-words">{replyToList}</dd>
								</div>
							)}
						</dl>
					</div>

					<div className="mt-5 text-sm leading-relaxed text-fg">
						{htmlBody ? (
							<EmailHtmlRenderer html={htmlBody} preserveLeadingQuote />
						) : (
							<pre className="whitespace-pre-wrap break-words text-sm leading-relaxed text-fg">
								{cloudAttachmentResult.content}
							</pre>
						)}
						{quotedHtml && (
							<div className="mt-6 border-t border-line pt-4">
								<EmailHtmlRenderer html={quotedHtml} preserveLeadingQuote />
							</div>
						)}
						{bodyDisplay.quotedContent.map((quotedContent) => (
							<PreviousMessage
								key={`${quotedContent.dateLine}-${quotedContent.content.slice(0, 24)}`}
								message={quotedContent}
							/>
						))}
					</div>

					{attachments.length > 0 && (
						<section className="mt-6 border-t border-line pt-4">
							<h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
								{t("message.attachments", { count: attachments.length })}
							</h2>
							<ul className="space-y-1 text-xs text-fg-body">
								{attachments.map((attachment) => (
									<li key={attachment.id} className="flex items-baseline justify-between gap-4">
										<span className="truncate font-medium text-fg">{attachment.filename}</span>
										<span className="shrink-0 text-fg-muted">{formatAttachmentSize(attachment.size)}</span>
									</li>
								))}
							</ul>
						</section>
					)}
				</article>
			</div>
		</main>
	);
}
