"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Checkbox, Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, Label, PageHeader, Panel, SectionHeading, Select } from "@/design-system";
import { ProgressiveAvatarImage } from "@/components/progressive-avatar-image";
import { getAvatarColorStyle } from "@/lib/avatar-colors";
import { useCurrentUser, clearCurrentUserCache } from "@/hooks/use-current-user";
import { StepUpDialog } from "@/components/settings/step-up-dialog";
import { loadSecurityStatus } from "@/components/settings/passkey-settings-utils";
import type { SecurityStatus } from "@/components/settings/passkey-settings-types";
import type { ManagedAccount } from "../types";
import {
	fetchManagedAccount,
	fetchTransferCandidates,
	saveManagedAccount,
	transferPrimaryAdmin,
	type TransferCandidate,
} from "../utils";

export default function AccountPermissionsPage() {
	const { t } = useLanguage();
	const { id } = useParams<{ id: string }>();
	const currentUser = useCurrentUser();
	const [account, setAccount] = useState<ManagedAccount | null>(null);
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [candidates, setCandidates] = useState<TransferCandidate[]>([]);
	const [transferTargetId, setTransferTargetId] = useState("");
	const [transferOpen, setTransferOpen] = useState(false);
	const [transferring, setTransferring] = useState(false);
	const [adminSecurity, setAdminSecurity] = useState<SecurityStatus | null>(null);
	const [pendingTransfer, setPendingTransfer] = useState(false);

	useEffect(() => {
		void fetchManagedAccount(id)
			.then(setAccount)
			.catch((error) => setMessage(error instanceof Error ? error.message : t("account.permissions.loadFailed")));
		void loadSecurityStatus().then(setAdminSecurity).catch(() => undefined);
	}, [id, t]);

	const isPrimary = !!account?.canChangeRole;
	const transferTarget = useMemo(
		() => candidates.find((candidate) => candidate.id === transferTargetId) ?? null,
		[candidates, transferTargetId],
	);

	useEffect(() => {
		if (!isPrimary) return;
		void fetchTransferCandidates()
			.then((list) => setCandidates(list.filter((candidate) => candidate.id !== currentUser?.id && !candidate.disabled)))
			.catch(() => undefined);
	}, [isPrimary, currentUser?.id]);

	async function savePermissions() {
		if (!account) return;
		setSaving(true);
		setMessage(null);
		try {
			await saveManagedAccount(account);
			// Editing your own flags changes what your navigation shows; drop the cached user.
			if (currentUser?.id === account.id) clearCurrentUserCache();
			setMessage(t("account.permissions.updated"));
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("account.permissions.updateFailed"));
		} finally {
			setSaving(false);
		}
	}

	async function confirmTransfer(stepUpToken: string) {
		if (!transferTarget) return;
		setTransferring(true);
		setMessage(null);
		try {
			await transferPrimaryAdmin(transferTarget.id, stepUpToken);
			clearCurrentUserCache();
			setTransferOpen(false);
			// A full reload drops the stale cached session so the navigation reflects the new role.
			window.location.assign(`/accounts/${transferTarget.id}/permissions`);
		} catch (error) {
			setMessage(error instanceof Error ? error.message : t("account.permissions.transferFailed"));
			setTransferring(false);
		}
	}

	const editable = !!account?.editable;

	return (
		<div className="space-y-6">
			<PageHeader title={t("account.permissions.title")} description={t("account.permissions.description")} />
			{account?.isPrimaryAdmin && (
				<Alert tone="warning" shape="banner" className="p-6">
					<p className="text-sm font-semibold">{t("account.permissions.primaryAdmin")}</p>
					<p className="mt-1 text-sm opacity-90">{t("account.permissions.primaryNote")}</p>
				</Alert>
			)}
			<Panel asChild className="space-y-3">
				<section>
					<Label htmlFor="account-role" className="block font-semibold text-fg">{t("accounts.role")}</Label>
					<Select
						id="account-role"
						value={account?.role ?? "user"}
						disabled={!account || saving || !account.canChangeRole}
						containerClassName="w-full sm:w-64"
						className="h-10 text-sm"
						onChange={(event) => account && setAccount({ ...account, role: event.target.value === "admin" ? "admin" : "user" })}
					>
						<option value="user">{t("accounts.roleUser")}</option>
						<option value="admin">{t("accounts.roleAdmin")}</option>
					</Select>
					<p className="text-xs text-fg-muted">
						{account?.canChangeRole
							? t("account.permissions.admins")
							: t("account.permissions.onlyPrimaryRoles")}
					</p>
				</section>
			</Panel>
			<Panel padding="none" className="overflow-hidden">
				<table className="w-full text-left">
					<thead className="border-b border-line-subtle bg-surface-subtle text-xs font-medium uppercase tracking-wide text-fg-muted">
						<tr>
							<th scope="col" className="px-5 py-3">{t("account.permissions.permission")}</th>
							<th scope="col" className="w-28 px-5 py-3 text-center">{t("account.permissions.allowed")}</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-line-subtle">
						<tr>
							<td className="px-5 py-4">
								<p className="text-sm font-semibold text-fg">{t("account.permissions.manageMailboxes")}</p>
								<p className="mt-1 text-xs text-fg-muted">{t("account.permissions.manageMailboxesHint")}</p>
							</td>
							<td className="px-5 py-4 text-center">
								<Checkbox
									aria-label={t("account.permissions.allowMailboxes")}
									checked={account?.canManageMailboxes ?? false}
									disabled={!account || !editable}
									onChange={(event) => account && setAccount({ ...account, canManageMailboxes: event.target.checked })}
								/>
							</td>
						</tr>
						<tr>
							<td className="px-5 py-4">
								<p className="text-sm font-semibold text-fg">{t("account.permissions.manageDomains")}</p>
								<p className="mt-1 text-xs text-fg-muted">{t("account.permissions.manageDomainsHint")}</p>
							</td>
							<td className="px-5 py-4 text-center">
								<Checkbox
									aria-label={t("account.permissions.allowDomains")}
									checked={account?.canManageDomains ?? false}
									disabled={!account || !account.canChangeRole}
									onChange={(event) => account && setAccount({ ...account, canManageDomains: event.target.checked })}
								/>
							</td>
						</tr>
						<tr>
							<td className="px-5 py-4">
								<p className="text-sm font-semibold text-fg">{t("account.permissions.manageUsers")}</p>
								<p className="mt-1 text-xs text-fg-muted">{t("account.permissions.manageUsersHint")}</p>
							</td>
							<td className="px-5 py-4 text-center">
								<Checkbox
									aria-label={t("account.permissions.allowUsers")}
									checked={account?.canManageUsers ?? false}
									disabled={!account || !account.canChangeRole}
									onChange={(event) => account && setAccount({ ...account, canManageUsers: event.target.checked })}
								/>
							</td>
						</tr>
					</tbody>
				</table>
			</Panel>
			<Panel asChild padding="none" className="overflow-hidden">
				<section>
					<div className="border-b border-line-subtle bg-surface-subtle px-5 py-3">
						<h2 className="text-xs font-medium uppercase tracking-wide text-fg-muted">{t("account.permissions.features")}</h2>
						<p className="mt-1 text-xs text-fg-muted">{t("account.permissions.featuresHint")}</p>
					</div>
					<table className="w-full text-left">
						<tbody className="divide-y divide-line-subtle">
							<tr>
								<td className="px-5 py-4">
									<p className="text-sm font-semibold text-fg">{t("account.calendar")}</p>
									<p className="mt-1 text-xs text-fg-muted">{t("account.permissions.calendarHint")}</p>
								</td>
								<td className="w-28 px-5 py-4 text-center">
									<Checkbox
										aria-label={t("account.permissions.allowCalendar")}
										checked={account?.calendarEnabled ?? true}
										disabled={!account || !editable}
										onChange={(event) => account && setAccount({ ...account, calendarEnabled: event.target.checked })}
									/>
								</td>
							</tr>
							<tr>
								<td className="px-5 py-4">
									<p className="text-sm font-semibold text-fg">{t("account.drive")}</p>
									<p className="mt-1 text-xs text-fg-muted">{t("account.permissions.driveHint")}</p>
								</td>
								<td className="w-28 px-5 py-4 text-center">
									<Checkbox
										aria-label={t("account.permissions.allowDrive")}
										checked={account?.driveEnabled ?? true}
										disabled={!account || !editable}
										onChange={(event) => account && setAccount({ ...account, driveEnabled: event.target.checked })}
									/>
								</td>
							</tr>
						</tbody>
					</table>
				</section>
			</Panel>
			{editable && (
				<Button onClick={() => void savePermissions()} disabled={saving}>
					{saving ? t("common.saving") : t("account.permissions.save")}
				</Button>
			)}
			{isPrimary && (
				<Panel asChild className="space-y-4">
					<section>
						<SectionHeading level={3} title={t("account.permissions.transferTitle")} description={t("account.permissions.transferHint")} />
						<div className="flex flex-col gap-3 sm:flex-row">
							<Select
								aria-label={t("account.permissions.selectNext")}
								value={transferTargetId}
								containerClassName="w-full sm:max-w-sm"
								className="h-10 text-sm"
								onChange={(event) => setTransferTargetId(event.target.value)}
							>
								<option value="">{t("account.permissions.selectAccount")}</option>
								{candidates.map((candidate) => (
									<option key={candidate.id} value={candidate.id}>{candidate.email} — {candidate.name}</option>
								))}
							</Select>
							<Button variant="outline" disabled={!transferTarget} onClick={() => setTransferOpen(true)}>
								{t("account.permissions.transferTitle")}
							</Button>
						</div>
					</section>
				</Panel>
			)}
			{message && <p role="status" className="text-sm text-fg-muted">{message}</p>}

			<Dialog open={transferOpen} onOpenChange={setTransferOpen}>
				<DialogContent className="w-[min(420px,calc(100vw-32px))]">
					<DialogHeader>
						<DialogTitle>{t("account.permissions.transferQuestion")}</DialogTitle>
						<DialogDescription>
							{t("account.permissions.transferWarning")}
						</DialogDescription>
					</DialogHeader>
					{transferTarget && (
						<div className="flex items-center gap-4 rounded-xl border border-line bg-surface-subtle p-4">
							<span
								className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold"
								style={getAvatarColorStyle(transferTarget.email)}
							>
								{transferTarget.name.charAt(0).toUpperCase()}
								{transferTarget.hasAvatar && (
									<ProgressiveAvatarImage
										src={`/api/accounts/${transferTarget.id}/avatar`}
										alt=""
										className="absolute inset-0 h-full w-full object-cover"
									/>
								)}
							</span>
							<span className="min-w-0">
								<span className="block truncate font-semibold text-fg">{transferTarget.name}</span>
								<span className="block truncate font-mono text-xs text-fg-muted">{transferTarget.email}</span>
							</span>
						</div>
					)}
					<div className="flex justify-end gap-2">
						<DialogClose asChild>
							<Button variant="outline" disabled={transferring}>{t("common.cancel")}</Button>
						</DialogClose>
						<Button
							disabled={transferring || !transferTarget}
							onClick={() => {
								setTransferOpen(false);
								setPendingTransfer(true);
							}}
						>
							{transferring ? t("account.permissions.transferring") : t("account.permissions.confirmTransfer")}
						</Button>
					</div>
				</DialogContent>
			</Dialog>

			<StepUpDialog
				open={pendingTransfer}
				hasPassword={adminSecurity?.passwordSet ?? true}
				hasPasskey={(adminSecurity?.passkeys.length ?? 0) > 0}
				requireSecondFactor={adminSecurity?.requireSecondFactor ?? false}
				totpEnabled={adminSecurity?.totpEnabled ?? false}
				action="admin.transfer_primary"
				targetUserId={transferTarget?.id}
				onOpenChange={(open) => !open && setPendingTransfer(false)}
				onAuthorized={async (token) => {
					await confirmTransfer(token);
					setPendingTransfer(false);
				}}
			/>
		</div>
	);
}
