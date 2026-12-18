"use client";

import Link from "next/link";
import { useState } from "react";
import { KeyRound } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { AuthShell } from "@/components/auth/auth-shell";
import { TurnstileField } from "@/components/auth/turnstile";
import { Alert, Button, Input, Label } from "@/design-system";
import { requestPasswordReset } from "./utils";

export function ForgotPasswordClient() {
	const { t } = useLanguage();
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [sent, setSent] = useState(false);
	const [turnstileReset, setTurnstileReset] = useState(0);

	async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setLoading(true);
		setError(null);
		try {
			const result = await requestPasswordReset(new FormData(event.currentTarget));
			if (!result.ok) {
				setError(result.error ?? t("auth.forgot.error"));
				setTurnstileReset((value) => value + 1);
				return;
			}
			setSent(true);
		} catch {
			setError(t("auth.serverUnreachable"));
			setTurnstileReset((value) => value + 1);
		} finally {
			setLoading(false);
		}
	}

	return (
		<AuthShell
			icon={KeyRound}
			title={t("auth.forgot.title")}
			description={
				sent ? undefined : t("auth.forgot.description")
			}
			footer={
				<Link href="/login" className="text-sm font-medium text-accent hover:text-accent-strong hover:underline">
					{t("auth.backToSignIn")}
				</Link>
			}
		>
			{sent && (
				<Alert tone="success" role="status">
					{t("auth.forgot.sent")}
				</Alert>
			)}
			{!sent && (
				<form onSubmit={onSubmit} className="space-y-5">
					<div className="space-y-2">
						<Label htmlFor="email">{t("auth.email")}</Label>
						<Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
						<p className="text-xs text-fg-muted">{t("auth.forgot.hint")}</p>
					</div>
					{error && (
						<Alert tone="danger" role="alert">{error}</Alert>
					)}
					<TurnstileField resetSignal={turnstileReset} />
					<Button type="submit" className="w-full" disabled={loading}>
						{loading ? t("auth.sending") : t("auth.sendReset")}
					</Button>
				</form>
			)}
		</AuthShell>
	);
}
