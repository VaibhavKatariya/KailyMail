import { Fragment } from "react";
import { useLanguage } from "@/components/language-provider";
import {
  Alert,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  ListRow,
} from "@/design-system";
import { cn } from "@/lib/utils";
import DomainDnsDetails from "./DomainDnsDetails";
import DomainDnsSkeleton from "./DomainDnsSkeleton";
import { domainSummaryRecords, getDnsAuthStatusLabel } from "./utils";
import {
  Check,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Globe2,
  MoreVertical,
  RefreshCw,
  Star,
  Trash2,
} from "@/components/icons";
import type { DomainItemCardProps } from "./types";
import { defaultReceivingCopy } from "./platform-utils";
import { useProviderChecks } from "./use-provider-checks";

/** Badge colour for a provider status; neutral while it is unknown. */
function statusVariant(ready: boolean | null) {
  return ready === null ? "secondary" : ready ? "success" : "warning";
}

function StatusIcon({ ok, className }: { ok: boolean; className?: string }) {
  if (ok) return <Check className={cn(className, "text-success-accent")} />;
  return <AlertTriangle className={cn(className, "text-warning-accent")} />;
}

export default function DomainItemCard({
  item,
  dns,
  dnsDetails,
  platform,
  onSendingProviderChange,
  sendingProviderBusy,
  sendingProviderMessage,
  onReceivingProviderChange,
  receivingProviderBusy,
  receivingProviderMessage,
  onDnsChanged,
  dnsLoading = false,
  dnsError,
  expanded = false,
  removing,
  onRemove,
  onKeep,
  onToggleDns,
  onRecheckDns,
  onRecheckAll,
  recheckVersion,
  rechecking = false,
  canSetPrimary = false,
  onSetPrimary,
  settingPrimary = false,
  onSetup,
  setupRecord,
  setupMessage,
}: DomainItemCardProps) {
  const { t } = useLanguage();
  const auth = dns?.auth;
  const provider = useProviderChecks(item);
  // Off Workers, or on a manual zone, only the published MX says whether mail can arrive.
  const byMx = platform.runtime !== "cloudflare" || item.zoneId === "manual";
  const routingOk = byMx ? auth?.mx === "ok" : item.routingEnabled;
  const rowChecks = [
    ...provider.checks,
    ...(auth ? domainSummaryRecords(item, platform).map((record) => ({
      id: `dns-${record}`,
      label: record.toUpperCase(),
      title: `${record.toUpperCase()} · ${getDnsAuthStatusLabel(auth[record], t)}`,
      ok: auth[record] === "ok",
    })) : []),
  ];

  return (
    <ListRow className="group relative flex-col items-stretch gap-3 max-md:rounded-none max-md:border-b max-md:border-line-subtle max-md:px-0 max-md:py-4 max-md:last:border-b-0">
      <div className="flex flex-col items-start gap-3 md:flex-row md:gap-4">
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-muted text-fg-secondary">
          <Globe2 className="h-5 w-5" />
          <img
            src={`https://${item.hostname}/favicon.ico`}
            alt=""
            className="absolute inset-0 h-full w-full object-contain p-1"
            onError={(event) => event.currentTarget.remove()}
          />
        </span>

        <div className="flex w-full min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-w-0 items-center gap-2 pr-10">
            <span className="min-w-0 truncate font-mono text-sm font-semibold text-fg">
              {item.hostname}
            </span>
            {item.isPrimary && <Badge variant="outline" className="shrink-0 px-1.5 py-0">{t("domains.badge.primary")}</Badge>}
            {item.sendAs && <Badge variant="secondary" className="shrink-0 px-1.5 py-0">{t("domains.badge.sendAs")}</Badge>}
          </div>

          {item.pendingDeletion && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">{t("domains.badge.pendingDelete")}</Badge>
              <span className="text-xs text-fg-muted">
                {item.pendingDeletion.started
                  ? t("domains.removalRunning")
                  : t("domains.removalDate", { date: new Date(item.pendingDeletion.deleteAfter).toLocaleDateString() })}
              </span>
              {(!item.pendingDeletion.started || item.pendingDeletion.error) && (
                <Button type="button" variant="outline" size="sm" disabled={removing} onClick={() => onKeep(item)}>
                  {t("domains.keepDomain")}
                </Button>
              )}
              {item.pendingDeletion.error && <p className="w-full text-xs text-danger">{item.pendingDeletion.error}</p>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Badge
              variant={item.status === "active" ? "success" : "warning"}
              className="gap-1"
            >
              <StatusIcon ok={item.status === "active"} className="h-3 w-3" />
              {item.status === "active" ? t("dns.status.active") : item.status === "pending" ? t("dns.status.pending") : item.status}
            </Badge>
            {item.receivingProvider === "cloudflare" ? (
              <Badge
                variant={routingOk ? "success" : "warning"}
                className="gap-1"
              >
                <StatusIcon ok={routingOk} className="h-3 w-3" />
                {platform.runtime === "cloudflare" ? t("domains.badge.routing") : t("domains.badge.receivingVia", { provider: t(defaultReceivingCopy(platform).titleKey) })}
              </Badge>
            ) : item.receivingProvider === "none" ? (
              <Badge variant="secondary" className="gap-1 opacity-50">
                {t("domains.badge.sendingOnly")}
              </Badge>
            ) : (
              <Badge variant={statusVariant(provider.receivingReady)} className="gap-1">
                {provider.receivingReady !== null && <StatusIcon ok={provider.receivingReady} className="h-3 w-3" />}
                {t("domains.badge.receivingVia", { provider: item.receivingProvider === "ses" ? "Amazon SES" : "Resend" })}
              </Badge>
            )}
            {item.sendingProvider === "resend" || item.sendingProvider === "ses" || item.sendingProvider === "brevo" ? (
              <Badge variant={statusVariant(provider.sendingReady)} className="gap-1">
                {provider.sendingReady !== null && <StatusIcon ok={provider.sendingReady} className="h-3 w-3" />}
                {t("domains.badge.sendingVia", { provider: item.sendingProvider === "ses" ? "Amazon SES" : item.sendingProvider === "brevo" ? "Brevo" : "Resend" })}
              </Badge>
            ) : item.sendingProvider === "none" ? (
              <Badge variant="secondary" className="gap-1 opacity-50">
                {t("domains.badge.receivingOnly")}
              </Badge>
            ) : (
              <Badge
                variant={item.sendingEnabled ? "success" : "warning"}
                className="gap-1"
              >
                <StatusIcon ok={item.sendingEnabled} className="h-3 w-3" />
                {t("domains.badge.sending")}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {rowChecks.map((check, index) => (
              <Fragment key={check.id}>
                {index > 0 && <span className="text-line-strong">|</span>}
                <span className="flex items-center gap-1 text-fg-muted" title={check.title}>
                  <span>{check.label}</span>
                  <StatusIcon ok={check.ok} className="h-3.5 w-3.5" />
                </span>
              </Fragment>
            ))}
            <span className="flex-1" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onToggleDns(item.id)}
              className="h-auto gap-0.5 px-1.5 py-0.5 text-xs text-accent hover:bg-transparent hover:text-accent-strong"
            >
              {expanded ? (
                <>
                  {t("domains.hideDetails")} <ChevronRight className="h-3 w-3" />
                </>
              ) : (
                <>
                  {t("domains.showDetails")} <ChevronDown className="h-3 w-3" />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {expanded &&
        (dnsDetails ? (
          <DomainDnsDetails
            domain={item}
            dns={dnsDetails}
            platform={platform}
            onRecheck={() => onRecheckAll(item.id)}
            recheckVersion={recheckVersion}
            onSendingProviderChange={onSendingProviderChange}
            sendingProviderBusy={sendingProviderBusy}
            sendingProviderMessage={sendingProviderMessage}
            onReceivingProviderChange={onReceivingProviderChange}
            receivingProviderBusy={receivingProviderBusy}
            receivingProviderMessage={receivingProviderMessage}
            onDnsChanged={onDnsChanged}
            onSetup={onSetup}
            setupRecord={setupRecord}
            setupMessage={setupMessage}
          />
        ) : dnsError ? (
          <div className="px-4 pb-4 pt-4 sm:px-5 sm:pb-5">
            <Alert tone="danger" role="alert">{dnsError}</Alert>
          </div>
        ) : dnsLoading ? (
          <DomainDnsSkeleton />
        ) : null)}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            className="absolute right-4 top-4"
            disabled={removing}
            aria-label={t("domains.actionsFor", { host: item.hostname })}
          >
            <MoreVertical className="h-4 w-4" />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="min-w-40">
          <DropdownMenuItem
            disabled={rechecking}
            onSelect={() => onRecheckDns(item.id)}
            icon={<RefreshCw className={cn("h-4 w-4", rechecking && "animate-spin")} />}
          >
            {t("domains.recheckDns")}
          </DropdownMenuItem>
          {canSetPrimary && !item.pendingDeletion && (
            <DropdownMenuItem
              disabled={item.isPrimary || settingPrimary}
              onSelect={() => onSetPrimary(item)}
              icon={<Star className="h-4 w-4" />}
            >
              {t("domains.setPrimary")}
            </DropdownMenuItem>
          )}
          {!item.pendingDeletion && (
            <DropdownMenuItem
              destructive
              disabled={removing}
              onSelect={() => onRemove(item)}
              icon={<Trash2 className="h-4 w-4" />}
            >
              {t("domains.removeDomain")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </ListRow>
  );
}
