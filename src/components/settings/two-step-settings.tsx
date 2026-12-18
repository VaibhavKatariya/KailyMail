"use client";

import { useState } from "react";
import { Copy, KeyRound, Smartphone } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Field, Input, SectionHeading, Skeleton, Switch } from "@/design-system";
import { beginMfaEnrollment, confirmMfaEnrollment, disableMfa } from "./utils";
import { authErrorText } from "@/lib/auth/error-messages";
import { ClientRequestError } from "@/lib/http/client-error";
import { generateRecoveryCodes, setSecondFactorRequirement } from "./passkey-settings-utils";
import { refreshSecurityStatus, useSecurityStatus } from "./security-status-store";
import { StepUpDialog } from "./step-up-dialog";

type PendingAction = "toggle-on" | "toggle-off" | "enroll" | "disable" | "codes";

function RecoveryCodesList({ codes }: { codes: string[] }) {
	const { t } = useLanguage();
	const [copied, setCopied] = useState(false);
	return (
		<div className="space-y-3">
			<ul className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface-subtle p-4 font-mono text-sm text-fg">
				{codes.map((code) => <li key={code}>{code}</li>)}
			</ul>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={() => {
					void navigator.clipboard.writeText(codes.join("\n")).then(() => setCopied(true));
				}}
			>
				<Copy className="h-4 w-4" />
				{copied ? t("common.copied") : t("mfa.copyCodes")}
			</Button>
		</div>
	);
}

/**
 * Controls the extra step after a password sign-in. Passkeys are one possible
 * second step; an authenticator app is the other. Direct passkey sign-in never
 * needs an additional step.
 */
