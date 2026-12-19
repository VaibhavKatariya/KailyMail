"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Label, Select } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { ACCOUNT_RESTORE_DAYS } from "@/lib/accounts/deletion-utils";
import type { DeleteAccountsDialogProps } from "./accounts-table-types";

export function DeleteAccountsDialog({ open, onOpenChange, accounts, candidates, onDeleted }: DeleteAccountsDialogProps) {
	const { t } = useLanguage();
	const [transferToId, setTransferToId] = useState("");
	const [deleting, setDeleting] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const doomed = new Set(accounts.map((account) => account.id));
	const recipients = candidates.filter((account) => !doomed.has(account.id) && !account.disabled && !account.deletedAt);

	async function confirm() {
		setDeleting(true);
		setMessage(null);
		try {
			const response = await authFetch("/api/accounts", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ids: accounts.map((account) => account.id), transferToId: transferToId || null }),
			});
			const data = (await response.json()) as { error?: string };
			if (!response.ok) throw new Error(data.error ?? t("accounts.deleteFailed"));
			setTransferToId("");
			onDeleted();
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("accounts.deleteFailed"));
		} finally {
			setDeleting(false);
		}
	}

	return <Dialog open={open} onOpenChange={(next) => { if (!deleting) { setMessage(null); onOpenChange(next); } }}>
		<DialogContent className="w-[min(520px,calc(100vw-32px))]">
			<DialogHeader><DialogTitle>{t("accounts.deleteTitle", { count: accounts.length })}</DialogTitle><DialogDescription>{t("accounts.deleteDescription", { days: ACCOUNT_RESTORE_DAYS })}</DialogDescription></DialogHeader>
			<ul className="space-y-1 text-sm text-fg-body">{accounts.map((account) => <li key={account.id} className="truncate">{account.name} <span className="font-mono text-xs text-fg-muted">{account.email}</span></li>)}</ul>
			<div className="flex flex-col gap-2"><Label htmlFor="transfer-account">{t("accounts.transferLabel")}</Label>
				<Select id="transfer-account" value={transferToId} onChange={(event) => setTransferToId(event.target.value)} disabled={deleting}><option value="">{t("accounts.transferNone")}</option>{recipients.map((account) => <option key={account.id} value={account.id}>{account.name} ({account.email})</option>)}</Select>
				<p className="text-xs text-fg-muted">{t("accounts.transferHint")}</p></div>
			{message && <Alert tone="danger" role="alert">{message}</Alert>}
			<div className="flex justify-end gap-2"><Button variant="outline" disabled={deleting} onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button><Button variant="destructive" disabled={deleting || !accounts.length} onClick={confirm}>{deleting ? t("accounts.deleting") : t("accounts.confirmDelete")}</Button></div>
		</DialogContent>
	</Dialog>;
}
