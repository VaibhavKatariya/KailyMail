"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Trash2, Upload } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, Input, Label, PageHeader, Panel, Switch } from "@/design-system";
import { ProgressiveAvatarImage } from "@/components/progressive-avatar-image";
import { useSecurityStatus } from "@/components/settings/security-status-store";
import { StepUpDialog } from "@/components/settings/step-up-dialog";
import { BookingUsernameSection } from "./booking-username-section";
import type { ManagedAccount } from "./types";
import { dispatchProfileAvatarChanged } from "@/lib/profile/avatar-client";
import {
	deleteManagedAccountAvatar,
	fetchManagedAccount,
	getManagedAccountAvatarUrl,
	saveManagedAccount,
	uploadManagedAccountAvatar,
} from "./utils";

/** The server stores a blank address as none, so "" and null are the same saved value. */
function normalizeForwarding(value: string | null | undefined): string | null {
	return value?.trim() || null;
}

export default function AccountDetailsPage() {
	const { t } = useLanguage();
	const { id } = useParams<{ id: string }>();
	const [account, setAccount] = useState<ManagedAccount | null>(null);
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [avatarVersion, setAvatarVersion] = useState(0);
	// The address as stored: changing it asks the administrator to confirm it is them.
	const [savedForwarding, setSavedForwarding] = useState<string | null>(null);
	const [confirmingForwarding, setConfirmingForwarding] = useState(false);
	const { status: securityStatus } = useSecurityStatus();

	useEffect(() => {
		void fetchManagedAccount(id)
			.then((loaded) => {
				setAccount(loaded);
				setSavedForwarding(normalizeForwarding(loaded.forwardingEmail));
			})
			.catch((error) => setMessage(error instanceof Error ? error.message : t("account.loadFailed")));
	}, [id, t]);

	function onSave() {
		if (!account) return;
		if (account.canForwardEmail && normalizeForwarding(account.forwardingEmail) !== savedForwarding) setConfirmingForwarding(true);
		else void saveDetails();
	}

	async function saveDetails(stepUpToken?: string) {
		if (!account) return;
		setSaving(true);
		setMessage(null);
		try {
			await saveManagedAccount(account, stepUpToken);
			setSavedForwarding(normalizeForwarding(account.forwardingEmail));
			setMessage(t("account.updated"));
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("account.updateFailed"));
		} finally {
			setSaving(false);
		}
	}

	async function uploadAvatar(file: File | undefined) {
		if (!file || !account) return;
		try {
			await uploadManagedAccountAvatar(account.id, file);
			setAccount({ ...account, hasAvatar: true });
			const version = Date.now();
			setAvatarVersion(version);
			if (account.isCurrentUser) {
				dispatchProfileAvatarChanged(`/api/profile/avatar?v=${version}`);
			}
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("account.avatarFailed"));
		}
	}

	async function removeAvatar() {
		if (!account) return;
		try {
			await deleteManagedAccountAvatar(account.id);
			setAccount({ ...account, hasAvatar: false });
			setAvatarVersion(0);
			if (account.isCurrentUser) {
				dispatchProfileAvatarChanged(null);
			}
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("avatar.removeFailed"));
		}
	}

	if (!account) return <p className="text-sm text-fg-muted">{message ?? t("account.loadingAccount")}</p>;

	return (
		<div className="space-y-6">
			<PageHeader title={t("account.detailsTitle")} description={t("account.detailsDescription")} />
			<Panel asChild className="space-y-5">
				<section>
					{!account.editable && (
						<p className="rounded-xl border border-line bg-surface-subtle p-4 text-sm text-fg-muted">
							{t("account.noPermission")}
						</p>
					)}
					<div className="flex items-center gap-4">
						<span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-subtle text-xl font-semibold text-fg">
							{account.name.charAt(0).toUpperCase()}
							{account.hasAvatar && (
								<ProgressiveAvatarImage src={getManagedAccountAvatarUrl(id, avatarVersion)} alt="" className="absolute inset-0 h-full w-full object-cover" />
							)}
						</span>
						{account.editable && (
							<div className="flex flex-wrap items-center gap-2">
								<Label className="cursor-pointer">
									<span className="inline-flex h-9 items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm text-fg transition-colors hover:bg-surface-muted">
										<Upload className="h-4 w-4" />
										{t("account.changeAvatar")}
									</span>
									<Input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => void uploadAvatar(event.target.files?.[0])} />
								</Label>
								{account.hasAvatar && (
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void removeAvatar()}
										className="h-9 gap-2 text-danger-text hover:bg-danger-tint hover:text-danger-text"
									>
										<Trash2 className="h-4 w-4" />
										{t("avatar.remove")}
									</Button>
								)}
							</div>
						)}
					</div>
					<div className="space-y-2">
						<Label htmlFor="account-email">{t("auth.email")}</Label>
						<Input id="account-email" value={account.email} readOnly className="bg-surface-subtle font-mono text-fg-muted" />
					</div>
					<div className="space-y-2">
						<Label htmlFor="account-name">{t("common.name")}</Label>
						<Input id="account-name" value={account.name} disabled={!account.editable} onChange={(event) => setAccount({ ...account, name: event.target.value })} />
					</div>
					{account.canForwardEmail && <div className="space-y-2">
						<Label htmlFor="forwarding-email">{t("account.forwardingOptional")}</Label>
						<Input
							id="forwarding-email"
							type="email"
							className="font-mono"
							value={account.forwardingEmail ?? ""}
							disabled={!account.editable}
							onChange={(event) => setAccount({ ...account, forwardingEmail: event.target.value || null })}
							placeholder="destination@example.com"
						/>
						<p className="text-xs leading-5 text-fg-muted">
							{t("settings.forwarding.hint")}
						</p>
					</div>}
					<div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-subtle p-4">
						<div className="space-y-1">
							<Label htmlFor="account-enabled" className="font-semibold text-fg">{t("account.enabled")}</Label>
							<p id="account-enabled-description" className="text-xs leading-5 text-fg-muted">
								{account.isPrimaryAdmin ? t("account.primaryAlwaysEnabled") : t("account.allowSignIn")}
							</p>
						</div>
						<Switch
							id="account-enabled"
							aria-describedby="account-enabled-description"
							checked={!account.disabled}
							disabled={saving || !account.editable || account.isPrimaryAdmin}
							onCheckedChange={(enabled) => setAccount({ ...account, disabled: !enabled })}
						/>
					</div>
					{account.editable && (
						<Button onClick={onSave} disabled={saving || !account.name.trim()}>
							{saving ? t("common.saving") : t("account.saveDetails")}
						</Button>
					)}
				</section>
			</Panel>
			{account.isCurrentUser && account.role === "admin" && account.calendarEnabled && (
				<BookingUsernameSection />
			)}
			<StepUpDialog
				open={confirmingForwarding}
				hasPassword={securityStatus?.passwordSet ?? true}
				hasPasskey={(securityStatus?.passkeys.length ?? 0) > 0}
				requireSecondFactor={securityStatus?.requireSecondFactor ?? false}
				totpEnabled={securityStatus?.totpEnabled ?? false}
				action="admin.forwarding_email"
				targetUserId={id}
				onOpenChange={setConfirmingForwarding}
				onAuthorized={async (token) => {
					await saveDetails(token);
					setConfirmingForwarding(false);
				}}
			/>
			{message && <p role="status" className="text-sm text-fg-muted">{message}</p>}
		</div>
	);
}
