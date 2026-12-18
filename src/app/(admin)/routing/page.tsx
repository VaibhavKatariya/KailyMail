"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLanguage } from "@/components/language-provider";
import { DomainRouting } from "@/components/settings/domain-routing/domain-routing";
import { RoutingRuleSelect } from "@/components/settings/domain-routing/routing-rule-select";
import { Alert, Label, PageHeader, Panel, SectionHeading, Skeleton } from "@/design-system";
import { fetchAdminRoutingDomains } from "./utils";

export default function RoutingPage() {
	const { t } = useLanguage();
	const [domainId, setDomainId] = useState("");
	const domains = useQuery({
		queryKey: ["admin-routing-domains"],
		queryFn: fetchAdminRoutingDomains,
	});
	const availableDomains = domains.data?.domains ?? [];
	const selectedDomain = availableDomains.find((domain) => domain.id === domainId) ?? availableDomains[0];

	return (
		<div className="space-y-8">
			<PageHeader eyebrow="Routing" title={t("routingAdmin.title")} description={t("routingAdmin.description")} />

			<section className="space-y-4">
				<SectionHeading level={2} title={t("routingAdmin.domain")} description={t("routingAdmin.chooseDomain")} />
				<Panel>
					{domains.isLoading ? (
						<Skeleton className="h-10 w-full" />
					) : domains.isError ? (
						<Alert tone="danger" role="alert">{domains.error.message}</Alert>
					) : availableDomains.length === 0 ? (
						<p className="text-sm text-fg-muted">{t("routingAdmin.addDomainFirst")}</p>
					) : (
						<div className="grid gap-2">
							<Label htmlFor="routing-domain">{t("routingAdmin.managedDomain")}</Label>
							<RoutingRuleSelect
								id="routing-domain"
								value={selectedDomain?.id ?? ""}
								onChange={(event) => setDomainId(event.target.value)}
							>
								{availableDomains.map((domain) => (
									<option key={domain.id} value={domain.id}>
										{domain.hostname}
									</option>
								))}
							</RoutingRuleSelect>
						</div>
					)}
				</Panel>
			</section>

			{selectedDomain && <DomainRouting key={selectedDomain.id} domain={selectedDomain} />}
		</div>
	);
}
