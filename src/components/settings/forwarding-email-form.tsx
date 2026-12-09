"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Field, Input } from "@/design-system";
import { useSecurityStatus } from "./security-status-store";
import { StepUpDialog } from "./step-up-dialog";
import type { ForwardingEmailFormProps } from "./types";
import { updateForwardingEmail } from "./utils";

/**
 * Configures personal account-level email forwarding with step-up verification.
 */
export function ForwardingEmailForm({ initialForwardingEmail }: ForwardingEmailFormProps) {
	const { t } = useLanguage();
	const [forwardingEmail, setForwardingEmail] = useState(initialForwardingEmail);
	const [savedForwardingEmail, setSavedForwardingEmail] = useState(initialForwardingEmail);
	const [syncedInitial, setSyncedInitial] = useState(initialForwardingEmail);
	if (syncedInitial !== initialForwardingEmail) {
		setSyncedInitial(initialForwardingEmail);
		setForwardingEmail(initialForwardingEmail);
		setSavedForwardingEmail(initialForwardingEmail);
	}
	const [pendingEmail, setPendingEmail] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [statusMessage, setStatusMessage] = useState<string | null>(null);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const { status: securityStatus } = useSecurityStatus();

	const trimmed = forwardingEmail.trim();
	const unchanged = trimmed === savedForwardingEmail;

	function onSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (unchanged) return;
		setStatusMessage(null);
		setErrorMessage(null);
		setPendingEmail(trimmed);
	}

	function onRemove() {
		if (!savedForwardingEmail) return;
		setStatusMessage(null);
		setErrorMessage(null);
		setPendingEmail("");
	}

	async function commitForwarding(stepUpToken: string) {
		if (pendingEmail === null) return;
		setSaving(true);
		setStatusMessage(null);
		setErrorMessage(null);
		try {
			const nextSaved = await updateForwardingEmail(pendingEmail, stepUpToken);
			setForwardingEmail(nextSaved);
			setSavedForwardingEmail(nextSaved);
			setPendingEmail(null);
			setStatusMessage(nextSaved ? t("common.saved") : "Forwarding removed");
		} catch (error) {
			setErrorMessage(error instanceof Error ? error.message : "Failed to update forwarding email");
		} finally {
			setSaving(false);
		}
	}

	return (
		<>
			<form onSubmit={onSubmit} className="space-y-4 rounded-lg bg-surface p-6">
				<div>
					<h3 className="text-lg font-semibold text-fg">Email forwarding</h3>
					<p className="mt-1 text-sm text-fg-muted">
						Automatically forward a copy of incoming mail to an external address.
					</p>
				</div>
				<Field
					label={t("account.forwardingOptional")}
					htmlFor="personal-forwarding-email"
					hint={t("settings.forwarding.hint")}
				>
					<Input
						id="personal-forwarding-email"
						type="email"
						autoComplete="email"
						value={forwardingEmail}
						onChange={(event) => setForwardingEmail(event.target.value)}
						placeholder="destination@example.com"
						disabled={saving}
					/>
				</Field>
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" disabled={saving || unchanged}>
						{saving ? t("common.saving") : t("common.save")}
					</Button>
					{savedForwardingEmail && (
						<Button type="button" variant="outline" disabled={saving} onClick={onRemove}>
							Remove forwarding
						</Button>
					)}
					{statusMessage && (
						<p role="status" className="text-sm text-fg-muted">{statusMessage}</p>
					)}
				</div>
				{errorMessage && (
					<Alert tone="danger" role="alert">{errorMessage}</Alert>
				)}
			</form>
			<StepUpDialog
				open={pendingEmail !== null}
				hasPassword={securityStatus?.passwordSet ?? true}
				hasPasskey={(securityStatus?.passkeys.length ?? 0) > 0}
				requireSecondFactor={securityStatus?.requireSecondFactor ?? false}
				totpEnabled={securityStatus?.totpEnabled ?? false}
				action="profile.recovery_email"
				onOpenChange={(open) => {
					if (!open) setPendingEmail(null);
				}}
				onAuthorized={commitForwarding}
			/>
		</>
	);
}
