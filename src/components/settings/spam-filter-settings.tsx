"use client";

import { useEffect, useState } from "react";
import { authFetch } from "@/lib/auth/client";
import { useLanguage } from "@/components/language-provider";
import { Alert, InfoRow, Input, Skeleton, Switch } from "@/design-system";

type Strictness = "relaxed" | "normal" | "strict";
type SpamSettings = { enabled?: boolean; strictness?: Strictness; error?: string };

const STRICTNESS_OPTIONS = [
	{ value: "relaxed", title: "settings.spam.strictness.relaxed" },
	{ value: "normal", title: "settings.spam.strictness.normal" },
	{ value: "strict", title: "settings.spam.strictness.strict" },
] as const;

export function SpamFilterSettings() {
	const { t } = useLanguage();
	const [enabled, setEnabled] = useState(true);
	const [strictness, setStrictness] = useState<Strictness>("strict");
	const [loading, setLoading] = useState(true);
	const [loaded, setLoaded] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		void authFetch("/api/settings/spam")
			.then(async (response) => {
				const data = await response.json() as SpamSettings;
				if (!response.ok) throw new Error(data.error ?? t("settings.spam.loadFailed"));
				setEnabled(data.enabled !== false);
				setStrictness(data.strictness ?? "strict");
			})
			.catch((nextError) => setError(nextError instanceof Error ? nextError.message : t("settings.spam.loadFailed")))
			.finally(() => { setLoading(false); setLoaded(true); });
	}, []);

	async function updateEnabled(nextEnabled: boolean) {
		const previous = enabled;
		setEnabled(nextEnabled);
		setLoading(true);
		setError(null);
		try {
			const response = await authFetch("/api/settings/spam", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ enabled: nextEnabled }),
			});
			const data = await response.json() as { enabled?: boolean; error?: string };
			if (!response.ok) throw new Error(data.error ?? t("settings.spam.updateFailed"));
			setEnabled(data.enabled !== false);
		} catch (nextError) {
			setEnabled(previous);
			setError(nextError instanceof Error ? nextError.message : t("settings.spam.updateFailed"));
		} finally {
			setLoading(false);
		}
	}

	async function updateStrictness(next: Strictness) {
		const previous = strictness;
		setStrictness(next);
		setLoading(true);
		setError(null);
		try {
			const response = await authFetch("/api/settings/spam", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ strictness: next }),
			});
			const data = await response.json() as SpamSettings;
			if (!response.ok) throw new Error(data.error ?? t("settings.spam.updateFailed"));
			setStrictness(data.strictness ?? next);
		} catch (nextError) {
			setStrictness(previous);
			setError(nextError instanceof Error ? nextError.message : t("settings.spam.updateFailed"));
		} finally {
			setLoading(false);
		}
	}

	return (
		<div>
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.spam.title")}</span>
						<span className="mt-1 block text-sm text-fg-muted">{t("settings.spam.description")}</span>
					</span>
					{!loaded ? <Skeleton className="h-6 w-11 rounded-full" /> : <Switch checked={enabled} disabled={loading} onCheckedChange={(value) => void updateEnabled(value)} aria-label={t("settings.spam.enable")} />}
				</label>
			</InfoRow>
			<div role="radiogroup" aria-label={t("settings.spam.strictness")} className="mt-3 rounded-xl border border-line bg-surface-subtle p-4">
				<p className="text-sm font-medium text-fg">{t("settings.spam.strictness")}</p>
				<p className="mt-1 text-sm text-fg-muted">{t("settings.spam.strictnessDescription")}</p>
				<div className="mt-3 space-y-2">
					{STRICTNESS_OPTIONS.map((option) => (
						<label key={option.value} className="flex cursor-pointer items-center gap-3">
							{!loaded ? <Skeleton className="h-4 w-4 rounded-full" /> : <Input
								type="radio"
								name="spam-strictness"
								checked={strictness === option.value}
								disabled={loading || !enabled}
								onChange={() => void updateStrictness(option.value)}
								className="h-4 w-4 shrink-0 border-0 bg-transparent p-0 accent-primary shadow-none"
							/>}
							<span className="text-sm text-fg">{t(option.title)}</span>
						</label>
					))}
				</div>
			</div>
			{error && <Alert tone="danger" role="alert" className="mt-2">{error}</Alert>}
		</div>
	);
}
