"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  DatabaseBackup,
  Download,
  MoreVertical,
  Play,
  RefreshCw,
  Save,
  Settings,
  Trash2,
  Upload,
} from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import {
  Alert,
  Badge,
  Button,
  confirmDestructive,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Panel,
  SectionHeading,
  Select,
  SkeletonRows,
  Switch,
} from "@/design-system";
import { BACKUP_TABLE_GROUPS } from "@/lib/backups/table-groups";
import type { TranslationKey } from "@/lib/i18n/types";
import type { BackupItem, BackupSettings } from "./types";
import {
  WEEKDAYS,
  downloadBackup,
  fetchBackups,
  formatBackupDate,
  formatBackupSize,
  getStatusClass,
  removeBackup,
  restoreBackup,
  saveBackupSettings,
  startBackup,
} from "./utils";

export default function BackupsPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const restoreInput = useRef<HTMLInputElement | null>(null);
  const savedSettings = useRef<BackupSettings | null>(null);
  // Local edits to the backup settings; until the first edit the loaded settings are shown.
  const [editedSettings, setSettings] = useState<BackupSettings | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const backups = useQuery({
    queryKey: ["backups"],
    queryFn: fetchBackups,
    refetchInterval: (query) =>
      query.state.data?.backups.some(
        (backup) => backup.status === "queued" || backup.status === "running",
      )
        ? 5000
        : false,
  });

  const settings = editedSettings ?? backups.data?.settings ?? null;
  const lastSavedSettings = () => savedSettings.current ?? backups.data?.settings ?? null;

  const saveSettings = useMutation({
    mutationFn: saveBackupSettings,
    onSuccess: (_data, nextSettings) => {
      savedSettings.current = nextSettings;
      setSettingsOpen(false);
      return queryClient.invalidateQueries({ queryKey: ["backups"] });
    },
  });

  const autoSaveSettings = useMutation({
    mutationFn: saveBackupSettings,
    onMutate: (nextSettings) => setSettings(nextSettings),
    onSuccess: (_data, nextSettings) => { savedSettings.current = nextSettings; },
    onError: () => { const saved = lastSavedSettings(); if (saved) setSettings(saved); },
  });

  const runBackup = useMutation({
    mutationFn: startBackup,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["backups"] }),
  });

  const deleteBackup = useMutation({
    mutationFn: removeBackup,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["backups"] }),
  });

  const download = useMutation({ mutationFn: downloadBackup });
  const restore = useMutation({
    mutationFn: restoreBackup,
    onSuccess: () => window.location.assign("/login"),
  });
  const error =
    backups.error ||
    saveSettings.error ||
    autoSaveSettings.error ||
    runBackup.error ||
    deleteBackup.error ||
    download.error ||
    restore.error;
  const configuration = backups.data?.configuration;
  const backupConfigured = configuration?.configured === true;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <PageHeader eyebrow="Backups" title={t("backups.title")} description={t("backups.description")} />
        <div className="flex items-center gap-2">
          <Input
            ref={restoreInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file || !await confirmDestructive(t("backups.restoreConfirm"))) return;
              restore.mutate(file);
            }}
          />
          <Button onClick={() => runBackup.mutate()} disabled={runBackup.isPending || !backupConfigured}>
            <Play size={18} />
            {runBackup.isPending ? t("backups.starting") : t("backups.backUp")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="icon" aria-label={t("backups.actions")}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="min-w-48">
              <DropdownMenuItem
                disabled={restore.isPending}
                onSelect={() => restoreInput.current?.click()}
                icon={<Upload className="h-4 w-4" />}
              >
                {restore.isPending ? t("backups.restoring") : t("backups.restore")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!settings || autoSaveSettings.isPending}
                onSelect={() => setSettingsOpen(true)}
                icon={<Settings className="h-4 w-4" />}
              >
                {t("backups.settings")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("backups.tablesTitle")}</DialogTitle>
            <DialogDescription>{t("backups.tablesDescription")}</DialogDescription>
          </DialogHeader>
          {settings && <div className="space-y-5">
            <div className="divide-y divide-line-subtle">
              {BACKUP_TABLE_GROUPS.map((group) => {
                const enabled = !settings.excludedTableGroups.includes(group.id);
                const lastEnabled = enabled && settings.excludedTableGroups.length === BACKUP_TABLE_GROUPS.length - 1;
                return <div key={group.id} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0"><p className="text-sm font-medium text-fg">{group.label}</p><p className="mt-1 break-words font-mono text-xs text-fg-muted">{t("backups.tables", { list: group.tables.join(", ") })}</p></div>
                  <Switch checked={enabled} disabled={lastEnabled} onCheckedChange={(checked) => setSettings({ ...settings, excludedTableGroups: checked ? settings.excludedTableGroups.filter((id) => id !== group.id) : [...settings.excludedTableGroups, group.id] })} aria-label={t("backups.backUpGroup", { group: group.label })} />
                </div>;
              })}
            </div>
            {saveSettings.error && <Alert tone="danger" role="alert">{saveSettings.error instanceof Error ? saveSettings.error.message : t("backups.saveSettingsFailed")}</Alert>}
            <Button onClick={() => saveSettings.mutate(settings)} disabled={saveSettings.isPending}><Save className="h-4 w-4" />{saveSettings.isPending ? t("common.saving") : t("backups.saveSettings")}</Button>
          </div>}
        </DialogContent>
      </Dialog>

      {error && (
        <Alert tone="danger" role="alert">
          {error instanceof Error ? error.message : t("backups.operationFailed")}
        </Alert>
      )}

      {configuration && !configuration.configured && (
        <Alert tone="warning" shape="banner" className="space-y-4 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-base font-semibold">
                {t("backups.setupTitle")}
              </p>
              <p className="mt-1 text-sm opacity-90">
                {t("backups.setupDescription")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {configuration.missing.map((item) => (
              <Badge
                key={item}
                variant="warning"
                className="font-mono"
              >
                {item}
              </Badge>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="ml-auto"
              disabled={backups.isFetching}
              onClick={() => void backups.refetch()}
            >
              <RefreshCw
                className={`h-4 w-4 ${backups.isFetching ? "animate-spin" : ""}`}
              />
              {t("backups.checkAgain")}
            </Button>
          </div>
        </Alert>
      )}

      <Panel className="space-y-5">
        <SectionHeading level={2} title={t("backups.automatic")} description={t("backups.scheduleNote")} />
        <div className="space-y-5">
          {settings && (
            <>
              <div className="flex items-center justify-between gap-4 border-t border-line-subtle pt-5">
                <Label htmlFor="automatic-backup-switch">{t("backups.enableAutomatic")}</Label>
                <Switch
                  id="automatic-backup-switch"
                  checked={settings.enabled}
                  disabled={autoSaveSettings.isPending}
                  onCheckedChange={(enabled) => autoSaveSettings.mutate({ ...settings, enabled })}
                />
              </div>
              {settings.enabled && (
                <>
                  <div className="grid gap-4">
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="schedule-type" className="flex-1">{t("backups.frequency")}</Label>
                      <Select
                        id="schedule-type"
                        value={settings.scheduleType}
                        containerClassName="w-1/2 max-w-52 shrink-0 text-sm"
                        disabled={autoSaveSettings.isPending}
                        onChange={(event) => {
                          const scheduleType = event.target
                            .value as BackupSettings["scheduleType"];
                          autoSaveSettings.mutate({
                            ...settings,
                            scheduleType,
                            scheduleValue:
                              scheduleType === "weekly"
                                ? 1
                                : scheduleType === "monthly"
                                  ? 1
                                  : null,
                          });
                        }}
                        className="px-3 py-2"
                      >
                        <option value="daily">{t("backups.daily")}</option>
                        <option value="weekly">{t("backups.weekly")}</option>
                        <option value="monthly">{t("backups.monthly")}</option>
                      </Select>
                    </div>

                    {settings.scheduleType === "weekly" && (
                      <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="weekday">{t("backups.dayOfWeek")}</Label>
                        <Select
                          id="weekday"
                          value={settings.scheduleValue ?? 1}
                          containerClassName="w-1/2 max-w-52 shrink-0"
                          disabled={autoSaveSettings.isPending}
                          onChange={(event) =>
                            autoSaveSettings.mutate({
                              ...settings,
                              scheduleValue: Number(event.target.value),
                            })
                          }
                          className="px-3 py-2 text-sm"
                        >
                          {WEEKDAYS.map((day) => (
                            <option key={day.value} value={day.value}>
                              {t(day.labelKey)}
                            </option>
                          ))}
                        </Select>
                      </div>
                    )}

                    {settings.scheduleType === "monthly" && (
                      <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="month-day">{t("backups.dayOfMonth")}</Label>
                        <Input
                          id="month-day"
                          className="w-1/2 max-w-52 shrink-0"
                          type="number"
                          min={1}
                          max={28}
                          value={settings.scheduleValue ?? 1}
                          disabled={autoSaveSettings.isPending}
                          onChange={(event) =>
                            setSettings({
                              ...settings,
                              scheduleValue: Number(event.target.value),
                            })
                          }
                          onBlur={(event) => {
                            if (event.currentTarget.checkValidity()) autoSaveSettings.mutate(settings);
                            else setSettings({ ...settings, scheduleValue: lastSavedSettings()?.scheduleValue ?? 1 });
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid gap-4 border-t border-line-subtle pt-5">
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="retention-switch">{t("backups.deleteOld")}</Label>
                      <Switch
                        id="retention-switch"
                        checked={settings.retentionEnabled}
                        disabled={autoSaveSettings.isPending}
                        onCheckedChange={(retentionEnabled) =>
                          autoSaveSettings.mutate({
                            ...settings,
                            retentionEnabled,
                          })
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="retention-days">
                        {t("backups.deleteOlderThan")}
                      </Label>
                      <div className="relative flex w-1/2 max-w-52 shrink-0 items-center gap-2">
                        <Input
                          id="retention-days"
                          className="min-w-0"
                          type="number"
                          min={1}
                          max={3650}
                          value={settings.retentionDays}
                          disabled={!settings.retentionEnabled || autoSaveSettings.isPending}
                          onChange={(event) =>
                            setSettings({
                              ...settings,
                              retentionDays: Number(event.target.value),
                            })
                          }
                          onBlur={(event) => {
                            if (event.currentTarget.checkValidity()) autoSaveSettings.mutate(settings);
                            else setSettings({ ...settings, retentionDays: lastSavedSettings()?.retentionDays ?? 30 });
                          }}
                        />
                        <span className="absolute right-6 z-10 text-sm text-fg-muted">{t("backups.days")}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </Panel>

      <Panel asChild padding="none" className="overflow-x-auto">
        <section>
          <div className="flex items-center gap-3 border-b border-line-subtle px-5 py-4">
            <DatabaseBackup className="h-5 w-5 text-fg-muted" />
            <h2 className="font-semibold tracking-tight text-fg">{t("backups.history")}</h2>
          </div>
          <div className="min-w-[680px]">
            <div className="grid grid-cols-[1fr_110px_110px_170px_120px] gap-4 border-b border-line-subtle bg-surface-subtle px-5 py-2.5 text-xs font-medium uppercase tracking-wide text-fg-muted">
              <span>{t("backups.col.file")}</span>
              <span>{t("backups.col.status")}</span>
              <span>{t("backups.col.size")}</span>
              <span>{t("backups.col.created")}</span>
              <span>{t("backups.col.actions")}</span>
            </div>
            {backups.isLoading && <SkeletonRows count={5} />}
            {!backups.isLoading && (backups.data?.backups ?? []).length === 0 && (
              <EmptyState>{t("backups.none")}</EmptyState>
            )}
            {(backups.data?.backups ?? []).map((backup: BackupItem) => (
              <div
                key={backup.id}
                className="grid grid-cols-[1fr_110px_110px_170px_120px] items-center gap-4 border-b border-line-subtle px-5 py-3 last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-medium text-fg">
                    {backup.filename ?? backup.id}
                  </p>
                  <p className="truncate text-xs text-fg-muted">
                    {backup.trigger === "manual" ? t("backups.manual") : t("backups.scheduled")}
                    {backup.error ? `: ${backup.error}` : ""}
                  </p>
                </div>
                <Badge variant="outline" className={getStatusClass(backup.status)}>
                  {t(`backups.status.${backup.status}` as TranslationKey)}
                </Badge>
                <span className="text-sm tabular-nums text-fg-body">
                  {formatBackupSize(backup.size)}
                </span>
                <span className="text-sm text-fg-body">
                  {formatBackupDate(backup.createdAt)}
                </span>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    title={t("backups.download")}
                    disabled={backup.status !== "completed" || download.isPending}
                    onClick={() => download.mutate(backup)}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    title={t("backups.delete")}
                    disabled={
                      deleteBackup.isPending ||
                      backup.status === "queued" ||
                      backup.status === "running"
                    }
                    onClick={() => deleteBackup.mutate(backup.id)}
                  >
                    <Trash2 className="h-4 w-4 text-danger-text" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </Panel>
    </div>
  );
}
