"use client";

import { mobilePrimaryActionClass } from "@/components/page-header-utils";
import { useEffect, useState } from "react";
import { Plus } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label, PageHeader, Select } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { defaultTranslator } from "@/lib/i18n/utils";
import { AccountAliases } from "./account-aliases";
import { AccountsActionsMenu } from "./accounts-actions-menu";
import { AccountsTable } from "./accounts-table";
import { CreateAccountsTable, emptyAccountDraft } from "./create-accounts-table";
import { DeleteAccountsDialog } from "./delete-accounts-dialog";
import type { Account, AccountAliasDraft, AccountResponse, BulkAccountDraft, Domain } from "./types";

async function fetchAccounts(): Promise<AccountResponse> {
	const response = await authFetch("/api/accounts");
	const data = (await response.json()) as AccountResponse;
	if (!response.ok) throw new Error(data.error ?? defaultTranslator("accounts.loadFailed"));
	return data;
}

export default function AccountsPage() {
	const { t } = useLanguage();
	const currentUser = useCurrentUser();
	const canManage = !!currentUser && (currentUser.isPrimaryAdmin || currentUser.canManageUsers);
	const canChooseRole = !!currentUser?.isPrimaryAdmin;
	const [accounts, setAccounts] = useState<Account[]>([]);
	const [domains, setDomains] = useState<Domain[]>([]);
	const [mode, setMode] = useState<"single" | "bulk">("single");
	const [username, setUsername] = useState("");
	const [domainId, setDomainId] = useState("");
	const [role, setRole] = useState<"admin" | "user">("user");
	const [password, setPassword] = useState("");
	const [useAllDomains, setUseAllDomains] = useState(false);
	const [aliases, setAliases] = useState<AccountAliasDraft[]>([]);
	const [bulkRows, setBulkRows] = useState<BulkAccountDraft[]>([]);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [disabling, setDisabling] = useState(false);
	const [createOpen, setCreateOpen] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [seats, setSeats] = useState<AccountResponse["seats"] | null>(null);
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [restoringId, setRestoringId] = useState<string | null>(null);

	async function loadAccounts() {
		const data = await fetchAccounts();
		setAccounts(data.accounts ?? []);
		setSeats(data.seats ?? null);
	}

	useEffect(() => {
		fetchAccounts().then(async (list) => {
			setAccounts(list.accounts ?? []);
			setSeats(list.seats ?? null);
			const response = await authFetch("/api/domains");
			const data = (await response.json()) as { domains?: Domain[]; error?: string };
			if (!response.ok) throw new Error(data.error ?? t("accounts.domainsFailed"));
			const loadedDomains = data.domains ?? [];
			setDomains(loadedDomains);
			const initialDomainId = loadedDomains[0]?.id ?? "";
			setDomainId(initialDomainId);
			setBulkRows([emptyAccountDraft(initialDomainId)]);
		}).catch((error) => {
			const text = error instanceof Error ? error.message : t("accounts.loadFailed");
			setMessage(text);
		}).finally(() => setLoading(false));
	}, []);

	async function createAccount(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaving(true);
		setMessage(null);
		try {
			if (mode === "bulk") {
				const byId = new Map(domains.map((domain) => [domain.id, domain.hostname]));
				const payload = bulkRows
					.filter((row) => row.username.trim())
					.map((row) => {
						const hostname = byId.get(row.domainId || domainId);
						return {
							name: row.name.trim() || undefined,
							email: hostname ? `${row.username.trim().toLowerCase()}@${hostname}` : undefined,
							username: row.username.trim(),
							domain: hostname,
							personalEmail: row.resetEmail.trim() || undefined,
							password: row.password.trim() || undefined,
						};
					});
				if (!payload.length) throw new Error(t("accounts.bulkEmpty"));
				const response = await authFetch("/api/accounts/bulk", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ accounts: payload, useAllDomains }),
				});
				const data = (await response.json()) as {
					results?: { row: number; email?: string; status: string; reason?: string }[];
					created?: number;
					error?: string;
				};
				if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : t("accounts.checkDetails"));
				const failed = (data.results ?? []).filter((result) => result.status === "failed" || result.status === "skipped");
				if (failed.length === 0) {
					setBulkRows([emptyAccountDraft(domainId)]);
					setCreateOpen(false);
				} else {
					const filled = bulkRows.filter((row) => row.username.trim());
					setBulkRows(failed.map((result) => ({ ...filled[result.row], error: result.reason })));
					setMessage(t("accounts.bulkPartial", { created: data.created ?? 0, failed: failed.length }));
				}
				await loadAccounts();
				return;
			}
			const response = await authFetch("/api/accounts", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ username, domainId, password, role, useAllDomains, aliases: aliases.map(({ domainId, localPart }) => ({ domainId, localPart })) }),
			});
			const data = (await response.json()) as AccountResponse;
			if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : t("accounts.checkDetails"));
			setUsername("");
			setPassword("");
			setUseAllDomains(false);
			setAliases([]);
			setCreateOpen(false);
			await loadAccounts();
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("accounts.createFailed"));
		} finally {
			setSaving(false);
		}
	}

	async function disableSelected() {
		if (!selected.size) return;
		setDisabling(true);
		setMessage(null);
		try {
			const response = await authFetch("/api/accounts/bulk", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ accounts: [...selected] }),
			});
			const data = (await response.json()) as { error?: string };
			if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : t("accounts.disableFailed"));
			setSelected(new Set());
			await loadAccounts();
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("accounts.disableFailed"));
		} finally {
			setDisabling(false);
		}
	}

	async function restoreAccount(account: Account) {
		setRestoringId(account.id);
		setMessage(null);
		try {
			const response = await authFetch(`/api/accounts/${account.id}/restore`, { method: "POST" });
			const data = (await response.json()) as { error?: string };
			if (!response.ok) throw new Error(data.error ?? t("accounts.restoreFailed"));
			await loadAccounts();
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("accounts.restoreFailed"));
		} finally {
			setRestoringId(null);
		}
	}

	const seatsFull = !!seats && seats.limit !== null && seats.used >= seats.limit;

	return <div className="space-y-6">
		<div className="flex items-center justify-between gap-4">
			<div>
				<PageHeader title={t("accounts.title")} description={t("accounts.description")} />
				{seats && seats.limit !== null && <p className={`mt-1 text-sm ${seatsFull ? "text-warning" : "text-fg-muted"}`}>{t("accounts.seatsUsed", { used: seats.used, limit: seats.limit })}{seatsFull ? ` ${t("accounts.seatsFull")}` : ""}</p>}
			</div>
			{canManage && (
				<div className="flex items-center gap-2">
					<AccountsActionsMenu
						selectedCount={selected.size}
						disabling={disabling}
						onDisableSelected={() => void disableSelected()}
						onDeleteSelected={() => setDeleteOpen(true)}
					/>
					<Button disabled={seatsFull} className={mobilePrimaryActionClass} onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" />{t("accounts.new")}</Button>
				</div>
			)}
		</div>
		{message && !createOpen && <Alert tone="danger" role="alert">{message}</Alert>}
		<AccountsTable accounts={accounts} currentUserId={currentUser?.id} isPrimaryAdmin={!!currentUser?.isPrimaryAdmin} loading={loading} selected={selected} onSelectedChange={setSelected} onDisableSelected={() => void disableSelected()} onDeleteSelected={() => setDeleteOpen(true)} onRestore={restoreAccount} restoringId={restoringId} />
		<DeleteAccountsDialog open={deleteOpen} onOpenChange={setDeleteOpen} accounts={accounts.filter((account) => selected.has(account.id))} candidates={accounts} onDeleted={async () => { setDeleteOpen(false); setSelected(new Set()); await loadAccounts(); }} />
		<Dialog open={createOpen} onOpenChange={setCreateOpen}><DialogContent className={mode === "bulk" ? "w-[min(780px,calc(100vw-32px))]" : "w-[min(640px,calc(100vw-32px))]"}>
			<DialogHeader><DialogTitle>{t("accounts.addTitle")}</DialogTitle><DialogDescription>{t("accounts.addDescription")}</DialogDescription></DialogHeader>
			<div className="flex gap-2 pb-2">
				<Button type="button" size="sm" variant={mode === "single" ? "default" : "outline"} onClick={() => { setMode("single"); setMessage(null); }}>{t("accounts.modeSingle")}</Button>
				<Button type="button" size="sm" variant={mode === "bulk" ? "default" : "outline"} onClick={() => { setMode("bulk"); setMessage(null); }}>{t("accounts.modeBulk")}</Button>
			</div>
			<form onSubmit={createAccount}><fieldset disabled={saving} className="space-y-4">
				{mode === "single" ? <>
					<div className="space-y-2"><Label htmlFor="account-username">{t("auth.email")}</Label><div className="flex h-10 overflow-hidden rounded-md border border-line bg-surface focus-within:border-line-strong focus-within:ring-2 focus-within:ring-focus/20"><Input id="account-username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder={t("accounts.username")} className="min-w-0 flex-1 rounded-none border-0 font-mono shadow-none focus-visible:ring-0" required /><span className="flex items-center text-sm text-fg-muted">@</span><Select aria-label={t("accounts.domain")} value={domainId} onChange={(event) => setDomainId(event.target.value)} containerClassName="min-w-0 max-w-[55%] shrink-0 rounded-none border-0 bg-transparent px-0 focus-within:ring-0" className="bg-transparent px-3 font-mono text-sm text-fg shadow-none" required><option value="">{t("accounts.selectDomain")}</option>{domains.map((domain) => <option key={domain.id} value={domain.id}>{domain.hostname}</option>)}</Select></div></div>
					<div className="space-y-2"><Label htmlFor="account-password">{t("auth.password")}</Label><Input id="account-password" type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
					{canChooseRole && <div className="flex flex-col gap-2"><Label htmlFor="account-role">{t("accounts.role")}</Label><Select id="account-role" value={role} onChange={(event) => setRole(event.target.value as "admin" | "user")}><option value="user">{t("accounts.roleUser")}</option><option value="admin">{t("accounts.roleAdmin")}</option></Select></div>}
					<AccountAliases domains={domains} domainId={domainId} username={username} useAllDomains={useAllDomains} onUseAllDomainsChange={setUseAllDomains} aliases={aliases} onAliasesChange={setAliases} />
				</> : (
					<CreateAccountsTable rows={bulkRows} onRowsChange={setBulkRows} domains={domains} defaultDomainId={domainId} />
				)}
				{message && <Alert tone="danger" role="alert">{message}</Alert>}
				<Button type="submit" disabled={saving || !domainId}>{saving ? t("accounts.creating") : mode === "bulk" ? t("accounts.bulkCreate") : t("accounts.create")}</Button>
			</fieldset></form></DialogContent></Dialog>
	</div>;
}
