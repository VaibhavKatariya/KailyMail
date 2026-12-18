"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity as ActivityIcon,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Globe2,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
} from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Panel,
  Select,
  Skeleton,
} from "@/design-system";
import type { ActivityFilters } from "./types";
import {
  ACTIVITY_ACTION_OPTIONS,
  fetchActivity,
  formatActivityDate,
  formatActivityResource,
  getActivityLabel,
  getActivityMetadata,
} from "./utils";

const INITIAL_FILTERS: Omit<ActivityFilters, "cursor" | "limit"> = {
  action: "",
  email: "",
  resource: "",
  from: "",
  to: "",
};

function getActivityIcon(action: string) {
  if (action === "auth.logout" || action === "auth.device_logout") return LogOut;
  if (action === "auth.failed" || action === "auth.second_factor_failed") return AlertTriangle;
  if (action.startsWith("auth.mfa") || action.startsWith("auth.second_factor") || action.startsWith("auth.passkey")) return KeyRound;
  if (action.startsWith("auth.")) return LogIn;
  if (action.startsWith("domain.")) return Globe2;
  if (action.startsWith("mailbox.") || action.startsWith("email.")) return Mail;
  if (action.startsWith("account.")) return Users;
  if (action.startsWith("permission.")) return ShieldCheck;
  if (action.startsWith("settings.")) return Settings;
  return ActivityIcon;
}

function getBadgeVariant(action: string): "outline" | "warning" | "success" {
  if (action.endsWith(".failed") || action.includes("delete") || action.includes("disable") || action.includes("revoked")) {
    return "warning";
  }
  if (action.endsWith(".verified") || action === "auth.login" || action.endsWith(".create") || action.endsWith(".restore")) {
    return "success";
  }
  return "outline";
}

