"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Button, confirmDestructive } from "@/design-system";
import type { TranslationKey } from "@/lib/i18n/types";
import { postJson, requestJson } from "./api";
import CredentialRow from "./CredentialRow";
import { useSetupSnapshot } from "./setup-snapshot-context";

export type ProviderKeyRowProps = {
	configured: boolean | null;
	/** Called after the key was saved (true) or removed (false). */
	onChanged: (configured: boolean) => void;
	onError: (message: string) => void;
	/** Called once the row knows where the key comes from. */
	onLoaded?: () => void;
};

type Config = {
	endpoint: string;
	envName: string;
	placeholder: string;
	snapshotKey: "resendKey" | "brevoKey";
	labelKey: TranslationKey;
	removeKey: TranslationKey;
	removeConfirmKey: TranslationKey;
	instructionsKey: TranslationKey;
};

/** Shared API key row for providers configured with a single installation key (Resend, Brevo). */
export default function ProviderApiKeyRow({ configured, onChanged, onError, onLoaded, endpoint, envName, placeholder, snapshotKey, labelKey, removeKey, removeConfirmKey, instructionsKey }: ProviderKeyRowProps & Config) {
	const { t } = useLanguage();
	const [apiKey, setApiKey] = useState("");
	const [busy, setBusy] = useState(false);
	const saved = useSetupSnapshot();
	const [fromEnvironment, setFromEnvironment] = useState(saved?.[snapshotKey]?.source === "environment");
	const editing = !!apiKey.trim();

	useEffect(() => {
		let active = true;
		requestJson<{ source: string | null }>(endpoint, "GET")
			.then((data) => { if (active) setFromEnvironment(data.source === "environment"); })
			// Only the primary administrator can read the source.
			.catch(() => undefined)
			.finally(() => { if (active) onLoaded?.(); });
		return () => { active = false; };
	}, [endpoint, configured, onLoaded]);

	async function run(action: () => Promise<void>) {
		setBusy(true);
		onError("");
		try { await action(); } catch (error) { onError(error instanceof Error ? error.message : t("domains.requestFailed")); } finally { setBusy(false); }
	}

	const save = () => run(async () => {
		await postJson(endpoint, "PUT", { apiKey });
		setApiKey("");
		onChanged(true);
	});
	const remove = () => run(async () => {
		if (!await confirmDestructive(t(removeConfirmKey))) return;
		await postJson(endpoint, "DELETE", {});
		onChanged(false);
	});

	return (
		<>
			{!fromEnvironment && configured !== null && <li className="list-none px-1 text-xs text-warning">{t("domains.preferEnv", { names: envName })}</li>}
			<CredentialRow
				ok={!!configured && !editing}
				label={t(labelKey)}
				envName={envName}
				value={apiKey}
				savedText={configured ? "••••••••" : ""}
				placeholder={placeholder}
				secret
				fromEnvironment={fromEnvironment}
				editing={editing}
				busy={busy}
				onChange={setApiKey}
				onSave={() => void save()}
				extra={configured && !fromEnvironment ? (
					<Button size="sm" variant="outline" className="bg-surface" disabled={busy} onClick={() => void remove()}>{t(removeKey)}</Button>
				) : undefined}
			/>
			{configured === false && <li className="list-none px-1 text-xs text-fg-muted">{t(instructionsKey)}</li>}
		</>
	);
}
