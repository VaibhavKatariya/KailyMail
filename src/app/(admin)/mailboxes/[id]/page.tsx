"use client";

import { cn } from "@/lib/utils";
import { useSettingsHeaderClass } from "@/components/settings/settings-heading";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AtSign, Check, Copy, Save, Sparkles, Trash2, UserPlus } from "@/components/icons";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { useSettingsModal } from "@/components/settings/settings-modal-context";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  confirmDestructive,
  IconButton,
  InfoRow,
  Input,
  Label,
  Panel,
  SectionHeading,
  Select,
  Skeleton,
  Switch,
} from "@/design-system";
import type { SharedInboxPermission } from "./types";
import {
  createMailboxAlias,
  deleteMailbox,
  deleteMailboxAlias,
  fetchMailbox,
  fetchMailboxAliases,
  fetchSharedInboxAccess,
  getMailboxAddress,
  grantSharedInboxAccess,
  revokeSharedInboxAccess,
  SHARED_INBOX_PERMISSIONS,
  updateMailboxAlias,
  updateMailboxSettings,
  updateSharedInboxAccess,
} from "./utils";
import { getMailboxesBase } from "../utils";
import MailboxAvatarForm from "./MailboxAvatarForm";

export default function MailboxSettingsPage() {
	const headerClass = useSettingsHeaderClass();
  const { t } = useLanguage();
  const params = useParams<{ id: string }>();
  const settingsModal = useSettingsModal();
  const mailboxId = settingsModal?.mailboxId ?? params.id;
  const qc = useQueryClient();
  const [displayName, setDisplayName] = useState("");
  const [useAllDomains, setUseAllDomains] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedPermission, setSelectedPermission] = useState<SharedInboxPermission>("read_only");
  const [aliasLocalPart, setAliasLocalPart] = useState("");
  const [aliasDomainId, setAliasDomainId] = useState("");
  const [aliasLabel, setAliasLabel] = useState("");
  const [copiedAliasId, setCopiedAliasId] = useState<string | null>(null);

  const mailbox = useQuery({
    queryKey: ["mailbox", mailboxId],
    queryFn: () => fetchMailbox(mailboxId),
    enabled: !!mailboxId,
  });

  // Copy each newly loaded mailbox into the form fields.
  const [syncedMailbox, setSyncedMailbox] = useState<typeof mailbox.data>(undefined);
  if (mailbox.data !== syncedMailbox) {
    setSyncedMailbox(mailbox.data);
    if (mailbox.data) {
      setDisplayName(mailbox.data.displayName ?? "");
      setUseAllDomains(mailbox.data.useAllDomains);
      setAliasDomainId(aliasDomainId || mailbox.data.domainId);
    }
  }

  const updateName = useMutation({
    mutationFn: () => updateMailboxSettings(mailboxId, { displayName, useAllDomains }),
    onSuccess: (updatedMailbox) => {
      qc.setQueryData(["mailbox", mailboxId], updatedMailbox);
      qc.invalidateQueries({ queryKey: ["mailboxes"] });
    },
  });

  const router = useRouter();
  const routeBase = getMailboxesBase(usePathname());
  const base = settingsModal?.mailboxesBase ?? routeBase;
  const removeMailbox = useMutation({
    mutationFn: () => deleteMailbox(mailboxId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["mailboxes"] });
      router.push(base);
    },
  });

  const aliases = useQuery({
    queryKey: ["mailbox", mailboxId, "aliases"],
    queryFn: () => fetchMailboxAliases(mailboxId),
    enabled: !!mailboxId,
  });
  const addAlias = useMutation({
    mutationFn: () =>
      createMailboxAlias(mailboxId, {
        domainId: aliasDomainId,
        localPart: aliasLocalPart.trim(),
        label: aliasLabel.trim() || undefined,
      }),
    onSuccess: async () => {
      setAliasLocalPart("");
      setAliasLabel("");
      await qc.invalidateQueries({ queryKey: ["mailbox", mailboxId, "aliases"] });
    },
  });
  const generateAlias = useMutation({
    mutationFn: () =>
      createMailboxAlias(mailboxId, {
        domainId: aliasDomainId,
        generate: true,
        label: aliasLabel.trim() || undefined,
      }),
    onSuccess: async () => {
      setAliasLabel("");
      await qc.invalidateQueries({ queryKey: ["mailbox", mailboxId, "aliases"] });
    },
  });
  const updateAlias = useMutation({
    mutationFn: (input: { aliasId: string; enabled?: boolean; label?: string | null }) =>
      updateMailboxAlias(mailboxId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mailbox", mailboxId, "aliases"] }),
  });
  const removeAlias = useMutation({
    mutationFn: (aliasId: string) => deleteMailboxAlias(mailboxId, aliasId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mailbox", mailboxId, "aliases"] }),
  });

  function copyAlias(aliasId: string, address: string) {
    void navigator.clipboard?.writeText(address);
    setCopiedAliasId(aliasId);
    setTimeout(() => setCopiedAliasId((current) => (current === aliasId ? null : current)), 1500);
  }

  const sharedAccess = useQuery({
    queryKey: ["mailbox", mailboxId, "access"],
    queryFn: () => fetchSharedInboxAccess(mailboxId),
    enabled: mailbox.data?.canManageSharing === true,
  });
  const addMember = useMutation({
    mutationFn: () => grantSharedInboxAccess(mailboxId, selectedUserId, selectedPermission),
    onSuccess: async () => {
      setSelectedUserId("");
      setSelectedPermission("read_only");
      await qc.invalidateQueries({ queryKey: ["mailbox", mailboxId, "access"] });
    },
  });
  const updateMember = useMutation({
    mutationFn: (input: { userId: string; permission: SharedInboxPermission }) =>
      updateSharedInboxAccess(mailboxId, input.userId, input.permission),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mailbox", mailboxId, "access"] }),
  });
  const removeMember = useMutation({
    mutationFn: (userId: string) => revokeSharedInboxAccess(mailboxId, userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mailbox", mailboxId, "access"] }),
  });

  const address = mailbox.data ? getMailboxAddress(mailbox.data) : "";

  return (
    <div className="space-y-6">
      <div className={cn("flex items-start justify-between gap-4", headerClass)}>
        <div className="min-w-0">
          <h1 className={settingsModal ? "truncate text-xl font-semibold tracking-tight text-fg" : "truncate text-2xl font-semibold tracking-tight text-fg md:text-3xl"}>
            {t("mailbox.title")}
          </h1>
          {address ? (
            <p className="mt-1 truncate font-mono text-sm text-fg-muted">
              {address}
            </p>
          ) : (
            <Skeleton className="mt-2 h-4 w-52" />
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {mailbox.data?.type === "shared" && (
            <Badge variant="secondary">{t("mailboxes.shared")}</Badge>
          )}
          {mailbox.data?.isPrimary && (
            <Badge variant="secondary">{t("mailbox.primary")}</Badge>
          )}
        </div>
      </div>

      {mailbox.isError && (
        <Alert tone="danger" role="alert">
          {mailbox.error instanceof Error
            ? mailbox.error.message
            : t("mailbox.loadFailed")}
        </Alert>
      )}

      <Panel className="space-y-5">
        <SectionHeading level={2} title={t("mailbox.account")} />
        <div className="space-y-4">
          {mailbox.data ? (
            <MailboxAvatarForm
              mailboxId={mailbox.data.id}
              hasAvatar={!!mailbox.data.hasAvatar}
              name={mailbox.data.displayName || mailbox.data.localPart}
            />
          ) : (
            <Skeleton className="h-24 w-24 rounded-full" />
          )}

          <div className="space-y-2">
            <Label htmlFor="displayName">{t("common.name")}</Label>
            <Input
              id="displayName"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder={mailbox.data?.localPart ?? t("mailboxes.namePlaceholder")}
              disabled={mailbox.isLoading || updateName.isPending}
            />
          </div>
          <InfoRow asChild>
            <label className="cursor-pointer">
              <Checkbox
                checked={useAllDomains}
                onChange={(event) => setUseAllDomains(event.target.checked)}
                disabled={mailbox.isLoading || updateName.isPending}
              />
              <span>
                <span className="block text-sm font-medium text-fg">{t("aliases.useAll")}</span>
                <span className="mt-1 block text-sm text-fg-muted">
                  {t("mailbox.useAllHint")}
                </span>
              </span>
            </label>
          </InfoRow>
          {updateName.isError && (
            <Alert tone="danger" role="alert">
              {updateName.error instanceof Error
                ? updateName.error.message
                : t("mailbox.updateFailed")}
            </Alert>
          )}
          {updateName.isSuccess && (
            <p className="text-sm text-success">{t("mailbox.saved")}</p>
          )}
          <Button
            onClick={() => updateName.mutate()}
            disabled={mailbox.isLoading || updateName.isPending}
          >
            <Save className="h-4 w-4" />
            {updateName.isPending ? t("common.saving") : t("settings.mailbox.saveChanges")}
          </Button>
        </div>
      </Panel>

      <Panel className="space-y-5">
        <SectionHeading level={2} title={t("mailbox.aliases")} description={t("mailbox.aliasesDescription")} />
        <div className="space-y-4">
          {aliases.isLoading && <Skeleton className="h-12 w-full rounded-xl" />}
          {(aliases.data?.aliases ?? []).map((alias) => {
            const address = `${alias.localPart}@${alias.hostname}`;
            return (
              <div
                key={alias.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <AtSign className="h-4 w-4 shrink-0 text-fg-muted" />
                  <p
                    className={`truncate font-mono text-sm font-medium ${
                      alias.enabled ? "text-fg" : "text-fg-muted line-through"
                    }`}
                  >
                    {address}
                  </p>
                  {alias.masked && <Badge variant="secondary">{t("mailbox.masked")}</Badge>}
                  {alias.label && (
                    <span className="truncate text-sm text-fg-muted">{alias.label}</span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton
                    type="button"
                    aria-label={t("mailbox.copyAddress", { address })}
                    onClick={() => copyAlias(alias.id, address)}
                  >
                    {copiedAliasId === alias.id ? (
                      <Check className="h-4 w-4 text-success" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </IconButton>
                  <Switch
                    checked={alias.enabled}
                    disabled={updateAlias.isPending}
                    aria-label={t(alias.enabled ? "mailbox.disableAlias" : "mailbox.enableAlias", { address })}
                    onCheckedChange={(enabled) => updateAlias.mutate({ aliasId: alias.id, enabled })}
                  />
                  <IconButton
                    type="button"
                    aria-label={t("mailbox.removeAddress", { address })}
                    disabled={removeAlias.isPending}
                    onClick={() => removeAlias.mutate(alias.id)}
                  >
                    <Trash2 className="h-4 w-4 text-danger-text" />
                  </IconButton>
                </div>
              </div>
            );
          })}
          {aliases.data && aliases.data.aliases.length === 0 && (
            <p className="rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-fg-muted">
              {t("mailbox.noAliases")}
            </p>
          )}
          {aliases.isError && (
            <Alert tone="danger" role="alert">
              {aliases.error instanceof Error
                ? aliases.error.message
                : t("mailbox.aliasesLoadFailed")}
            </Alert>
          )}
          <div className="flex gap-2">
            <Input
              value={aliasLocalPart}
              onChange={(event) => setAliasLocalPart(event.target.value)}
              placeholder={t("mailbox.aliasPlaceholder")}
              className="min-w-0 flex-1 font-mono"
              disabled={addAlias.isPending}
            />
            <Select
              value={aliasDomainId}
              onChange={(event) => setAliasDomainId(event.target.value)}
              className="h-10 min-w-0 flex-1 font-mono text-sm"
              disabled={addAlias.isPending}
            >
              {(aliases.data?.availableDomains ?? []).map((domain) => (
                <option key={domain.id} value={domain.id}>
                  @{domain.hostname}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              disabled={!aliasLocalPart.trim() || !aliasDomainId || addAlias.isPending}
              onClick={() => addAlias.mutate()}
            >
              <AtSign className="h-4 w-4" />
              {addAlias.isPending ? t("account.mailboxes.adding") : t("mailbox.addAlias")}
            </Button>
          </div>
          <div className="flex gap-2">
            <Input
              value={aliasLabel}
              onChange={(event) => setAliasLabel(event.target.value)}
              placeholder={t("mailbox.aliasLabelPlaceholder")}
              className="min-w-0 flex-1"
              disabled={addAlias.isPending || generateAlias.isPending}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!aliasDomainId || generateAlias.isPending || addAlias.isPending}
              onClick={() => generateAlias.mutate()}
            >
              <Sparkles className="h-4 w-4" />
              {generateAlias.isPending ? t("account.mailboxes.adding") : t("mailbox.generateMasked")}
            </Button>
          </div>
          {addAlias.isError && (
            <Alert tone="danger" role="alert">
              {addAlias.error instanceof Error ? addAlias.error.message : t("mailbox.aliasAddFailed")}
            </Alert>
          )}
          {generateAlias.isError && (
            <Alert tone="danger" role="alert">
              {generateAlias.error instanceof Error ? generateAlias.error.message : t("mailbox.aliasAddFailed")}
            </Alert>
          )}
          {updateAlias.isError && (
            <Alert tone="danger" role="alert">
              {updateAlias.error instanceof Error ? updateAlias.error.message : t("mailbox.aliasUpdateFailed")}
            </Alert>
          )}
          {removeAlias.isError && (
            <Alert tone="danger" role="alert">
              {removeAlias.error instanceof Error
                ? removeAlias.error.message
                : t("mailbox.aliasRemoveFailed")}
            </Alert>
          )}
        </div>
      </Panel>

      {mailbox.data?.canManageSharing && (
        <Panel className="space-y-5">
          <SectionHeading level={2} title={t("mailbox.sharedAccess")} description={t("mailbox.sharedAccessDescription")} />
          <div className="space-y-4">
            {sharedAccess.isLoading && <Skeleton className="h-16 w-full rounded-xl" />}
            {(sharedAccess.data?.members ?? []).map((member) => (
              <div
                key={member.userId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-fg">
                    {member.userName}
                  </p>
                  <p className="truncate font-mono text-xs text-fg-muted">{member.userEmail}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Select
                    aria-label={`Permission for ${member.userName}`}
                    value={member.permission}
                    disabled={updateMember.isPending || removeMember.isPending}
                    onChange={(event) =>
                      updateMember.mutate({
                        userId: member.userId,
                        permission: event.target.value as SharedInboxPermission,
                      })
                    }
                    className="h-9 text-sm"
                  >
                    {SHARED_INBOX_PERMISSIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                  <IconButton
                    type="button"
                    aria-label={t("mailbox.removeAddress", { address: member.userName })}
                    disabled={removeMember.isPending || updateMember.isPending}
                    onClick={() => removeMember.mutate(member.userId)}
                  >
                    <Trash2 className="h-4 w-4 text-danger-text" />
                  </IconButton>
                </div>
              </div>
            ))}
            {sharedAccess.data && sharedAccess.data.members.length === 0 && (
              <p className="rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-fg-muted">
                {t("mailbox.noMembers")}
              </p>
            )}
            {sharedAccess.isError && (
              <Alert tone="danger" role="alert">
                {sharedAccess.error instanceof Error
                  ? sharedAccess.error.message
                  : t("mailbox.sharedLoadFailed")}
              </Alert>
            )}
            {updateMember.isError && (
              <Alert tone="danger" role="alert">
                {updateMember.error instanceof Error
                  ? updateMember.error.message
                  : "Failed to update member permission"}
              </Alert>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select
                aria-label={t("mailbox.chooseAccount")}
                value={selectedUserId}
                onChange={(event) => setSelectedUserId(event.target.value)}
                containerClassName="min-w-0 flex-1"
                className="h-10 text-sm"
              >
                <option value="">{t("mailbox.chooseAccount")}</option>
                {(sharedAccess.data?.availableUsers ?? [])
                  .filter(
                    (account) =>
                      !sharedAccess.data?.members.some((member) => member.userId === account.id),
                  )
                  .map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.email})
                    </option>
                  ))}
              </Select>
              <Select
                aria-label="Permission level"
                value={selectedPermission}
                onChange={(event) => setSelectedPermission(event.target.value as SharedInboxPermission)}
                className="h-10 text-sm"
              >
                {SHARED_INBOX_PERMISSIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                disabled={!selectedUserId || addMember.isPending}
                onClick={() => addMember.mutate()}
              >
                <UserPlus className="h-4 w-4" />
                {addMember.isPending ? t("account.mailboxes.adding") : t("mailbox.addUser")}
              </Button>
            </div>
            <p className="text-xs text-fg-muted">
              {SHARED_INBOX_PERMISSIONS.find((option) => option.value === selectedPermission)?.hint}
            </p>
            {addMember.isError && (
              <Alert tone="danger" role="alert">
                {addMember.error instanceof Error ? addMember.error.message : t("mailbox.accountAddFailed")}
              </Alert>
            )}
          </div>
        </Panel>
      )}
      <Panel className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-danger-text">{t("mailbox.dangerZone")}</h2>
          <p className="mt-1 text-sm text-fg-muted">
            {t("mailbox.dangerDescription", { address: address || t("mailbox.thisAddress") })}
          </p>
        </div>
        <div>
          {mailbox.data?.isProtected && <p className="mb-4 text-sm text-fg-muted">{t("mailbox.primaryProtected")}</p>}
          {removeMailbox.isError && (
            <Alert tone="danger" role="alert" className="mb-4">
              {removeMailbox.error instanceof Error
                ? removeMailbox.error.message
                : t("mailbox.deleteFailed")}
            </Alert>
          )}
          <Button
            type="button"
            variant="destructive"
            disabled={!mailbox.data || mailbox.data.isProtected || removeMailbox.isPending}
            onClick={async () => {
              if (!await confirmDestructive(t("mailbox.deleteConfirm", { address }))) return;
              removeMailbox.mutate();
            }}
          >
            <Trash2 className="h-4 w-4" />
            {removeMailbox.isPending ? t("mailbox.deleting") : t("mailbox.delete")}
          </Button>
        </div>
      </Panel>

    </div>
  );
}
