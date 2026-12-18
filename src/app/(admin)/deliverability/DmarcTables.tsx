import { useLanguage } from "@/components/language-provider";
import { EmptyState, Panel, SectionHeading } from "@/design-system";
import type { DmarcRecentReport, DmarcStats } from "./types";
import { percent, reportStatusKey } from "./dmarc-utils";
import { formatEventDate } from "./utils";

const head = "px-4 py-3";

export function Table({ title, minWidth, children }: { title: string; minWidth: string; children: React.ReactNode }) {
	return <section className="space-y-3">
		<SectionHeading level={3} title={title} />
		<Panel asChild padding="none" className="overflow-x-auto">
			<div role="region" tabIndex={0} aria-label={title}><table className={`w-full ${minWidth} text-left text-sm`}>{children}</table></div>
		</Panel>
	</section>;
}

export const Th = ({ children, right }: { children: React.ReactNode; right?: boolean }) => <th scope="col" className={`${head}${right ? " text-right" : ""}`}>{children}</th>;
export const headClass = "border-b border-line-subtle bg-surface-subtle text-xs font-semibold uppercase tracking-wide text-fg-muted";

/** The latest report mails and what became of them; shared by the DMARC and TLS tabs. */
export function RecentReports({ reports }: { reports: DmarcRecentReport[] }) {
	const { t } = useLanguage();
	return <Table title={t("dmarc.recent.title")} minWidth="min-w-[640px]">
		<thead className={headClass}><tr><Th>{t("dmarc.col.received")}</Th><Th>{t("dmarc.col.reporter")}</Th><Th right>{t("dmarc.col.messages")}</Th><Th>{t("dmarc.col.status")}</Th></tr></thead>
		<tbody className="divide-y divide-line-subtle">
			{reports.map((row) => <tr key={row.id}>
				<td className="whitespace-nowrap px-4 py-3 text-fg-secondary">{formatEventDate(row.receivedAt)}</td>
				<td className="break-all px-4 py-3 text-fg">{row.reporterOrg ?? ""}</td>
				<td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-fg">{row.messageCount.toLocaleString()}</td>
				<td className="px-4 py-3 text-fg-body" title={row.error ?? undefined}>{t(`dmarc.status.${reportStatusKey(row.status, row.receivedAt)}`)}</td>
			</tr>)}
			{reports.length === 0 && <tr><EmptyState asChild><td colSpan={4}>{t("dmarc.recent.empty")}</td></EmptyState></tr>}
		</tbody>
	</Table>;
}

export function DmarcTables({ stats }: { stats: DmarcStats }) {
	const { t } = useLanguage();
	const empty = (columns: number, key: "dmarc.sources.empty" | "dmarc.reporters.empty") => <tr><EmptyState asChild><td colSpan={columns}>{t(key)}</td></EmptyState></tr>;
	return <>
		<Table title={t("dmarc.sources.title")} minWidth="min-w-[860px]">
			<thead className={headClass}><tr><Th>{t("dmarc.col.ip")}</Th><Th>{t("dmarc.col.host")}</Th><Th right>{t("dmarc.col.reporters")}</Th><Th right>{t("dmarc.col.messages")}</Th><Th right>{t("dmarc.col.passRate")}</Th><Th right>{t("dmarc.col.dkimRate")}</Th><Th right>{t("dmarc.col.spfRate")}</Th><Th>{t("dmarc.col.worst")}</Th></tr></thead>
			<tbody className="divide-y divide-line-subtle">
				{stats.sources.map((row) => <tr key={row.sourceIp}>
					<td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-fg">{row.sourceIp}</td>
					<td className="max-w-56 break-all px-4 py-3 font-mono text-xs text-fg-body">{row.sourceHost ?? ""}</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{row.reporters}</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{row.messages.toLocaleString()}</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{percent(row.passMessages, row.messages)}%</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{percent(row.dkimMessages, row.messages)}%</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{percent(row.spfMessages, row.messages)}%</td>
					<td className="px-4 py-3 text-fg-body">{t(`dmarc.worst.${row.worstDisposition}`)}</td>
				</tr>)}
				{stats.sources.length === 0 && empty(8, "dmarc.sources.empty")}
			</tbody>
		</Table>
		<Table title={t("dmarc.reporters.title")} minWidth="min-w-[520px]">
			<thead className={headClass}><tr><Th>{t("dmarc.col.reporter")}</Th><Th right>{t("dmarc.col.reports")}</Th><Th right>{t("dmarc.col.messages")}</Th><Th right>{t("dmarc.col.passRate")}</Th></tr></thead>
			<tbody className="divide-y divide-line-subtle">
				{stats.reporters.map((row) => <tr key={row.reporterOrg}>
					<td className="break-all px-4 py-3 text-fg">{row.reporterOrg}</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{row.reports}</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{row.messages.toLocaleString()}</td>
					<td className="px-4 py-3 text-right tabular-nums text-fg">{percent(row.passMessages, row.messages)}%</td>
				</tr>)}
				{stats.reporters.length === 0 && empty(4, "dmarc.reporters.empty")}
			</tbody>
		</Table>
		<RecentReports reports={stats.recentReports} />
	</>;
}
