"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Plus, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, IconButton, Input, Label, PageHeader, Panel, SectionHeading, Select } from "@/design-system";
import type { ManagedAccount, ManagedDomain, ManagedMailbox } from "../types";
import {
  addManagedMailbox,
  fetchManagedAccount,
  fetchManagedDomains,
  fetchManagedMailboxes,
  removeManagedMailbox,
} from "../utils";

export default function AccountMailboxesPage() {
  const { t } = useLanguage();
  const { id } = useParams<{ id: string }>();
  const [account, setAccount] = useState<ManagedAccount | null>(null);
  const [mailboxes, setMailboxes] = useState<ManagedMailbox[]>([]);
  const [domains, setDomains] = useState<ManagedDomain[]>([]);
  const [localPart, setLocalPart] = useState("");
  const [domainId, setDomainId] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function fetchAll() {
    return Promise.all([
      fetchManagedAccount(id),
      fetchManagedMailboxes(id),
      fetchManagedDomains(),
    ]);
  }

  function applyLoaded([nextAccount, nextMailboxes, nextDomains]: Awaited<ReturnType<typeof fetchAll>>) {
    setAccount(nextAccount);
    setMailboxes(nextMailboxes);
    setDomains(nextDomains);
    setDomainId((current) => current || nextDomains[0]?.id || "");
  }

  async function load() {
    applyLoaded(await fetchAll());
  }

  useEffect(() => {
    void fetchAll().then(applyLoaded).catch((error) =>
      setMessage(
        error instanceof Error ? error.message : t("account.mailboxes.loadFailed"),
      ),
    );
  }, [id, t]);

  async function addMailbox(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) return;
    setSaving(true);
    setMessage(null);
    try {
      await addManagedMailbox(account, { domainId, localPart });
      setLocalPart("");
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : t("account.mailboxes.addFailed"),
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeMailbox(mailboxId: string) {
    setMessage(null);
    try {
      await removeManagedMailbox(mailboxId);
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : t("account.mailboxes.removeFailed"),
      );
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("account.mailboxes.title")}
        description={t("account.mailboxes.manage", { name: account?.name ?? t("account.password.thisAccount") })}
      />
      <Panel asChild className="space-y-5">
        <section>
          <SectionHeading level={3} title={t("account.mailboxes.current")} />
          <div className="space-y-2">
            {mailboxes.map((mailbox) => (
              <div
                key={mailbox.id}
                className="flex items-center justify-between rounded-xl border border-line bg-surface-subtle px-4 py-3"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-fg">
                    {mailbox.displayName || mailbox.localPart}
                  </span>
                  <span className="block truncate font-mono text-xs text-fg-muted">
                    {mailbox.localPart}@{mailbox.hostname}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/mailboxes/${mailbox.id}`} aria-label={`${t("mailbox.title")}: ${mailbox.localPart}@${mailbox.hostname}`}>
                    {t("mailbox.title")}
                  </Link>
                </Button>
                <IconButton
                  type="button"
                  onClick={() => void removeMailbox(mailbox.id)}
                  aria-label={t("account.mailboxes.removeInbox")}
                >
                  <Trash2 className="h-4 w-4 text-danger-text" />
                </IconButton>
                </span>
              </div>
            ))}
            {account && mailboxes.length === 0 && (
              <p className="text-sm text-fg-muted">{t("account.mailboxes.none")}</p>
            )}
          </div>
          <div className="border-t border-line-subtle pt-6">
            <SectionHeading level={3} title={t("account.mailboxes.addTitle")} description={t("account.mailboxes.addDescription")} />
            <form onSubmit={addMailbox} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="inbox-name">{t("account.mailboxes.inboxName")}</Label>
                  <Input
                    id="inbox-name"
                    value={localPart}
                    onChange={(event) => setLocalPart(event.target.value)}
                    placeholder={t("account.mailboxes.inboxPlaceholder")}
                    className="font-mono"
                    disabled={!account || saving}
                    maxLength={64}
                    required
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="inbox-domain">{t("account.mailboxes.domain")}</Label>
                  <Select
                    id="inbox-domain"
                    value={domainId}
                    onChange={(event) => setDomainId(event.target.value)}
                    className="min-w-0 font-mono text-sm"
                    disabled={!account || domains.length === 0 || saving}
                    required
                  >
                    {domains.length === 0 && <option value="">{t("account.mailboxes.noDomains")}</option>}
                    {domains.map((domain) => (
                      <option key={domain.id} value={domain.id}>
                        {domain.hostname}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              {domainId && (
                <p className="break-all text-sm text-fg-muted">
                  {t("account.mailboxes.address")} <span className="font-mono font-medium text-fg">{localPart || t("account.mailboxes.inboxPlaceholder")}@{domains.find((domain) => domain.id === domainId)?.hostname}</span>
                </p>
              )}
              <Button type="submit" disabled={!account || !domainId || !localPart.trim() || saving}>
                <Plus className="h-4 w-4" />
                {saving ? t("account.mailboxes.adding") : t("account.mailboxes.add")}
              </Button>
            </form>
          </div>
        </section>
      </Panel>
      {message && <p role="status" className="text-sm text-fg-muted">{message}</p>}
    </div>
  );
}
