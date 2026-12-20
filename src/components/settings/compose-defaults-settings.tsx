"use client";

import { useEffect, useState } from "react";
import { loadComposePreferences, updateComposePreferences } from "@/components/compose/compose-preferences-utils";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, InfoRow, Label, Select, Skeleton, Switch } from "@/design-system";
import { DEFAULT_UNDO_SEND_SECONDS, UNDO_SEND_OPTIONS, parseUndoSendSeconds } from "@/lib/compose/compose-utils";
import { registerMailtoProtocolHandler } from "@/lib/compose/mailto";
import type { ComposePreferences } from "@/lib/compose/types";

/** Account-wide composer defaults; each message can still change the read receipt in the composer. */
export function ComposeDefaultsSettings() {
	const { t } = useLanguage();
	const [preferences, setPreferences] = useState<ComposePreferences>({ trackOpensDefault: false, undoSendSeconds: DEFAULT_UNDO_SEND_SECONDS });
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [mailtoStatus, setMailtoStatus] = useState<"registered" | "unsupported" | "error" | null>(null);

	useEffect(() => {
		let active = true;
		void loadComposePreferences()
			.then((loaded) => {
				if (active) setPreferences(loaded);
			})
			.catch(() => {
				if (active) setError(t("settings.compose.failed"));
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, [t]);

	function change(patch: Partial<ComposePreferences>) {
		const previous = preferences;
		setPreferences({ ...preferences, ...patch });
		setSaving(true);
		setError(null);
		void updateComposePreferences(patch)
			.then(setPreferences)
			.catch((saveError) => {
				setPreferences(previous);
				setError(saveError instanceof Error && saveError.message === "MIGRATION_REQUIRED" ? t("settings.compose.migrationRequired") : t("settings.compose.failed"));
			})
			.finally(() => setSaving(false));
	}

	return (
		<div className="space-y-3">
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.compose.trackOpensTitle")}</span>
						<span className="mt-1 block text-sm text-fg-muted">{t("settings.compose.trackOpensDescription")}</span>
					</span>
					{loading ? <Skeleton className="h-6 w-11 rounded-full" /> : <Switch
						checked={preferences.trackOpensDefault}
						disabled={loading || saving}
						onCheckedChange={(trackOpensDefault) => change({ trackOpensDefault })}
						aria-label={t("settings.compose.trackOpensTitle")}
					/>}
				</label>
			</InfoRow>
			<InfoRow>
				<span className="flex-1">
					<Label htmlFor="compose-undo-send" className="block text-sm font-medium text-fg">{t("settings.compose.undoTitle")}</Label>
					<span className="mt-1 block text-sm text-fg-muted">{t("settings.compose.undoDescription")}</span>
				</span>
				{loading ? <Skeleton className="h-9 w-32" /> : <Select
					id="compose-undo-send"
					value={String(preferences.undoSendSeconds)}
					disabled={loading || saving}
					className="py-1.5 text-sm text-fg"
					onChange={(event) => {
						const undoSendSeconds = parseUndoSendSeconds(event.target.value);
						if (undoSendSeconds !== null) change({ undoSendSeconds });
					}}
				>
					{UNDO_SEND_OPTIONS.map((seconds) => (
						<option key={seconds} value={seconds}>
							{seconds === 0 ? t("settings.compose.undoOff") : t("settings.compose.undoSeconds", { seconds })}
						</option>
					))}
				</Select>}
			</InfoRow>
			<InfoRow>
				<span className="flex-1">
					<span className="block text-sm font-medium text-fg">{t("settings.compose.mailtoTitle")}</span>
					<span className="mt-1 block text-sm text-fg-muted">{t("settings.compose.mailtoDescription")}</span>
				</span>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => {
						const result = registerMailtoProtocolHandler("KailyMail");
						setMailtoStatus(result.status);
					}}
				>
					{t("settings.compose.mailtoButton")}
				</Button>
			</InfoRow>
			{mailtoStatus === "registered" && (
				<p className="px-4 text-sm text-fg-muted">{t("settings.compose.mailtoRegistered")}</p>
			)}
			{mailtoStatus === "unsupported" && (
				<p className="px-4 text-sm text-fg-muted">{t("settings.compose.mailtoUnsupported")}</p>
			)}
			{mailtoStatus === "error" && (
				<Alert tone="danger" role="alert">{t("settings.compose.mailtoFailed")}</Alert>
			)}
			{error && <Alert tone="danger" role="alert">{error}</Alert>}
		</div>
	);
}
