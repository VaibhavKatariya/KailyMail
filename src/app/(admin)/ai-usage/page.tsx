"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, EmptyState, PageHeader, Panel, Table } from "@/design-system";
import type { AiUsageResponse } from "./types";
import { fetchAiUsage, formatEstimatedUsd, formatTokenCount, formatUsageDate, formatUsageProvider } from "./utils";
import { UsageChart } from "./usage-chart";

export default function AiUsagePage() {
	const { t } = useLanguage();
	const [data, setData] = useState<AiUsageResponse | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loadingPage, setLoadingPage] = useState(false);

	useEffect(() => {
		let active = true;
		void fetchAiUsage(1).then((result) => { if (active) setData(result); }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : t("aiUsage.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	const totals = data?.totals;
	return <div className="space-y-6">
		<div className="flex items-start justify-between gap-4">
			<PageHeader title={t("aiUsage.title")} description={t("aiUsage.description")} />
			<Link href="/agent" className="shrink-0 text-sm font-medium text-accent hover:text-accent-strong hover:underline">{t("aiUsage.back")}</Link>
		</div>
		{error && <Alert tone="danger" role="alert">{error}</Alert>}
		<div className="grid gap-4 sm:grid-cols-3">
			<Panel padding="md"><p className="text-sm text-fg-muted">{t("aiUsage.totalTokens")}</p><p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-fg">{totals ? formatTokenCount(totals.totalTokens) : "—"}</p></Panel>
			<Panel padding="md"><p className="text-sm text-fg-muted">{t("aiUsage.totalRequests")}</p><p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-fg">{totals ? formatTokenCount(totals.requests) : "—"}</p></Panel>
			<Panel padding="md"><p className="text-sm text-fg-muted">{t("aiUsage.spend")}</p><p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-fg">{totals && totals.pricedRequests ? formatEstimatedUsd(totals.costUsdMicros) : "—"}</p>{totals && totals.pricedRequests < totals.requests && <p className="mt-1 text-xs text-fg-muted">{t("aiUsage.noRate", { count: formatTokenCount(totals.requests - totals.pricedRequests) })}</p>}</Panel>
		</div>
		<UsageChart daily={data?.daily ?? []} timeZone={data?.timeZone} />
		<section role="region" tabIndex={0} aria-label={t("aiUsage.title")} aria-busy={loadingPage}>
			<Table className="min-w-[850px]">
				<thead>
					<tr>
						<th scope="col">{t("aiUsage.col.dateTime")}</th>
						<th scope="col">{t("aiUsage.col.model")}</th>
						<th scope="col">{t("aiUsage.col.provider")}</th>
						<th scope="col" className="text-right">{t("aiUsage.col.input")}</th>
						<th scope="col" className="text-right">{t("aiUsage.col.output")}</th>
						<th scope="col" className="text-right">{t("aiUsage.col.spending")}</th>
					</tr>
				</thead>
				<tbody>
					{data?.rows.map((row) => (
						<tr key={row.id}>
							<td className="whitespace-nowrap text-fg-body">{formatUsageDate(row.createdAt)}</td>
							<td className="max-w-56 break-all font-mono text-xs text-fg">{row.model}</td>
							<td>{formatUsageProvider(row.provider)}</td>
							<td className="text-right tabular-nums">{formatTokenCount(row.inputTokens)}</td>
							<td className="text-right tabular-nums">{formatTokenCount(row.outputTokens)}</td>
							<td className="text-right tabular-nums">{formatEstimatedUsd(row.costUsdMicros)}</td>
						</tr>
					))}
					{data && data.rows.length === 0 && (
						<tr>
							<EmptyState asChild><td colSpan={6}>{t("aiUsage.none")}</td></EmptyState>
						</tr>
					)}
					{!data && !error && (
						<tr>
							<EmptyState asChild><td colSpan={6}>{t("aiUsage.loading")}</td></EmptyState>
						</tr>
					)}
				</tbody>
			</Table>
		</section>
		{data && <div className="flex items-center justify-end gap-3 text-sm text-fg-body"><span>{t("aiUsage.pageOf", { page: data.page, total: data.totalPages, size: data.pageSize })}</span><Button type="button" variant="outline" size="sm" disabled={loadingPage || data.page <= 1} onClick={() => { setLoadingPage(true); setError(null); void fetchAiUsage(data.page - 1).then(setData).catch((cause) => setError(cause instanceof Error ? cause.message : t("aiUsage.pageFailed"))).finally(() => setLoadingPage(false)); }}>{t("aiUsage.previous")}</Button><Button type="button" variant="outline" size="sm" disabled={loadingPage || data.page >= data.totalPages} onClick={() => { setLoadingPage(true); setError(null); void fetchAiUsage(data.page + 1).then(setData).catch((cause) => setError(cause instanceof Error ? cause.message : t("aiUsage.pageFailed"))).finally(() => setLoadingPage(false)); }}>{t("aiUsage.next")}</Button></div>}
		<p className="text-xs text-fg-muted">{t("aiUsage.note")}</p>
	</div>;
}
