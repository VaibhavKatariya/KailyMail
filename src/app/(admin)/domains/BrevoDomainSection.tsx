"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import type { BrevoDomainView } from "@/lib/domains/brevo-domain-types";
import BrevoKeyRow from "./BrevoKeyRow";
import DnsRecordTable from "./DnsRecordTable";
import ProviderSetupGate from "./ProviderSetupGate";
import { brevoSendingSeed } from "./setup-seed-utils";
import { useRememberSetup, useSetupSnapshot } from "./setup-snapshot-context";
import { StatusRow } from "./status-row";

type BrevoResponse = { keyConfigured?: boolean; brevo?: BrevoDomainView | null; error?: string };

async function postJson<T>(url: string, body: unknown): Promise<T> {
	const response = await authFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
	const data = (await response.json()) as T & { error?: string };
	if (!response.ok) throw new Error(data.error ?? "Request failed");
	return data;
}

export default function BrevoDomainSection({ domainId, hostname, onStatus }: { domainId: string; hostname: string; onStatus?: (status: string | null) => void }) {
	const { t } = useLanguage();
	const saved = useSetupSnapshot();
	const [seed] = useState(() => brevoSendingSeed(saved));
	const [keyConfigured, setKeyConfigured] = useState<boolean | null>(seed?.keyConfigured ?? null);
	const [view, setView] = useState<BrevoDomainView | null>(seed?.view ?? null);
	const [loading, setLoading] = useState(!seed);
	// Latched after the first load so later reloads keep the rows visible while updating.
	const [settled, setSettled] = useState(!!seed);
	const [credentialsLoaded, setCredentialsLoaded] = useState(!!seed);
	const onCredentialsLoaded = useCallback(() => setCredentialsLoaded(true), []);
	const [reload, setReload] = useState(0);
	const [busy, setBusy] = useState<"setup" | "verify" | "test" | null>(null);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");

	useRememberSetup("brevo-sending-view", view);

	useEffect(() => {
		let active = true;
		authFetch(`/api/domains/${domainId}/brevo`, { cache: "no-store" })
			.then(async (response) => ({ response, data: (await response.json()) as BrevoResponse }))
			.then(({ response, data }) => {
				if (!active) return;
				if (!response.ok && data.keyConfigured === undefined) throw new Error(data.error ?? t("brevo.unreachable"));
				setKeyConfigured(data.keyConfigured ?? true);
				setView(data.brevo ?? null);
				setError(response.ok ? "" : data.error ?? "");
			})
			.catch((err) => {
				if (active) {
					setKeyConfigured(true);
					setError(err instanceof Error ? err.message : t("brevo.unreachable"));
				}
			})
			.finally(() => {
				if (active) {
					setLoading(false);
					setSettled(true);
				}
			});
		return () => { active = false; };
	}, [domainId, reload, t]);

	useEffect(() => {
		if (loading) return;
		onStatus?.(keyConfigured === false ? "no_key" : (view?.status ?? null));
	}, [loading, keyConfigured, view, onStatus]);

	async function run(kind: "setup" | "verify" | "test", action: () => Promise<void>) {
		setBusy(kind);
		setError("");
		setNotice("");
		try { await action(); } catch (err) { setError(err instanceof Error ? err.message : t("domains.requestFailed")); } finally { setBusy(null); }
	}

	const domainAction = (action: "setup" | "verify") => run(action, async () => {
		const data = await postJson<BrevoResponse>(`/api/domains/${domainId}/brevo`, { action });
		setView(data.brevo ?? null);
	});
	const sendTest = () => run("test", async () => {
		const data = await postJson<{ to: string }>(`/api/domains/${domainId}/brevo`, { action: "test" });
		setNotice(t("resend.testSent", { to: data.to }));
	});

	const verified = view?.status === "verified";
	const domainLabel = loading
		? t("brevo.checking")
		: !view
			? t("brevo.cannotRead")
			: verified
				? t("brevo.verified")
				: view.registered
					? view.missingDns === 0
						? t("brevo.waiting", { status: view.status.replace(/_/g, " ") })
						: view.missingDns
							? t("resend.missingDns", { count: view.missingDns })
							: t("resend.dnsCheck", { status: view.status.replace(/_/g, " ") })
					: t("brevo.notAdded");
	const domainButton = !view
		? null
		: view.registered && !view.dnsManaged
			? t("resend.btn.verify")
			: !view.registered || (view.dnsManaged && view.missingDns !== 0)
				? t("domains.setup")
				: t("resend.btn.verify");

	return (
		<ProviderSetupGate ready={settled && credentialsLoaded}>
			<ul className="space-y-2">
				<BrevoKeyRow
					onLoaded={onCredentialsLoaded}
					configured={keyConfigured}
					onChanged={(configured) => {
						setKeyConfigured(configured);
						if (!configured) setView(null);
						setLoading(true);
						setReload((value) => value + 1);
					}}
					onError={setError}
				/>

				{keyConfigured && (
					<StatusRow
						ok={verified}
						title={t("resend.domain")}
						hint={t("brevo.domainHint")}
						action={verified ? (
							<Button size="sm" variant="outline" className="bg-surface" disabled={busy !== null} onClick={() => void sendTest()}>
								{busy === "test" ? t("resend.sending") : t("resend.sendTest")}
							</Button>
						) : domainButton && !loading ? (
							<Button
								size="sm"
								variant="outline"
								className="bg-surface"
								disabled={busy !== null}
								onClick={() => void domainAction(view?.registered && (!view.dnsManaged || view.missingDns === 0) ? "verify" : "setup")}
							>
								{busy === "verify" ? t("domains.checking") : busy === "setup" ? t("domains.working") : domainButton}
							</Button>
						) : undefined}
					>
						{domainLabel}
					</StatusRow>
				)}
			</ul>

			{view && view.registered && !verified && !view.dnsManaged && <p className="text-xs text-fg-muted">{t("resend.addRecords")}</p>}
			{view && view.registered && !verified && view.dnsManaged && view.missingDns === 0 && <p className="text-xs text-fg-muted">{t("resend.propagate")}</p>}

			{view && view.records.length > 0 && !verified && (
				<DnsRecordTable hostname={hostname} records={view.records} />
			)}
			{notice && <p role="status" className="text-xs text-success">{notice}</p>}
			{error && <p role="alert" className="text-xs text-danger">{error}</p>}
		</ProviderSetupGate>
	);
}
