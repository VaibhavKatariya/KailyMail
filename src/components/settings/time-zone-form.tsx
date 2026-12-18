"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Button, Field, Input, PanelSection, Skeleton } from "@/design-system";
import { saveUserTimeZonePreference } from "@/lib/time/client";
import { formatCurrentTimeInZone, listTimeZones, updateUserTimeZone } from "./time-zone-form-utils";
import type { TimeZoneFormProps } from "./time-zone-form-types";

export function TimeZoneForm({ userId, initialTimeZone }: TimeZoneFormProps) {
	const { t } = useLanguage();
	const [timeZone, setTimeZone] = useState(initialTimeZone ?? "");
	const [savedTimeZone, setSavedTimeZone] = useState(initialTimeZone ?? "");
	const loading = !userId;
	const [synced, setSynced] = useState({ userId, initialTimeZone });
	if (synced.userId !== userId || synced.initialTimeZone !== initialTimeZone) {
		setSynced({ userId, initialTimeZone });
		setTimeZone(initialTimeZone ?? "");
		setSavedTimeZone(initialTimeZone ?? "");
	}
	const [saving, setSaving] = useState(false);
	const [status, setStatus] = useState<string | null>(null);
	const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
	const currentZone = timeZone.trim() || deviceTimeZone;
	const validZone = (() => {
		try { return formatCurrentTimeInZone(currentZone); }
		catch { return null; }
	})();

	return (
		<PanelSection title={t("settings.timeZone.title")} description={t("settings.timeZone.description", { zone: deviceTimeZone })}>
			<form className="space-y-4" onSubmit={(event) => {
				event.preventDefault();
				if (!userId) return;
				setSaving(true);
				setStatus(null);
				void updateUserTimeZone(timeZone).then((saved) => {
					setTimeZone(saved ?? "");
					setSavedTimeZone(saved ?? "");
					saveUserTimeZonePreference(userId, saved);
					setStatus(t("common.saved"));
				}).catch((error) => setStatus(error instanceof Error ? error.message : t("settings.timeZone.failed"))).finally(() => setSaving(false));
			}}>
				<Field
					label={t("settings.timeZone.title")}
					htmlFor="account-time-zone"
					spacing="md"
					hint={!loading && validZone ? t("settings.timeZone.current", { time: validZone }) : undefined}
				>
					{loading ? <Skeleton className="h-10 w-full" /> : <Input id="account-time-zone" list="account-time-zone-options" value={timeZone} onChange={(event) => { setTimeZone(event.target.value); setStatus(null); }} placeholder={t("settings.timeZone.placeholder", { zone: deviceTimeZone })} autoComplete="off" />}
					<datalist id="account-time-zone-options">{listTimeZones(deviceTimeZone).map((zone) => <option key={zone} value={zone} />)}</datalist>
				</Field>
				<div className="flex items-center gap-3">
					<Button type="submit" disabled={loading || saving || timeZone.trim() === savedTimeZone || !validZone}>{saving ? t("common.saving") : t("settings.timeZone.save")}</Button>
					{status && <p className="text-sm text-fg-muted" role="status">{status}</p>}
				</div>
			</form>
		</PanelSection>
	);
}
