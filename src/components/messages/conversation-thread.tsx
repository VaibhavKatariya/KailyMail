"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatUserDate } from "@/lib/time/utils";
import { ChevronsUpDown, Paperclip } from "@/components/icons";
import { ContactAvatar } from "@/components/contacts/contact-avatar";
import { QuotedEmailToggle } from "@/components/messages/quoted-email-toggle";
import { runSingleMessageAction } from "@/components/message-actions/utils";
import { EmailHtmlRenderer } from "./email-html-renderer";
import { useRemoteContent } from "./use-remote-content";
import { getMessageBodyDisplay, resolveInlineAttachmentUrls } from "@/app/(dashboard)/inbox/[messageId]/utils";

import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";
import type { ConversationMessageCardProps, ConversationThreadProps } from "./conversation-thread-types";
import { ThreadMessageActions } from "./thread-message-actions";
import { MessageDetailsPopover } from "./message-details-panel";
import { SenderCheckBadge, SenderCheckNotice } from "./sender-check-notice";
import { MessageOpenStatus } from "./message-open-status";
import { MessageFollowUpStatus } from "@/components/follow-ups/message-follow-up-status";
import {
	getConversationRecipients,
	getConversationSender,
	getConversationSenderEmail,
	partitionThread,
} from "./conversation-thread-utils";
import clsx from "clsx";

import { Button, Skeleton } from "@/design-system";
import { useDeferredConversationBody } from "./use-deferred-conversation-body";
import { useMessageListVisibility } from "./message-list-visibility";
import { useAssistantOpen } from "../agent/assistant-open-state";

/**
 * The other messages in a conversation, ordered oldest to newest and collapsed
 * until opened. Readers can also expand the full visible portion at once.
 */
