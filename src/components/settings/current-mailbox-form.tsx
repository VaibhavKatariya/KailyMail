"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { Save } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { useSelectedMailbox } from "@/components/mailbox-provider";
import { Button, Field, Input, PageHeader, Panel, Skeleton } from "@/design-system";
import { ProfileAvatarForm } from "./profile-avatar-form";
import { getMailboxAddress, updateCurrentMailboxName } from "./utils";

export function CurrentMailboxForm() {
	const { t } = useLanguage();
	const { selectedMailbox, setSelectedMailbox, isLoading } = useSelectedMailbox();
	const [displayName, setDisplayName] = useState(selectedMailbox?.displayName ?? "");
	const [savedDisplayName, setSavedDisplayName] = useState(selectedMailbox?.displayName ?? "");
	const [status, setStatus] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [syncedMailbox, setSyncedMailbox] = useState({ id: selectedMailbox?.id, displayName: selectedMailbox?.displayName });

	if (syncedMailbox.id !== selectedMailbox?.id || syncedMailbox.displayName !== selectedMailbox?.displayName) {
		const nextName = selectedMailbox?.displayName ?? "";
		setSyncedMailbox({ id: selectedMailbox?.id, displayName: selectedMailbox?.displayName });
		setDisplayName(nextName);
		setSavedDisplayName(nextName);
		setStatus(null);
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!selectedMailbox) return;

		setSaving(true);
		setStatus(null);
		try {
			const updated = await updateCurrentMailboxName(selectedMailbox.id, displayName);
			setSelectedMailbox(updated);
			setSavedDisplayName(updated.displayName ?? "");
			setDisplayName(updated.displayName ?? "");
			setStatus(t("common.saved"));
		} catch (err) {
			setStatus(err instanceof Error ? err.message : t("settings.mailbox.updateFailed"));
		} finally {
			setSaving(false);
		}
	}

	if (isLoading) {
		return (
			<div className="space-y-6">
				<Skeleton className="h-8 w-32" />
				<Panel className="space-y-4">
					<Skeleton className="h-4 w-24" />
					<Skeleton className="h-10 w-full" />
					<Skeleton className="h-9 w-28" />
				</Panel>
			</div>
		);
	}

	if (!selectedMailbox) {
		return (
			<div className="space-y-6">
				<PageHeader title={t("settings.mailbox.title")} />
				<Panel className="text-sm text-fg-muted">
					{t("settings.mailbox.selectToView")}
				</Panel>
			</div>
		);
	}

	const address = getMailboxAddress(selectedMailbox);
	const hasChanges = displayName.trim() !== savedDisplayName;

	return (
		<div className="space-y-8">
			<PageHeader title={t("settings.mailbox.title")} description={address} />

			<Panel className="space-y-6">
				<ProfileAvatarForm
					mailboxId={selectedMailbox.id}
					initialHasAvatar={!!selectedMailbox.hasAvatar}
					name={selectedMailbox.displayName || selectedMailbox.localPart}
					colorSeed={address}
				/>
				<form onSubmit={onSubmit} className="space-y-4">
					<Field label={t("common.name")} htmlFor="displayName" spacing="md">
						<Input
							id="displayName"
							value={displayName}
							onChange={(event) => setDisplayName(event.target.value)}
							placeholder={selectedMailbox.localPart}
							disabled={saving}
						/>
					</Field>
					<div className="flex items-center gap-3">
						<Button type="submit" disabled={saving || !hasChanges}>
							<Save className="h-4 w-4" />
							{saving ? t("common.saving") : t("settings.mailbox.saveChanges")}
						</Button>
						{status && <p role="status" className="text-sm text-fg-muted">{status}</p>}
					</div>
				</form>
			</Panel>
		</div>
	);
}
