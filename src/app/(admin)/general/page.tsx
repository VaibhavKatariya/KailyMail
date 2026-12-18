"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Button, Field, Input, Label, PageHeader, Panel, SectionHeading, Switch } from "@/design-system";
import { loadGeneralSettings, saveGeneralSettings } from "./utils";

export default function GeneralSettingsPage() {
	const { t } = useLanguage();
	const [maxMb, setMaxMb] = useState(25);
	const [ceilingMb, setCeilingMb] = useState(25);
	const [loaded, setLoaded] = useState(false);
	const [saving, setSaving] = useState(false);
	const [status, setStatus] = useState("");
	const [unlimited, setUnlimited] = useState(true);
	const [limitGb, setLimitGb] = useState(10);
	const [driveSaving, setDriveSaving] = useState(false);
	const [driveStatus, setDriveStatus] = useState("");
	const [davEnabled, setDavEnabled] = useState(false);
	const [davSaving, setDavSaving] = useState(false);
	const [davStatus, setDavStatus] = useState("");
	const [sendAsEnabled, setSendAsEnabled] = useState(false);
	const [sendAsSaving, setSendAsSaving] = useState(false);
	const [sendAsStatus, setSendAsStatus] = useState("");

	useEffect(() => {
		let active = true;
		void loadGeneralSettings().then((settings) => {
			if (active) { setMaxMb(settings.outboundAttachmentMaxMb); setCeilingMb(settings.outboundAttachmentCeilingMb); setUnlimited(settings.driveStorageLimitGb === null); if (settings.driveStorageLimitGb !== null) setLimitGb(settings.driveStorageLimitGb); setDavEnabled(settings.davEnabled); setSendAsEnabled(settings.sendAs.enabled); setLoaded(true); }
		}).catch((error) => { if (active) setStatus(error instanceof Error ? error.message : t("general.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	async function save(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaving(true);
		setStatus("");
		try {
			const settings = await saveGeneralSettings({ outboundAttachmentMaxMb: maxMb });
			setMaxMb(settings.outboundAttachmentMaxMb);
			setStatus(t("general.saved"));
		} catch (error) {
			setStatus(error instanceof Error ? error.message : t("general.saveFailed"));
		} finally { setSaving(false); }
	}

	async function saveDrive(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setDriveSaving(true);
		setDriveStatus("");
		try {
			const settings = await saveGeneralSettings({ driveStorageLimitGb: unlimited ? null : limitGb });
			setUnlimited(settings.driveStorageLimitGb === null);
			if (settings.driveStorageLimitGb !== null) setLimitGb(settings.driveStorageLimitGb);
			setDriveStatus(t("general.driveSaved"));
		} catch (error) {
			setDriveStatus(error instanceof Error ? error.message : t("general.saveFailed"));
		} finally { setDriveSaving(false); }
	}

	async function saveDav(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setDavSaving(true);
		setDavStatus("");
		try {
			const settings = await saveGeneralSettings({ davEnabled });
			setDavEnabled(settings.davEnabled);
			setDavStatus(t("general.davSaved"));
		} catch (error) {
			setDavStatus(error instanceof Error ? error.message : t("general.saveFailed"));
		} finally { setDavSaving(false); }
	}

	async function saveSendAs(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSendAsSaving(true);
		setSendAsStatus("");
		try {
			const settings = await saveGeneralSettings({ sendAsEnabled });
			setSendAsEnabled(settings.sendAs.enabled);
			setSendAsStatus(t("general.saved"));
		} catch (error) {
			setSendAsStatus(error instanceof Error ? error.message : t("general.saveFailed"));
		} finally { setSendAsSaving(false); }
	}

	return <div className="space-y-6">
		<PageHeader title={t("general.title")} description={t("general.description")} />
		<Panel className="space-y-5">
			<SectionHeading level={2} title={t("general.attachments")} />
			<form onSubmit={save} className="space-y-4">
				<Field label={t("general.maxAttachments")} htmlFor="attachment-limit" hint={t("general.appliesToMax", { max: ceilingMb })}>
					<Input id="attachment-limit" type="number" min="1" max={ceilingMb} step="1" value={maxMb} onChange={(event) => setMaxMb(Number(event.target.value))} disabled={!loaded || saving} className="max-w-40" required />
				</Field>
				<div className="space-y-2 rounded-xl border border-line bg-surface-subtle p-4 text-sm text-fg-body">
					<p>{t("general.cloudflareLimit")}</p>
					<p>{t("general.largeFiles")}</p>
					<p>{t("general.largeFilesOthers")}</p>
				</div>
				{status && <p role="status" className="text-sm text-fg-body">{status}</p>}
				<Button type="submit" disabled={!loaded || saving || !Number.isInteger(maxMb) || maxMb < 1 || maxMb > ceilingMb}>{saving ? t("common.saving") : t("general.save")}</Button>
			</form>
		</Panel>
		<Panel className="space-y-5">
			<SectionHeading level={2} title={t("general.drive")} />
			<form onSubmit={saveDrive} className="space-y-4">
				<div className="flex items-center gap-3"><Switch id="drive-unlimited" checked={unlimited} onCheckedChange={setUnlimited} disabled={!loaded || driveSaving} /><Label htmlFor="drive-unlimited">{t("general.driveUnlimited")}</Label></div>
				{!unlimited && <Field label={t("general.driveLimit")} htmlFor="drive-limit"><Input id="drive-limit" type="number" min="0.01" max="1000000" step="any" value={limitGb} onChange={(event) => setLimitGb(Number(event.target.value))} disabled={!loaded || driveSaving} className="max-w-40" required /></Field>}
				<p className="text-sm text-fg-muted">{t("general.driveHint")}</p>
				{driveStatus && <p role="status" className="text-sm text-fg-body">{driveStatus}</p>}
				<Button type="submit" disabled={!loaded || driveSaving || (!unlimited && !(limitGb > 0))}>{driveSaving ? t("common.saving") : t("general.save")}</Button>
			</form>
		</Panel>
		<Panel className="space-y-5">
			<SectionHeading level={2} title={t("general.sendAs")} />
			<form onSubmit={saveSendAs} className="space-y-4">
				<div className="flex items-center gap-3"><Switch id="send-as-enabled" checked={sendAsEnabled} onCheckedChange={setSendAsEnabled} disabled={!loaded || sendAsSaving} /><Label htmlFor="send-as-enabled">{t("general.sendAsEnabled")}</Label></div>
				<p className="text-sm text-fg-muted">{t("general.sendAsHint")}</p>
				{sendAsStatus && <p role="status" className="text-sm text-fg">{sendAsStatus}</p>}
				<Button type="submit" disabled={!loaded || sendAsSaving}>{sendAsSaving ? t("common.saving") : t("general.save")}</Button>
			</form>
		</Panel>
		<Panel className="space-y-5">
			<SectionHeading level={2} title={t("general.dav")} />
			<form onSubmit={saveDav} className="space-y-4">
				<div className="flex items-center gap-3"><Switch id="dav-enabled" checked={davEnabled} onCheckedChange={setDavEnabled} disabled={!loaded || davSaving} /><Label htmlFor="dav-enabled">{t("general.davEnabled")}</Label></div>
				<p className="text-sm text-fg-muted">{t("general.davHint")}</p>
				{davStatus && <p role="status" className="text-sm text-fg-body">{davStatus}</p>}
				<Button type="submit" disabled={!loaded || davSaving}>{davSaving ? t("common.saving") : t("general.save")}</Button>
			</form>
		</Panel>
	</div>;
}