export function TwoStepSettings() {
	const { t } = useLanguage();
	const { status, error: loadFailed } = useSecurityStatus();
	const [pending, setPending] = useState<PendingAction | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [qrSvg, setQrSvg] = useState<string | null>(null);
	const [secret, setSecret] = useState("");
	const [code, setCode] = useState("");
	const [codes, setCodes] = useState<string[] | null>(null);

	if (!status) {
		return (
			<div className="space-y-5">
				<SectionHeading title={t("twoStep.title")} description={t("twoStep.description")} />
				{loadFailed ? (
					<Alert tone="danger" role="alert">{t("mfa.loadFailed")}</Alert>
				) : (
					<div className="divide-y divide-line-subtle rounded-xl border border-line">
						{([["twoStep.passkeyTitle", KeyRound], ["twoStep.authenticatorTitle", Smartphone]] as const).map(([key, Icon]) => (
							<div key={key} className="flex items-start gap-3 p-4">
								<Icon className="mt-0.5 h-5 w-5 shrink-0 text-fg-muted" />
								<div className="space-y-2">
									<h3 className="text-sm font-semibold text-fg">{t(key)}</h3>
									<Skeleton className="h-4 w-48" />
								</div>
							</div>
						))}
					</div>
				)}
			</div>
		);
	}

	const hasAnyFactor = status.passkeys.length > 0 || status.totpEnabled;
	const actionForPending = pending === "enroll"
		? "mfa.enroll"
		: pending === "disable"
			? "mfa.disable"
			: pending === "codes"
				? "mfa.codes"
				: "second_factor.toggle";

	async function authorized(token: string) {
		setError(null);
		if (pending === "enroll") {
			const enrollment = await beginMfaEnrollment(null, token);
			setQrSvg(enrollment.qrSvg);
			setSecret(enrollment.secret);
		} else if (pending === "disable") {
			await disableMfa({ stepUpToken: token });
			await refreshSecurityStatus(true);
		} else if (pending === "codes") {
			setCodes(await generateRecoveryCodes(token));
			await refreshSecurityStatus(true);
		} else {
			await setSecondFactorRequirement(pending === "toggle-on", token);
			await refreshSecurityStatus(true);
		}
		setPending(null);
	}

	async function confirmEnrollment(event: React.FormEvent) {
		event.preventDefault();
		setBusy(true);
		setError(null);
		try {
			setCodes(await confirmMfaEnrollment(code));
			setQrSvg(null);
			setCode("");
			await refreshSecurityStatus(true);
		} catch (err) {
			setError(authErrorText(err instanceof ClientRequestError ? err.code : undefined, t, "mfa.confirmFailed"));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="space-y-5">
			<div>
				<div className="flex items-center justify-between gap-4">
					<h2 className="text-xl font-semibold tracking-tight text-fg">{t("twoStep.title")}</h2>
					{status.passwordSet && (
						<Switch
							checked={status.requireSecondFactor}
							disabled={busy || (!hasAnyFactor && !status.requireSecondFactor)}
							onCheckedChange={(enabled) => setPending(enabled ? "toggle-on" : "toggle-off")}
							aria-label={t("twoStep.requireTitle")}
						/>
					)}
				</div>
				<p className="mt-1 text-sm text-fg-muted">{status.passwordSet ? t("twoStep.description") : t("twoStep.passwordlessDescription")}</p>
			</div>

			{status.passwordSet && !hasAnyFactor && (
				<p className="text-xs leading-5 text-fg-muted">{t("twoStep.addMethodHint")}</p>
			)}

			{/* An enabled authenticator stays visible on a passwordless account so it can be turned off. */}
			{(status.passwordSet || status.totpEnabled) && (
				<div className="divide-y divide-line-subtle rounded-xl border border-line">
					{status.passwordSet && (
						<div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
							<div className="flex items-start gap-3">
								<KeyRound className={`mt-0.5 h-5 w-5 shrink-0 ${status.passkeys.length > 0 ? "text-success-accent" : "text-fg-muted"}`} />
								<div>
									<h3 className="text-sm font-semibold text-fg">{t("twoStep.passkeyTitle")}</h3>
									<p className="mt-1 text-sm text-fg-muted">
										{status.passkeys.length > 0 ? t("twoStep.passkeysAvailable", { count: status.passkeys.length }) : t("twoStep.noPasskeys")}
									</p>
								</div>
							</div>
							<Button asChild variant="outline" size="sm" className="w-fit">
								<a href="#passkeys">{t("twoStep.managePasskeys")}</a>
							</Button>
						</div>
					)}
					<div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
						<div className="flex items-start gap-3">
							<Smartphone className={`mt-0.5 h-5 w-5 shrink-0 ${status.totpEnabled ? "text-success-accent" : "text-fg-muted"}`} />
							<div>
								<h3 className="text-sm font-semibold text-fg">{t("twoStep.authenticatorTitle")}</h3>
								<p className="mt-1 text-sm text-fg-muted">
									{status.totpEnabled
										? t("twoStep.authenticatorOn", { count: status.recoveryCodesLeft })
										: t("twoStep.authenticatorOff")}
								</p>
							</div>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							{status.totpEnabled ? (
								<>
									<Button variant="outline" size="sm" onClick={() => setPending("codes")} disabled={busy}>{t("mfa.newRecoveryCodes")}</Button>
									<Button variant="ghost" size="sm" onClick={() => setPending("disable")} disabled={busy}>{t("mfa.turnOff")}</Button>
								</>
							) : (
								<Button size="sm" onClick={() => setPending("enroll")} disabled={busy}>{t("mfa.turnOn")}</Button>
							)}
						</div>
					</div>
				</div>
			)}

			{error && <Alert tone="danger" role="alert">{error}</Alert>}

			<StepUpDialog
				open={!!pending}
				hasPassword={status.passwordSet}
				hasPasskey={status.passkeys.length > 0}
				requireSecondFactor={status.requireSecondFactor}
				totpEnabled={status.totpEnabled}
				action={actionForPending}
				onOpenChange={(open) => !open && setPending(null)}
				onAuthorized={authorized}
			/>

			<Dialog open={!!qrSvg} onOpenChange={(open) => !open && setQrSvg(null)}>
				<DialogContent className="sm:max-w-[480px]">
					<form onSubmit={confirmEnrollment} className="space-y-4">
						<DialogHeader>
							<DialogTitle>{t("mfa.scanTitle")}</DialogTitle>
							<DialogDescription>{t("mfa.scanDescription")}</DialogDescription>
						</DialogHeader>
						<div role="img" aria-label={t("mfa.scanTitle")} className="mx-auto w-48 rounded-xl border border-line bg-surface p-2" dangerouslySetInnerHTML={{ __html: qrSvg ?? "" }} />
						<details className="text-xs text-fg-muted">
							<summary className="cursor-pointer">{t("mfa.cantScan")}</summary>
							<code className="mt-2 block break-all rounded-md border border-line bg-surface-subtle p-2 font-mono text-fg">{secret}</code>
						</details>
						<Field label={t("mfa.sixDigitCode")} htmlFor="mfa-code" spacing="md">
							<Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" className="font-mono" value={code} onChange={(event) => setCode(event.target.value)} placeholder="123 456" required autoFocus />
						</Field>
						{error && <Alert tone="danger" role="alert">{error}</Alert>}
						<Button type="submit" disabled={busy}>{busy ? t("mfa.checking") : t("mfa.verifyAndTurnOn")}</Button>
					</form>
				</DialogContent>
			</Dialog>

			<Dialog open={!!codes} onOpenChange={(open) => !open && setCodes(null)}>
				<DialogContent className="sm:max-w-[480px]">
					<div className="space-y-4">
						<DialogHeader>
							<DialogTitle>{t("mfa.saveCodesTitle")}</DialogTitle>
							<DialogDescription>{t("mfa.saveCodesDescription")}</DialogDescription>
						</DialogHeader>
						<RecoveryCodesList codes={codes ?? []} />
						<Button type="button" onClick={() => setCodes(null)}>{t("common.done")}</Button>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
