"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button, Field, Panel, Select } from "@/design-system";
import type { DeliverabilitySettings, SuppressionMode } from "./types";
import { fetchSettings, saveMode, setFeed } from "./utils";

type Props = { settings: DeliverabilitySettings; onChange: (settings: DeliverabilitySettings) => void };

export function SettingsPanel({ settings, onChange }: Props) {
	const { t } = useLanguage();
	const [busy, setBusy] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function run(name: string, action: () => Promise<DeliverabilitySettings | void>, failure: string) {
		setBusy(name);
		setError(null);
		try {
			const next = await action();
			onChange(next ?? await fetchSettings());
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : failure);
		} finally {
			setBusy(null);
		}
	}

	const feeds = [
		{ id: "resend" as const, label: "Resend", connected: settings.feeds.resend },
		{ id: "ses" as const, label: "Amazon SES", connected: !!settings.feeds.ses },
	];
	return <Panel padding="md" asChild><section className="space-y-5">
		<Field
			label={t("deliverability.mode.label")}
			htmlFor="suppression-mode"
			spacing="md"
			hint={!settings.canEdit ? t("deliverability.mode.readOnly") : undefined}
		>
			<Select
				id="suppression-mode"
				value={settings.suppressionMode}
				disabled={!settings.canEdit || busy !== null}
				containerClassName="w-full sm:w-96"
				className="h-10 text-sm"
				onChange={(event) => void run("mode", () => saveMode(event.target.value as SuppressionMode), t("deliverability.mode.saveFailed"))}
			>
				<option value="off">{t("deliverability.mode.off")}</option>
				<option value="record">{t("deliverability.mode.record")}</option>
				<option value="enforce">{t("deliverability.mode.enforce")}</option>
			</Select>
		</Field>
		<div className="space-y-3">
			<h2 className="text-sm font-semibold text-fg">{t("deliverability.feeds.title")}</h2>
			<ul className="space-y-2">
				{feeds.map((feed) => <li key={feed.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
					<span><span className="font-medium text-fg">{feed.label}</span> <span className="text-fg-muted">{feed.connected ? t("deliverability.feeds.connected") : t("deliverability.feeds.notConnected")}</span></span>
					{settings.canEdit && <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void run(feed.id, () => setFeed(feed.id, !feed.connected), t("deliverability.feeds.failed"))}>{feed.connected ? t("deliverability.feeds.disconnect") : t("deliverability.feeds.connect")}</Button>}
				</li>)}
			</ul>
			<p className="text-xs text-fg-muted">{t("deliverability.feeds.dsn")}</p>
		</div>
		{error && <Alert tone="danger" role="alert">{error}</Alert>}
	</section></Panel>;
}
