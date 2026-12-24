"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Field, PageHeader, Select, Spinner } from "@/design-system";
import { cn } from "@/lib/utils";
import { DmarcTab } from "./DmarcTab";
import { MtaStsTab } from "./MtaStsTab";
import { SettingsPanel } from "./SettingsPanel";
import { SuppressionList } from "./SuppressionList";
import { TlsTab } from "./TlsTab";
import type { DeliverabilitySettings, DomainOption } from "./types";
import { fetchDomains, fetchSettings } from "./utils";

type Tab = "reports" | "tls" | "mtasts" | "suppressions";
const TABS: Tab[] = ["reports", "tls", "mtasts", "suppressions"];

export default function DeliverabilityPage() {
	const { t } = useLanguage();
	const [domains, setDomains] = useState<DomainOption[] | null>(null);
	const [domainId, setDomainId] = useState("");
	const [settings, setSettings] = useState<DeliverabilitySettings | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [tab, setTab] = useState<Tab>("reports");

	useEffect(() => {
		let active = true;
		void Promise.all([fetchDomains(), fetchSettings()]).then(([list, loaded]) => {
			if (!active) return;
			setDomains(list);
			setDomainId((current) => current || list[0]?.id || "");
			setSettings(loaded);
		}).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : t("deliverability.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	return <div className="space-y-6">
		<PageHeader eyebrow="Deliverability" title={t("deliverability.title")} />
		{error && <Alert tone="danger" role="alert">{error}</Alert>}
		{!domains && !error && <div className="flex items-center gap-2 text-sm text-fg-muted"><Spinner />{t("deliverability.loading")}</div>}
		{domains?.length === 0 && <p className="text-sm text-fg-muted">{t("deliverability.noDomains")}</p>}
		{domains && domains.length > 0 && <>
			<Field label={t("deliverability.domain")} htmlFor="deliverability-domain" spacing="md">
				<Select id="deliverability-domain" value={domainId} containerClassName="w-full sm:w-64" className="h-10 text-sm" onChange={(event) => setDomainId(event.target.value)}>
					{domains.map((domain) => <option key={domain.id} value={domain.id}>{domain.hostname}</option>)}
				</Select>
			</Field>
			<div role="tablist" aria-label={t("dmarc.tabs.label")} className="flex max-w-full gap-2 overflow-x-auto overflow-y-hidden border-b border-line" onKeyDown={(event) => {
				if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
				const next = TABS[(TABS.indexOf(tab) + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
				setTab(next);
				document.getElementById(`deliverability-tab-${next}`)?.focus();
			}}>
				{TABS.map((id) => <Button key={id} id={`deliverability-tab-${id}`} type="button" variant="ghost" size="sm" role="tab" aria-selected={tab === id} aria-controls={`deliverability-panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} className={cn("h-auto shrink-0 whitespace-nowrap rounded-none border-b-2 px-3 py-2 text-sm font-medium hover:bg-transparent", tab === id ? "border-accent text-accent hover:text-accent-strong" : "border-transparent text-fg-muted hover:text-fg")}>{t(`dmarc.tab.${id}`)}</Button>)}
			</div>
			{tab === "reports" && domainId && <div role="tabpanel" id="deliverability-panel-reports" aria-labelledby="deliverability-tab-reports"><DmarcTab key={domainId} domainId={domainId} /></div>}
			{tab === "tls" && domainId && <div role="tabpanel" id="deliverability-panel-tls" aria-labelledby="deliverability-tab-tls"><TlsTab key={domainId} domainId={domainId} /></div>}
			{tab === "mtasts" && domainId && <div role="tabpanel" id="deliverability-panel-mtasts" aria-labelledby="deliverability-tab-mtasts"><MtaStsTab key={domainId} domainId={domainId} /></div>}
			{tab === "suppressions" && domainId && <div role="tabpanel" id="deliverability-panel-suppressions" aria-labelledby="deliverability-tab-suppressions" className="space-y-6">
				<p className="text-sm text-fg-muted">{t("deliverability.description")}</p>
				{settings && <SettingsPanel settings={settings} onChange={setSettings} />}
				<SuppressionList key={domainId} domainId={domainId} />
			</div>}
		</>}
	</div>;
}
