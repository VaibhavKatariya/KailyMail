"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, Checkbox, Input, Select, Tooltip } from "@/design-system";
import { BULK_MAX_ROWS, BULK_TEMPLATE, parseBulkAccounts } from "./bulk-accounts-utils";
import type { BulkAccountDraft, CreateAccountsTableProps } from "./types";

export const emptyAccountDraft = (domainId = ""): BulkAccountDraft => ({
	id: crypto.randomUUID(),
	name: "",
	username: "",
	domainId,
	password: "",
	resetEmail: "",
});

/** Rows of new accounts: name, username@domain, password (optional), and recovery email. */
export function CreateAccountsTable({ rows, onRowsChange, domains, defaultDomainId }: CreateAccountsTableProps) {
	const { t } = useLanguage();
	const fileInput = useRef<HTMLInputElement>(null);
	const [selected, setSelected] = useState<Set<string>>(new Set());

	function downloadTemplate() {
		const url = URL.createObjectURL(new Blob([BULK_TEMPLATE], { type: "text/csv" }));
		const link = document.createElement("a");
		link.href = url;
		link.download = "accounts-template.csv";
		link.click();
		URL.revokeObjectURL(url);
	}

	async function importCsv(file: File | undefined) {
		if (!file) return;
		if (fileInput.current) fileInput.current.value = "";
		const parsed = parseBulkAccounts(await file.text());
		const byHost = new Map(domains.map((domain) => [domain.hostname.toLowerCase(), domain.id]));
		const imported: BulkAccountDraft[] = parsed.rows.slice(0, BULK_MAX_ROWS).map((row) => {
			const at = row.email.lastIndexOf("@");
			const host = row.email.slice(at + 1);
			return {
				id: crypto.randomUUID(),
				name: row.name,
				username: row.email.slice(0, at),
				domainId: byHost.get(host) ?? defaultDomainId,
				password: row.password,
				resetEmail: row.personalEmail,
				error: byHost.has(host) ? undefined : t("accounts.bulkUnknownDomain", { domain: host }),
			};
		});
		if (parsed.invalid.length > 0) {
			toast.error(t("accounts.bulkCsvSkipped", { count: parsed.invalid.length }));
		}
		if (parsed.rows.length > BULK_MAX_ROWS) {
			toast.error(t("accounts.bulkCsvLimit", { max: BULK_MAX_ROWS }));
		}
		if (imported.length === 0) return;
		const existing = rows.filter((row) => row.username.trim() || row.name.trim() || row.resetEmail.trim());
		onRowsChange([...existing, ...imported].slice(0, BULK_MAX_ROWS));
	}

	function update(id: string, patch: Partial<BulkAccountDraft>) {
		onRowsChange(rows.map((row) => (row.id === id ? { ...row, ...patch, error: undefined } : row)));
	}

	function toggle(id: string, checked: boolean) {
		const next = new Set(selected);
		if (checked) next.add(id);
		else next.delete(id);
		setSelected(next);
	}

	const picked = rows.filter((row) => selected.has(row.id));

	function removePicked() {
		const remaining = rows.filter((row) => !selected.has(row.id));
		onRowsChange(remaining.length ? remaining : [emptyAccountDraft(defaultDomainId)]);
		setSelected(new Set());
	}

	return (
		<div className="space-y-3">
			<div className="overflow-x-auto">
				<table className="w-full min-w-[600px] border-collapse text-sm">
					<thead>
						<tr className="text-left text-xs text-fg-muted">
							<th className="w-8 py-1 pr-3">
								<div className="flex h-6 items-center">
									<Checkbox
										aria-label={t("accounts.selectAll")}
										checked={rows.length > 0 && picked.length === rows.length}
										onChange={(event) => setSelected(event.target.checked ? new Set(rows.map((row) => row.id)) : new Set())}
									/>
								</div>
							</th>
							<th className="py-1 pr-3 font-semibold">{t("common.name")}</th>
							<th className="py-1 pr-3 font-semibold">{t("auth.email")}</th>
							<th className="py-1 pr-3 font-semibold">{t("auth.password")}</th>
							<th className="py-1 pr-3 font-semibold">{t("accounts.recoveryEmail")}</th>
						</tr>
					</thead>
					<tbody className="border-b border-line-subtle">
						{rows.map((row, index) => (
							<tr key={row.id} className="border-t border-line-subtle align-top">
								<td className="w-8 py-1 pr-3">
									<div className="flex h-8 items-center">
										<Checkbox
											aria-label={t("accounts.selectOne", { name: row.username || String(index + 1) })}
											checked={selected.has(row.id)}
											onChange={(event) => toggle(row.id, event.target.checked)}
										/>
									</div>
								</td>
								<td className="py-1 pr-3">
									<Input
										className="h-8 rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
										aria-label={t("common.name")}
										placeholder="..."
										value={row.name}
										onChange={(event) => update(row.id, { name: event.target.value })}
									/>
								</td>
								<td className="py-1 pr-3">
									<div className="flex h-8 w-full items-center">
										<Input
											aria-label={t("accounts.username")}
											value={row.username}
											onChange={(event) => update(row.id, { username: event.target.value })}
											placeholder={t("accounts.username")}
											className="h-8 min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 font-mono shadow-none focus-visible:ring-0"
										/>
										<span className="px-1 text-sm text-fg-muted">@</span>
										<Select
											aria-label={t("accounts.domain")}
											value={row.domainId || defaultDomainId}
											onChange={(event) => update(row.id, { domainId: event.target.value })}
											containerClassName="h-8 min-w-0 max-w-[55%] shrink-0 rounded-none border-0 bg-transparent px-0 shadow-none"
											className="bg-transparent px-0 font-mono text-sm"
										>
											{domains.map((domain) => (
												<option key={domain.id} value={domain.id}>{domain.hostname}</option>
											))}
										</Select>
									</div>
									{row.error && <p role="alert" className="pt-0.5 text-xs text-danger">{row.error}</p>}
								</td>
								<td className="py-1 pr-3">
									<Input
										className="h-8 rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
										type="password"
										aria-label={t("auth.password")}
										placeholder={t("accounts.bulkPasswordOptional")}
										value={row.password}
										onChange={(event) => update(row.id, { password: event.target.value })}
									/>
								</td>
								<td className="py-1 pr-3">
									<Input
										className="h-8 rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
										type="email"
										aria-label={t("accounts.recoveryEmail")}
										placeholder="..."
										value={row.resetEmail}
										onChange={(event) => update(row.id, { resetEmail: event.target.value })}
									/>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					{picked.length > 0 && (
						<Button type="button" variant="ghost" size="sm" className="text-danger" onClick={removePicked}>
							<Trash2 className="h-4 w-4" />
							{t("accounts.bulkRemoveSelected")}
						</Button>
					)}
				</div>
				<div className="flex flex-wrap items-center justify-end gap-2">
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="text-accent"
						disabled={rows.length >= BULK_MAX_ROWS}
						onClick={() => onRowsChange([...rows, emptyAccountDraft(defaultDomainId)])}
					>
						<Plus className="h-4 w-4" />
						{t("accounts.bulkAddRow")}
					</Button>
					<Input
						ref={fileInput}
						type="file"
						accept=".csv,text/csv,text/plain"
						className="hidden"
						aria-label={t("accounts.bulkImportCsv")}
						onChange={(event) => void importCsv(event.target.files?.[0])}
					/>
					<Tooltip label={t("accounts.bulkImportCsvHint")}>
						<Button type="button" variant="ghost" size="sm" className="text-accent" onClick={() => fileInput.current?.click()}>
							{t("accounts.bulkImportCsv")}
						</Button>
					</Tooltip>
					<Tooltip label={t("accounts.bulkTemplateHint")}>
						<Button type="button" variant="ghost" size="sm" className="text-accent" onClick={downloadTemplate}>
							{t("accounts.bulkTemplate")}
						</Button>
					</Tooltip>
				</div>
			</div>
		</div>
	);
}
