"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Field, Input, Panel, PanelSection, Skeleton } from "@/design-system";
import { normalizeBookingUsername } from "@/lib/booking/utils";
import { fetchBookingUsername, updateBookingUsername } from "./utils";

export function BookingUsernameSection() {
	const { t } = useLanguage();
	const [savedUsername, setSavedUsername] = useState<string | null>(null);
	const [draft, setDraft] = useState("");
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		void fetchBookingUsername()
			.then((username) => {
				if (cancelled) return;
				setSavedUsername(username);
				setDraft(username);
			})
			.catch((err) => {
				if (!cancelled) setError(err instanceof Error ? err.message : t("account.bookingUsername.loadFailed"));
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [t]);

	const normalizedDraft = normalizeBookingUsername(draft);
	const hasInput = draft.trim().length > 0;
	const invalidDraft = hasInput && !normalizedDraft;
	const isUnchanged = normalizedDraft !== null && normalizedDraft === savedUsername;
	const previewUsername = normalizedDraft ?? savedUsername;

	async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!normalizedDraft) {
			setError(t("account.bookingUsername.invalid"));
			setSuccess(null);
			return;
		}
		if (normalizedDraft === savedUsername) return;
		setSaving(true);
		setError(null);
		setSuccess(null);
		try {
			const updated = await updateBookingUsername(normalizedDraft);
			setSavedUsername(updated);
			setDraft(updated);
			setSuccess(t("account.bookingUsername.saved"));
		} catch (err) {
			setError(err instanceof Error ? err.message : t("account.bookingUsername.updateFailed"));
		} finally {
			setSaving(false);
		}
	}

	return (
		<Panel className="divide-y divide-line-subtle">
			<PanelSection
				title={t("account.bookingUsername.title")}
				description={t("account.bookingUsername.description")}
			>
				<form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
					<Field
						label={t("account.bookingUsername.label")}
						htmlFor="booking-username"
						spacing="md"
						hint={t("account.bookingUsername.hint")}
					>
						{loading ? (
							<Skeleton className="h-10 w-full" />
						) : (
							<Input
								id="booking-username"
								value={draft}
								onChange={(event) => {
									setDraft(event.target.value);
									setError(null);
									setSuccess(null);
								}}
								placeholder={t("account.bookingUsername.placeholder")}
								maxLength={64}
								autoComplete="off"
								autoCapitalize="none"
								spellCheck={false}
								className="font-mono"
								disabled={saving}
								aria-invalid={invalidDraft || undefined}
							/>
						)}
					</Field>

					{!loading && previewUsername && (
						<div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
							<span>{t("account.bookingUsername.preview")}</span>
							<span className="font-mono text-fg">{`/c/${previewUsername}`}</span>
							{savedUsername && previewUsername === savedUsername && (
								<Link
									href={`/c/${savedUsername}`}
									target="_blank"
									rel="noreferrer"
									className="inline-flex items-center gap-1 text-accent transition-colors hover:text-accent-strong"
									aria-label={t("account.bookingUsername.title")}
								>
									<ExternalLink className="h-3.5 w-3.5" />
								</Link>
							)}
						</div>
					)}

					{invalidDraft && (
						<Alert tone="danger" role="alert">
							{t("account.bookingUsername.invalid")}
						</Alert>
					)}

					{!invalidDraft && error && (
						<Alert tone="danger" role="alert">
							{error}
						</Alert>
					)}

					{success && (
						<Alert tone="success" role="status">
							{success}
						</Alert>
					)}

					<div className="flex items-center gap-3">
						<Button type="submit" disabled={loading || saving || !normalizedDraft || isUnchanged}>
							{saving ? t("common.saving") : t("account.bookingUsername.save")}
						</Button>
					</div>
				</form>
			</PanelSection>
		</Panel>
	);
}
