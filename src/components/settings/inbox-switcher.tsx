"use client";

import { useRef, useState } from "react";
import { Check, ChevronDown, UsersRound } from "@/components/icons";
import { useDismissible } from "@/components/use-dismissible";
import { useLanguage } from "@/components/language-provider";
import { useSelectedMailbox, type MailboxOption } from "@/components/mailbox-provider";
import { ProgressiveAvatarImage } from "@/components/progressive-avatar-image";
import { getAccountInitial, getMailboxAddress, getMailboxName } from "@/components/mailbox-selector-utils";
import { Button, zLayer } from "@/design-system";
import { getAvatarColorStyle } from "@/lib/avatar-colors";
import { cn } from "@/lib/utils";

function InboxAvatar({ mailbox, compact = false }: { mailbox: MailboxOption; compact?: boolean }) {
	const name = getMailboxName(mailbox);
	const [failedId, setFailedId] = useState<string | null>(null);
	const sizeClass = compact ? "h-8 w-8" : "h-10 w-10";

	if (mailbox.hasAvatar && failedId !== mailbox.id) {
		return (
			<ProgressiveAvatarImage
				src={`/api/mailboxes/${mailbox.id}/avatar`}
				alt={name}
				className={cn(sizeClass, "shrink-0 rounded-full border border-line object-cover")}
				onError={() => setFailedId(mailbox.id)}
			/>
		);
	}

	return (
		<div
			className={cn(sizeClass, "flex shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-fill")}
			style={getAvatarColorStyle(getMailboxAddress(mailbox))}
			aria-hidden="true"
		>
			{getAccountInitial(name)}
		</div>
	);
}

function InboxLabel({ mailbox, compact = false }: { mailbox: MailboxOption; compact?: boolean }) {
	const { t } = useLanguage();
	return (
		<>
			<InboxAvatar mailbox={mailbox} compact={compact} />
			<div className="min-w-0 flex-1 text-left">
				<div className="flex items-center gap-1.5">
					<p className={cn("truncate text-sm font-semibold text-fg", compact && "leading-4")}>{getMailboxName(mailbox)}</p>
					{mailbox.type === "shared" && (
						<span title={t("account.sharedInbox")} aria-label={t("account.sharedInbox")} className="shrink-0 text-accent">
							<UsersRound className="h-3.5 w-3.5" />
						</span>
					)}
				</div>
				<p className="truncate text-xs font-normal text-fg-muted">{getMailboxAddress(mailbox)}</p>
			</div>
		</>
	);
}

export function InboxSwitcher({
	compact = false,
	placement = "bottom",
}: {
	compact?: boolean;
	placement?: "bottom" | "top";
} = {}) {
	const { t } = useLanguage();
	const { selectedMailbox, setSelectedMailbox, mailboxes } = useSelectedMailbox();
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	useDismissible(open, () => setOpen(false), ref);

	if (!selectedMailbox) return null;

	return (
		<div ref={ref} className="relative">
			<Button
				type="button"
				variant="outline"
				onClick={() => setOpen((value) => !value)}
				aria-expanded={open}
				aria-haspopup="listbox"
				aria-label={t("settings.account.switchInbox")}
				className={cn(
					"flex h-auto w-full items-center justify-start rounded-xl border-line bg-surface text-left font-normal hover:bg-surface-muted",
					compact ? "gap-2 px-2 py-2" : "gap-3 px-4 py-3",
				)}
			>
				<InboxLabel mailbox={selectedMailbox} compact={compact} />
				<ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-muted transition-transform", open && "rotate-180")} />
			</Button>
			{open && (
				<div
					role="listbox"
					className={cn(
						zLayer.select,
						"absolute left-0 right-0 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-floating",
						placement === "top" ? "bottom-full mb-2" : "top-full mt-2",
					)}
				>
					{mailboxes.map((mailbox) => {
						const selected = mailbox.id === selectedMailbox.id;
						return (
							<Button
								key={mailbox.id}
								type="button"
								variant="ghost"
								role="option"
								aria-selected={selected}
								onClick={() => {
									setSelectedMailbox(mailbox);
									setOpen(false);
								}}
								className="flex h-auto w-full items-center gap-3 rounded-lg px-3 py-2 text-left font-normal"
							>
								<InboxLabel mailbox={mailbox} compact={compact} />
								{selected && <Check className="h-4 w-4 shrink-0 text-accent" />}
							</Button>
						);
					})}
				</div>
			)}
		</div>
	);
}
