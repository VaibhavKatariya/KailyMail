"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import {
	Alert,
	Badge,
	Button,
	confirmDestructive,
	EmptyState,
	Input,
	Panel,
	SectionHeading,
	Select,
} from "@/design-system";
import type { SuppressionPage } from "./types";
import { confirmSuppression, deleteSuppression, fetchSuppressions, formatEventDate, PAGE_SIZE } from "./utils";

export function SuppressionList({ domainId }: { domainId: string }) {
	const { t } = useLanguage();
	const [query, setQuery] = useState("");
	const [reason, setReason] = useState("");
	const [offset, setOffset] = useState(0);
	const [page, setPage] = useState<SuppressionPage | null>(null);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async (search: string) => {
		setError(null);
		try {
			setPage(await fetchSuppressions(domainId, { q: search, reason, offset }));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t("deliverability.loadFailed"));
		}
	}, [domainId, reason, offset, t]);

	// Typing waits a moment so every keystroke is not a request; paging and filters reload straight away.
	useEffect(() => {
		const timer = setTimeout(() => void load(query), query ? 250 : 0);
		return () => clearTimeout(timer);
	}, [load, query]);

	async function remove(id: string, email: string) {
		if (!await confirmDestructive({ message: t("deliverability.removeConfirm", { email }), confirmLabel: t("deliverability.remove") })) return;
		try {
			await deleteSuppression(domainId, id);
			await load(query);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t("deliverability.removeFailed"));
		}
	}

	async function confirm(id: string) {
		try {
			await confirmSuppression(domainId, id);
			await load(query);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t("deliverability.confirmFailed"));
		}
	}

	const total = page?.total ?? 0;
	const first = total === 0 ? 0 : offset + 1;
	const last = Math.min(offset + PAGE_SIZE, total);
	return <section className="space-y-3">
		<SectionHeading level={3} title={t("deliverability.list.title")} />
		<div className="flex flex-col gap-3 sm:flex-row">
			<Input type="search" aria-label={t("deliverability.search")} placeholder={t("deliverability.search")} value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} className="sm:max-w-xs" />
			<Select aria-label={t("deliverability.col.reason")} value={reason} containerClassName="w-full sm:w-56" className="h-10 text-sm" onChange={(event) => { setReason(event.target.value); setOffset(0); }}>
				<option value="">{t("deliverability.filter.all")}</option>
				<option value="hard_bounce">{t("deliverability.reason.hard_bounce")}</option>
				<option value="complaint">{t("deliverability.reason.complaint")}</option>
				<option value="manual">{t("deliverability.reason.manual")}</option>
			</Select>
		</div>
		{error && <Alert tone="danger" role="alert">{error}</Alert>}
		<Panel asChild padding="none" className="overflow-x-auto">
			<div role="region" tabIndex={0} aria-label={t("deliverability.list.title")} aria-busy={!page && !error}>
				<table className="w-full min-w-[720px] text-left text-sm">
					<thead className="border-b border-line-subtle bg-surface-subtle text-xs font-semibold uppercase tracking-wide text-fg-muted">
						<tr>
							<th scope="col" className="px-4 py-3">{t("deliverability.col.address")}</th>
							<th scope="col" className="px-4 py-3">{t("deliverability.col.reason")}</th>
							<th scope="col" className="px-4 py-3">{t("deliverability.col.source")}</th>
							<th scope="col" className="px-4 py-3 text-right">{t("deliverability.col.events")}</th>
							<th scope="col" className="px-4 py-3">{t("deliverability.col.lastEvent")}</th>
							<th scope="col" className="px-4 py-3"><span className="sr-only">{t("deliverability.remove")}</span></th>
						</tr>
					</thead>
					<tbody className="divide-y divide-line-subtle">
						{page?.items.map((row) => <tr key={row.id}>
							<td className="max-w-64 break-all px-4 py-3 font-mono text-xs text-fg" title={row.detail ?? undefined}>{row.email}</td>
							<td className="px-4 py-3 text-fg-body">{t(`deliverability.reason.${row.reason}`)}{!row.confirmed && <Badge variant="warning" title={t("deliverability.unconfirmedHint")} className="ml-2">{t("deliverability.unconfirmed")}</Badge>}</td>
							<td className="px-4 py-3 text-fg-body">{t(`deliverability.source.${row.source}`)}</td>
							<td className="px-4 py-3 text-right tabular-nums text-fg">{row.eventCount}</td>
							<td className="whitespace-nowrap px-4 py-3 text-fg-secondary">{formatEventDate(row.lastEventAt)}</td>
							<td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">{!row.confirmed && <Button type="button" variant="outline" size="sm" aria-label={`${t("deliverability.confirm")} ${row.email}`} onClick={() => void confirm(row.id)}>{t("deliverability.confirm")}</Button>}<Button type="button" variant="outline" size="sm" aria-label={`${t("deliverability.remove")} ${row.email}`} onClick={() => void remove(row.id, row.email)}>{t("deliverability.remove")}</Button></td>
						</tr>)}
						{page && page.items.length === 0 && <tr><EmptyState asChild><td colSpan={6}>{t("deliverability.empty")}</td></EmptyState></tr>}
						{!page && !error && <tr><EmptyState asChild><td colSpan={6}>{t("deliverability.loading")}</td></EmptyState></tr>}
					</tbody>
				</table>
			</div>
		</Panel>
		{page && total > PAGE_SIZE && <div className="flex items-center justify-end gap-3 text-sm text-fg-secondary">
			<span>{t("deliverability.showing", { from: first, to: last, total })}</span>
			<Button type="button" variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{t("deliverability.previous")}</Button>
			<Button type="button" variant="outline" size="sm" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>{t("deliverability.next")}</Button>
		</div>}
	</section>;
}
