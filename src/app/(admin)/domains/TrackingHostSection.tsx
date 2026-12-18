"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Info, Link2 } from "@/components/icons";
import { Alert, Button, Tooltip } from "@/design-system";
import { requestJson } from "./api";
import CredentialRow from "./CredentialRow";
import { StatusBadge, StatusRow } from "./status-row";
import { probeTrackingHost } from "./tracking-host-utils";
import type { Domain, DomainPlatform } from "./types";

type TrackingHostResponse = { hostname: string | null; available: boolean };

/** The hostname that serves this domain's read-receipt pixels, so they match the sender domain. */
export default function TrackingHostSection({ domain, runtime }: { domain: Domain; runtime: DomainPlatform["runtime"] }) {
	const { t } = useLanguage();
	const [saved, setSaved] = useState<TrackingHostResponse | null>(null);
	const [value, setValue] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [probe, setProbe] = useState<{ hostname: string; ok: boolean } | null>(null);

	useEffect(() => {
		let active = true;
		requestJson<TrackingHostResponse>(`/api/domains/${domain.id}/tracking`, "GET")
			.then((data) => {
				if (!active) return;
				setSaved(data);
				setValue(data.hostname ?? "");
			})
			.catch(() => { if (active) setSaved({ hostname: null, available: false }); });
		return () => { active = false; };
	}, [domain.id]);

	useEffect(() => {
		const hostname = saved?.hostname;
		if (!hostname) return;
		let active = true;
		void probeTrackingHost(hostname).then((ok) => { if (active) setProbe({ hostname, ok }); });
		return () => { active = false; };
	}, [saved?.hostname]);

	async function save(hostname: string | null) {
		setBusy(true);
		setError("");
		try {
			const data = await requestJson<TrackingHostResponse>(`/api/domains/${domain.id}/tracking`, "PUT", { hostname });
			setSaved(data);
			setValue(data.hostname ?? "");
		} catch (err) {
			setError(err instanceof Error ? err.message : t("domains.requestFailed"));
		} finally {
			setBusy(false);
		}
	}

	if (!saved) return null;
	const reachable = !saved.hostname ? null : probe?.hostname !== saved.hostname ? "checking" : probe.ok ? "ok" : "failed";
	const ok = !!saved.hostname && reachable === "ok";
	const failed = !!saved.hostname && reachable === "failed";
	// Nothing to report until an address is saved.
	const status = !saved.hostname
		? null
		: reachable === "ok"
			? t("domains.tracking.reachable", { host: saved.hostname })
			: reachable === "failed"
				? t(runtime === "cloudflare" ? "domains.tracking.unreachable" : "domains.tracking.unreachableServer", { host: saved.hostname })
				: t("domains.checking");

	const hostHint = t(runtime === "cloudflare" ? "domains.tracking.hostHint" : "domains.tracking.hostHintServer");
	const info = (
		<Tooltip label={hostHint}>
			<span tabIndex={0} aria-label={hostHint} className="inline-flex text-fg-muted"><Info className="h-3.5 w-3.5" /></span>
		</Tooltip>
	);

	return (
		<section className="mt-3">
			<ul className="space-y-2">
				{saved.available ? (
					<CredentialRow
						ok={ok}
						// Optional: unset is a normal state, so it gets a neutral icon rather than a warning.
						badge={!saved.hostname || reachable === "checking" ? (
							<span className="flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface"><Link2 className="h-4 w-4 text-fg-muted" /></span>
						) : <StatusBadge ok={ok} tone="neutral" />}
						surface={ok ? "border border-success-line bg-success-tint" : failed ? "border border-warning-line bg-warning-tint" : "border border-line bg-surface-subtle"}
						label={t("domains.tracking.host")}
						info={info}
						hint={t("domains.tracking.description")}
						value={value}
						resetValue={saved.hostname ?? ""}
						savedText={saved.hostname ?? ""}
						placeholder={`mail.${domain.hostname}`}
						editing={!!value.trim() && value.trim().toLowerCase() !== saved.hostname}
						busy={busy}
						onChange={setValue}
						onSave={() => void save(value)}
						note={status && <p className={failed ? "mt-1 text-xs text-warning" : "mt-1 text-xs text-fg-muted"}>{status}</p>}
						extra={saved.hostname ? (
							<Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void save(null)}>
								{t("domains.tracking.remove")}
							</Button>
						) : undefined}
					/>
				) : (
					<StatusRow ok={false} surface="border border-line bg-surface-subtle" title={<span className="flex items-center gap-1">{t("domains.tracking.host")}{info}</span>} hint={t("domains.tracking.description")}>
						{t("domains.tracking.migrationRequired")}
					</StatusRow>
				)}
			</ul>
			{error && <Alert tone="danger" role="alert" className="mt-2">{error}</Alert>}
		</section>
	);
}