export function ConversationThread({
	currentMessageId,
	position,
	messages,
	mailboxId,
	currentAccountName,
	ownAddress,
	ownAddresses,
	latestMessagesFirst,
	expandedAll,
	onExpandedAllChange,
	showFullRecipientAddresses = false,
}: ConversationThreadProps) {
	const { t } = useLanguage();
	const slice = partitionThread(messages, currentMessageId, position, latestMessagesFirst);
	const revealTarget = useRef<string | null>(null);

	// A note chip can point at an email hidden inside the collapsed middle.
	useEffect(() => {
		function reveal(event: Event) {
			const id = (event as CustomEvent<string>).detail;
			if (expandedAll) return;
			const hidden = partitionThread(messages, currentMessageId, position, latestMessagesFirst).slice(1, -1);
			if (!hidden.some((message) => message.id === id)) return;
			revealTarget.current = id;
			onExpandedAllChange(true);
		}
		window.addEventListener("kailymail:reveal-message", reveal);
		return () => window.removeEventListener("kailymail:reveal-message", reveal);
	}, [expandedAll, messages, currentMessageId, position, latestMessagesFirst, onExpandedAllChange]);

	useEffect(() => {
		if (!expandedAll || revealTarget.current === null) return;
		const id = revealTarget.current;
		revealTarget.current = null;
		document.querySelector(`[data-message-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
	}, [expandedAll]);

	if (slice.length === 0) return null;
	const firstMessage = slice[0];
	const lastMessage = slice.at(-1)!;
	const middleMessages = slice.slice(1, -1);
	const collapsed = !expandedAll && middleMessages.length > 0;
	const collapsedLabel = t(position === "before" ? "thread.messagesCollapsed.older" : "thread.messagesCollapsed.newer", { count: middleMessages.length });

	return (
		<section
			aria-label={position === "before" ? t("thread.earlier") : t("thread.later")}
			className={cn(position === (latestMessagesFirst ? "before" : "after") ? "pb-6" : "")}
		>
			<ol className={cn(!collapsed && "divide-y divide-line-subtle", latestMessagesFirst ? "border-y" : "border-t", "border-line-subtle")}>
				<li className={"border-t-0"}>
					<ConversationMessageCard
						message={firstMessage}
						mailboxId={mailboxId}
						currentAccountName={currentAccountName}
						ownAddress={ownAddress}
						ownAddresses={ownAddresses}
						showFullRecipientAddresses={showFullRecipientAddresses}
					/>
				</li>
				{collapsed ? (
					<li className="flex items-center justify-center gap-1 py-2 text-center border-y border-line-subtle h-px my-4">
						<span className="bg-surface px-6 flex flex-row items-center gap-2">
							<span className="text-sm font-medium text-fg-secondary">{collapsedLabel}</span>
							<Button
								type="button"
								onClick={() => onExpandedAllChange(true)}
								aria-label={t("thread.expand", { label: collapsedLabel })}
								title={t("thread.expand", { label: collapsedLabel })}
								variant="round"
								size="round"
								className="text-fg-muted hover:text-fg"
							>
								<ChevronsUpDown className="h-4 w-4" />
							</Button>
						</span>
					</li>
				) : (
					middleMessages.map((message) => (
						<li key={message.id}>
							<ConversationMessageCard
								message={message}
								mailboxId={mailboxId}
								currentAccountName={currentAccountName}
								ownAddress={ownAddress}
								ownAddresses={ownAddresses}
								showFullRecipientAddresses={showFullRecipientAddresses}
							/>
						</li>
					))
				)}
				{lastMessage.id !== firstMessage.id && (
					<li>
						<ConversationMessageCard
							message={lastMessage}
							mailboxId={mailboxId}
							currentAccountName={currentAccountName}
							ownAddress={ownAddress}
							ownAddresses={ownAddresses}
							showFullRecipientAddresses={showFullRecipientAddresses}
						/>
					</li>
				)}
			</ol>
		</section>
	);
}

export function ConversationMessageCard({
	message,
	mailboxId,
	currentAccountName,
	ownAddress,
	ownAddresses,
	defaultExpanded = false,
	showFullRecipientAddresses = false,
}: ConversationMessageCardProps) {
	const { t } = useLanguage();
	const [locallyExpanded, setLocallyExpanded] = useState(defaultExpanded);
	const [locallyRead, setLocallyRead] = useState(message.read);
	const [detailsOpen, setDetailsOpen] = useState(false);
	const expanded = locallyExpanded;
	const deferredBody = useDeferredConversationBody(message, expanded);
	const sender = getConversationSender(message, currentAccountName);
	const senderEmail = getConversationSenderEmail(message);
	const remote = useRemoteContent(expanded ? senderEmail : undefined, message.status === "spam", expanded);
	const recipients = getConversationRecipients(message, showFullRecipientAddresses ? "full" : "address");
	// const href = `${getMessageBackHref(message.direction, message.status)}/${message.id}`;
	const outbound = message.direction === "outbound";
	const attachments = message.attachments.filter((attachment) => attachment.disposition === "attachment");
	const { visible: messageListVisible } = useMessageListVisibility();
	const isAssistantOpen = useAssistantOpen();
	const isAnyPanelVisible = messageListVisible || isAssistantOpen;

	const [prevRead, setPrevRead] = useState(message.read);
	if (message.read !== prevRead) {
		setPrevRead(message.read);
		setLocallyRead(message.read);
	}

	// A note chip can point at this email while the card is collapsed.
	useEffect(() => {
		function reveal(event: Event) {
			if ((event as CustomEvent<string>).detail === message.id) setLocallyExpanded(true);
		}
		window.addEventListener("kailymail:reveal-message", reveal);
		return () => window.removeEventListener("kailymail:reveal-message", reveal);
	}, [message.id]);

	const body = useMemo(() => {
		if (!expanded) return null;
		if (!deferredBody.value) return null;
		const display = getMessageBodyDisplay(deferredBody.value.textBody, deferredBody.value.htmlBody, message.snippet);
		return {
			html: resolveInlineAttachmentUrls(display.htmlBody, message.id, message.attachments),
			text: display.latestContent,
			quotedHtml: resolveInlineAttachmentUrls(display.quotedHtml, message.id, message.attachments),
		};
	}, [expanded, message.id, message.snippet, message.attachments, deferredBody.value]);


	return (
		<article data-message-id={message.id} className={cn("bg-surface transition-colors px-3 sm:pl-0 sm:pr-6", !expanded && "hover:bg-canvas-hover")}>
			<div className="w-full">
				<div className="flex w-full items-start gap-x-3 py-3 sm:pl-[78px]">
					{/* A div, because a button cannot contain the details chevron. */}
					<div
						role="button"
						tabIndex={0}
						onKeyDown={(event) => {
							if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
							event.preventDefault();
							event.currentTarget.click();
						}}
						onClick={() => {
							const shouldExpand = !locallyExpanded;
							setLocallyExpanded(shouldExpand);
							if (!shouldExpand || locallyRead) return;
							setLocallyRead(true);
							void runSingleMessageAction(message.id, "read", { undo: false }).catch(() => setLocallyRead(false));
						}}
						aria-expanded={expanded}
						className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
					>
						<ContactAvatar
							mailboxId={mailboxId}
							address={message.fromAddr}
							name={sender}
							hasManagedAvatar={message.fromContactHasAvatar}
							managedAvatarUrl={outbound && mailboxId ? `/api/mailboxes/${mailboxId}/avatar` : undefined}
							className={cn("sm:-ml-12", expanded && "mt-1")}
						/>
						<span className="min-w-0 flex-1">
							<div className="flex flex-col">
								<span className={cn("truncate text-sm font-semibold mt-1 text-fg")}>
									{sender}
									{expanded && <span className="hidden sm:inline text-xs ml-1 text-fg-muted font-normal">&lt;{senderEmail}&gt;</span>}
								</span>
								{expanded && (
									<span className="flex min-w-0 items-center gap-1 text-xs font-normal text-fg-muted">
										{recipients && <span className="truncate">{t("thread.to", { recipients })}</span>}
										<MessageDetailsPopover message={message} open={detailsOpen} onOpenChange={setDetailsOpen} />
									</span>
								)}
							</div>
							{!expanded && (
								<span className={clsx(!locallyRead ? "font-semibold text-fg" : "text-fg-muted", "block truncate text-sm")}>{message.snippet || t("thread.noPreview")}</span>
							)}
							<span className={clsx("flex items-center gap-2 text-xs sm:hidden", locallyRead ? "font-normal text-fg-muted" : "font-semibold text-fg-body")}>
								{attachments.length > 0 && <Paperclip className="h-3.5 w-3.5" aria-label={t("thread.attachmentCount", { count: attachments.length })} />}
								{formatUserDate(message.createdAt, { month: "short", day: "2-digit", year: "numeric" })}
							</span>
							{!expanded && <SenderCheckBadge message={message} />}
						</span>
					</div>
					<span className={clsx(!locallyRead ? "font-semibold" : "", "shrink-0 items-center gap-2 text-xs mr-2 mt-2", "hidden sm:flex")}>
						{attachments.length > 0 && <Paperclip className="h-3.5 w-3.5" aria-label={t("thread.attachmentCount", { count: attachments.length })} />}
						{formatUserDate(message.createdAt, { month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
					</span>
					<ThreadMessageActions
						message={message}
						mailboxId={mailboxId}
						ownAddress={ownAddress}
						ownAddresses={ownAddresses}
						starOnly={!expanded}
					/>
				</div>
				{expanded && (
					<SenderCheckNotice
						message={message}
						detailsOpen={detailsOpen}
						onViewDetails={() => setDetailsOpen((open) => !open)}
						className="mb-3 sm:ml-[var(--reader-indent,30px)]"
					/>
				)}
				{expanded && !body && (
					<div className="px-4 py-3" aria-busy={!deferredBody.failed}>
						{deferredBody.failed ? (
							<Button type="button" variant="outline" size="sm" onClick={deferredBody.retry}>{t("webhooks.retry")}</Button>
						) : <Skeleton className="h-4 w-full" aria-label={t("common.loading")} />}
					</div>
				)}
				{expanded && body && (
					<div className="pb-4 pt-2 sm:pl-[var(--reader-indent,30px)]">
						{outbound && <MessageOpenStatus messageId={message.id} />}
						{outbound && message.status !== "draft" && <MessageFollowUpStatus messageId={message.id} />}
						{body.html ? (
							<EmailHtmlRenderer html={body.html} autoAllowRemote={remote.autoAllow} onAllowRemote={remote.allowSender} />
						) : (
							<pre className="whitespace-pre-wrap font-sans text-sm text-fg">{body.text}</pre>
						)}
						{body.quotedHtml && <QuotedEmailToggle html={body.quotedHtml} autoAllowRemote={remote.autoAllow} onAllowRemote={remote.allowSender} />}
						{attachments.length > 0 && (
							<ul className="mt-4 flex flex-wrap gap-2">
								{attachments.map((attachment) => (
									<li key={attachment.id}>
										<a
											href={`/api/messages/${message.id}/attachments/${attachment.id}`}
											className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs text-fg-body hover:bg-canvas-hover"
										>
											<Paperclip className="h-3 w-3" />
											<span className="max-w-48 truncate">{attachment.filename}</span>
										</a>
									</li>
								))}
							</ul>
						)}
					</div>
				)}
			</div>
		</article>
	);
}