export default function ActivityPage() {
  const { t } = useLanguage();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const currentCursor = cursorStack.at(-1) ?? null;

  const queryFilters: ActivityFilters = {
    ...filters,
    cursor: currentCursor,
    limit: 50,
  };

  const activity = useQuery({
    queryKey: ["activity", queryFilters],
    queryFn: () => fetchActivity(queryFilters),
  });

  const hasActiveFilters = Boolean(
    filters.action || filters.email || filters.resource || filters.from || filters.to || cursorStack.length > 0,
  );

  function updateFilter<K extends keyof typeof INITIAL_FILTERS>(key: K, value: (typeof INITIAL_FILTERS)[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCursorStack([]);
  }

  function resetFilters() {
    setFilters(INITIAL_FILTERS);
    setCursorStack([]);
  }

  const rows = activity.data?.activities ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t("activity.title")} description={t("activity.description")} />

      <Panel padding="md">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Event" htmlFor="activity-action-filter" spacing="sm">
            <Select
              id="activity-action-filter"
              value={filters.action}
              onChange={(event) => updateFilter("action", event.target.value)}
            >
              {ACTIVITY_ACTION_OPTIONS.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="User email" htmlFor="activity-email-filter" spacing="sm">
            <Input
              id="activity-email-filter"
              type="search"
              placeholder="actor or target email"
              value={filters.email}
              onChange={(event) => updateFilter("email", event.target.value)}
            />
          </Field>

          <Field label="Resource" htmlFor="activity-resource-filter" spacing="sm">
            <Input
              id="activity-resource-filter"
              type="search"
              placeholder="domain, mailbox, setting"
              value={filters.resource}
              onChange={(event) => updateFilter("resource", event.target.value)}
            />
          </Field>

          <Field label="From" htmlFor="activity-from-filter" spacing="sm">
            <Input
              id="activity-from-filter"
              type="date"
              value={filters.from}
              onChange={(event) => updateFilter("from", event.target.value)}
            />
          </Field>

          <Field label="To" htmlFor="activity-to-filter" spacing="sm">
            <Input
              id="activity-to-filter"
              type="date"
              value={filters.to}
              onChange={(event) => updateFilter("to", event.target.value)}
            />
          </Field>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset filters
            </Button>
          </div>
        )}
      </Panel>

      {activity.isError && (
        <Alert tone="danger" role="alert">
          {activity.error instanceof Error ? activity.error.message : "Failed to load activity"}
        </Alert>
      )}

      <Panel asChild padding="none" className="overflow-x-auto">
        <section role="region" tabIndex={0} aria-label={t("activity.title")}>
          <table className="w-full table-fixed text-left">
            <thead className="border-b border-line-subtle bg-surface-subtle text-xs font-semibold uppercase tracking-wide text-fg-muted">
              <tr>
                <th scope="col" className="w-48 px-5 py-3">{t("activity.col.activity")}</th>
                <th scope="col" className="px-5 py-3">{t("activity.col.user")}</th>
                <th scope="col" className="w-64 px-5 py-3">{t("activity.col.device")}</th>
                <th scope="col" className="w-48 px-5 py-3">{t("activity.col.time")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {activity.isLoading &&
                Array.from({ length: 7 }, (_, index) => (
                  <tr key={index}>
                    <td className="px-5 py-4">
                      <Skeleton className="h-6 w-28" />
                    </td>
                    <td className="px-5 py-4">
                      <Skeleton className="h-9 w-48" />
                    </td>
                    <td className="px-5 py-4">
                      <Skeleton className="h-9 w-40" />
                    </td>
                    <td className="px-5 py-4">
                      <Skeleton className="h-4 w-32" />
                    </td>
                  </tr>
                ))}
              {!activity.isLoading && rows.length === 0 && (
                <tr>
                  <EmptyState asChild>
                    <td colSpan={4}>{t("activity.none")}</td>
                  </EmptyState>
                </tr>
              )}
              {rows.map((log) => {
                const metadata = getActivityMetadata(log);
                const Icon = getActivityIcon(log.action);
                const resource = formatActivityResource(log, metadata);
                const primaryEmail = log.actorEmail ?? log.targetEmail ?? metadata.email ?? t("activity.unknownEmail");
                const secondaryTarget = log.targetEmail && log.actorEmail && log.targetEmail !== log.actorEmail ? log.targetEmail : null;
                return (
                  <tr key={log.id} className="align-top hover:bg-surface-subtle">
                    <td className="px-5 py-4">
                      <Badge variant={getBadgeVariant(log.action)} className="gap-1">
                        <Icon className="h-3 w-3" />
                        {getActivityLabel(log.action, t)}
                      </Badge>
                    </td>
                    <td className="px-5 py-4">
                      <p className="flex flex-col truncate text-sm text-fg">
                        <span>{primaryEmail}</span>
                      </p>
                      <small className="text-fg-muted">
                        {secondaryTarget ? `Target: ${secondaryTarget}` : `${metadata.city || t("activity.unknownCity")} • ${metadata.country || t("activity.unknownCountry")}`}
                      </small>
                    </td>
                    <td className="px-5 py-4">
                      <p className="flex flex-col truncate font-mono text-xs text-fg">
                        {resource ?? metadata.device ?? t("activity.unknownDevice")}
                      </p>
                      <small className="text-fg-muted">
                        {metadata.reason
                          ? metadata.reason.replace(/_/g, " ")
                          : `${metadata.platform || t("activity.unknownPlatform")} • ${metadata.ipAddress ?? t("activity.unknownIp")}`}
                      </small>
                    </td>
                    <td className="px-5 py-4 text-sm text-fg-muted">
                      {formatActivityDate(log.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </Panel>

      {(cursorStack.length > 0 || activity.data?.hasMore) && (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cursorStack.length === 0 || activity.isFetching}
            onClick={() => setCursorStack((prev) => prev.slice(0, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!activity.data?.hasMore || !activity.data?.nextCursor || activity.isFetching}
            onClick={() => {
              const next = activity.data?.nextCursor;
              if (next) setCursorStack((prev) => [...prev, next]);
            }}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
