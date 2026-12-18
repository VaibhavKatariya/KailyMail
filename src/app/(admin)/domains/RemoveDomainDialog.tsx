"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import {
	Alert,
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	Field,
	Input,
	Select,
	Spinner,
} from "@/design-system";
import { DOMAIN_DELETION_DELAY_DAYS } from "@/lib/domains/deletion-utils";
import type { DomainDeletionPreview } from "@/lib/domains/deletion-types";
import { requestJson } from "./api";
import { defaultRemovalChoice, toRemovalChoices } from "./remove-domain-utils";
import type { RemoveDomainDialogProps } from "./types";

/** Asks what happens to each mailbox, then schedules the domain's removal. Mounted only while open. */
export default function RemoveDomainDialog({ domain, busy, onClose, onConfirm }: RemoveDomainDialogProps) {
	const { t } = useLanguage();
	const [picked, setPicked] = useState<Record<string, string>>({});
	const [typed, setTyped] = useState("");
	const preview = useQuery({
		queryKey: ["domain-deletion", domain.id],
		queryFn: () => requestJson<DomainDeletionPreview>(`/api/domains/${domain.id}/deletion`, "GET"),
		gcTime: 0,
	});
	const mailboxes = preview.data?.mailboxes ?? [];
	const valueOf = (mailbox: (typeof mailboxes)[number]) => picked[mailbox.id] ?? defaultRemovalChoice(mailbox);
	const complete = !!preview.data && mailboxes.every((mailbox) => valueOf(mailbox) !== "");
	const confirmed = typed.trim().toLowerCase() === domain.hostname.toLowerCase();

	return (
		<Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("domains.removeDomain")}</DialogTitle>
					<DialogDescription>{t("domains.removeScheduleDescription", { host: domain.hostname, days: DOMAIN_DELETION_DELAY_DAYS })}</DialogDescription>
				</DialogHeader>
				{preview.isLoading && <div className="flex items-center gap-2 text-sm text-fg-muted"><Spinner />{t("common.loading")}</div>}
				{preview.isError && <Alert tone="danger" role="alert">{preview.error.message}</Alert>}
				{mailboxes.map((mailbox) => (
					<div key={mailbox.id} className="space-y-1">
						<Field label={<span className="break-all font-mono text-xs">{mailbox.address}</span>} htmlFor={`remove-${mailbox.id}`}>
							<Select
								id={`remove-${mailbox.id}`}
								value={valueOf(mailbox)}
								onChange={(event) => setPicked((current) => ({ ...current, [mailbox.id]: event.target.value }))}
								placeholder={t("domains.removeChoose")}
							>
								{mailbox.targets.map((target) => (
									<option key={target.id} value={target.id}>{t("domains.removeMoveTo", { host: target.hostname })}</option>
								))}
								{!mailbox.isPrimaryMailbox && <option value="delete">{t("domains.removeDeleteMailbox")}</option>}
							</Select>
						</Field>
						{mailbox.isPrimaryMailbox && (
							<p className="text-xs text-fg-muted">
								{t(mailbox.targets.length > 0 ? "domains.removePrimaryMailbox" : "domains.removePrimaryBlocked")}
							</p>
						)}
						{mailbox.isLoginAddress && valueOf(mailbox) !== "" && (
							<p className="text-xs text-fg-muted">
								{t(valueOf(mailbox) === "delete" ? "domains.removeLoginDeleted" : "domains.removeLoginMoves")}
							</p>
						)}
					</div>
				))}
				{!!preview.data?.removedAliases.length && (
					<p className="break-all text-sm text-fg-muted">{t("domains.removeAliases", { aliases: preview.data.removedAliases.join(", ") })}</p>
				)}
				<Field label={t("domains.removeTypeHost", { host: domain.hostname })} htmlFor="remove-confirm">
					<Input id="remove-confirm" value={typed} autoComplete="off" className="font-mono" onChange={(event) => setTyped(event.target.value)} />
				</Field>
				<div className="flex flex-wrap justify-end gap-2">
					<Button type="button" variant="ghost" onClick={onClose} disabled={busy}>{t("common.cancel")}</Button>
					<Button
						type="button"
						variant="destructive"
						disabled={busy || !complete || !confirmed}
						onClick={() => onConfirm(toRemovalChoices(mailboxes, valueOf))}
					>
						{t("domains.removeSchedule")}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
