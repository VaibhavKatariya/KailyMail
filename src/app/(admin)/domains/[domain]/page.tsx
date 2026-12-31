"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Toaster } from "react-hot-toast";
import { ArrowLeft, RefreshCw } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { SectionRowSkeleton } from "@/components/page-skeletons";
import { Button, EmptyState } from "@/design-system";
import { cn } from "@/lib/utils";
import DomainDnsDetails from "../DomainDnsDetails";
import DomainDnsSkeleton from "../DomainDnsSkeleton";
import { defaultPlatform } from "../platform-utils";
import type { Domain, DomainPlatform } from "../types";
import { useDomainDns } from "../use-domain-dns";
import { useDomainList } from "../use-domain-list";

export default function DomainPage() {
	const { t } = useLanguage();
	const params = useParams<{ domain: string }>();
	const hostname = decodeURIComponent(params.domain);
	const { data, isLoading } = useDomainList();
	const domain = data?.domains.find((item) => item.hostname === hostname);

	return (
		<div>
			<Toaster position="bottom-right" />
			<div className="mb-4">
				<Link href="/domains" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
					<ArrowLeft className="h-4 w-4" />
					{t("domains.title")}
				</Link>
			</div>
			{!domain && <h1 className="mb-6 truncate text-2xl font-medium text-fg md:text-3xl">{hostname}</h1>}
			{isLoading && <SectionRowSkeleton />}
			{data && !domain && <EmptyState>{t("domains.none")}</EmptyState>}
			{domain && <DomainSetup key={domain.id} domain={domain} platform={data?.platform ?? defaultPlatform} />}
		</div>
	);
}

function DomainSetup({ domain, platform }: { domain: Domain; platform: DomainPlatform }) {
	const { t } = useLanguage();
	const dns = useDomainDns(domain.id);

	return (
		<div>
			<div className="mb-8 flex min-w-0 flex-wrap items-center gap-3">
				<h1 className="min-w-0 flex-1 truncate text-2xl font-medium text-fg md:text-3xl">{domain.hostname}</h1>
				<Button
					variant="outline"
					size="sm"
					className="rounded-full bg-surface px-3 text-sm"
					disabled={dns.recheck.isPending}
					onClick={() => dns.recheck.mutate(domain.id)}
				>
					<RefreshCw className={cn("h-4 w-4", dns.recheck.isPending && "animate-spin")} />
					{dns.recheck.isPending ? t("domains.checking") : t("domains.recheckDns")}
				</Button>
			</div>
			{dns.view.data ? (
				<DomainDnsDetails
					domain={domain}
					dns={dns.view.data.dns}
					platform={platform}
					onRecheck={async () => { await dns.recheck.mutateAsync(domain.id); }}
					recheckVersion={dns.recheckVersion}
					onSendingProviderChange={dns.changeSendingProvider}
					sendingProviderBusy={dns.sendingBusy}
					sendingProviderMessage={dns.sendingMessage}
					onReceivingProviderChange={dns.changeReceivingProvider}
					receivingProviderBusy={dns.receivingBusy}
					receivingProviderMessage={dns.receivingMessage}
					onDnsChanged={dns.refreshDns}
					onSetup={dns.setupDns}
					setupRecord={dns.setupRecord}
					setupMessage={dns.setupMessage}
				/>
			) : dns.view.error ? (
				<p role="alert" className="text-sm text-danger">{dns.view.error.message}</p>
			) : (
				<DomainDnsSkeleton />
			)}
		</div>
	);
}
