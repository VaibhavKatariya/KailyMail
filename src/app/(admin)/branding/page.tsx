"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Palette } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { useBranding } from "@/components/branding-provider";
import { Button, Input, Label, PageHeader, Panel } from "@/design-system";
import { BRANDING_ICON_ACCEPT, saveBranding } from "./utils";

export default function BrandingPage() {
	const { t } = useLanguage();
	const branding = useBranding();
	const [appName, setAppName] = useState(branding.appName);
	const [icon, setIcon] = useState<File | null>(null);
	const [preview, setPreview] = useState<string | null>(null);
	const [status, setStatus] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);
	const previewRef = useRef<string | null>(null);
	const [syncedAppName, setSyncedAppName] = useState(branding.appName);

	// Reset the field whenever the saved name changes.
	if (syncedAppName !== branding.appName) {
		setSyncedAppName(branding.appName);
		setAppName(branding.appName);
	}

	// Free the preview's object URL when leaving the page.
	useEffect(() => () => {
		if (previewRef.current) URL.revokeObjectURL(previewRef.current);
	}, []);

	function pickIcon(file: File | null) {
		setIcon(file);
		setPreviewUrl(file ? URL.createObjectURL(file) : null);
	}

	function setPreviewUrl(url: string | null) {
		if (previewRef.current) URL.revokeObjectURL(previewRef.current);
		previewRef.current = url;
		setPreview(url);
	}

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaving(true);
		setStatus(null);
		try {
			await saveBranding(appName.trim(), icon);
			await branding.refreshBranding();
			setIcon(null);
			// Drop the preview and the file input's value so the same file can be chosen again.
			setPreviewUrl(null);
			if (inputRef.current) inputRef.current.value = "";
			setStatus(t("branding.updated"));
		} catch (error) {
			setStatus(error instanceof Error ? error.message : t("branding.saveFailed"));
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="space-y-6">
			<PageHeader title={t("branding.title")} description={t("branding.description")} />
			<Panel className="space-y-6">
				<div className="space-y-1">
					<h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-fg"><Palette className="h-5 w-5" />{t("branding.identity")}</h2>
					<p className="text-sm text-fg-muted">{t("branding.faviconNote")}</p>
				</div>
				<form onSubmit={submit} className="space-y-6">
					<div className="space-y-2">
						<Label htmlFor="appName">{t("branding.appName")}</Label>
						<Input id="appName" value={appName} maxLength={60} onChange={(event) => setAppName(event.target.value)} required />
					</div>
					<div className="space-y-2">
						<Label>{t("branding.appIcon")}</Label>
						<Input ref={inputRef} type="file" accept={BRANDING_ICON_ACCEPT} className="hidden" onChange={(event) => pickIcon(event.target.files?.[0] ?? null)} />
						<Button type="button" variant="outline" onClick={() => inputRef.current?.click()} className="flex h-auto items-center gap-4 rounded-xl border-dashed border-line-strong bg-surface p-4 text-left hover:bg-surface-subtle">
							<img src={preview ?? branding.iconUrl} alt={t("branding.iconPreview")} className="h-16 w-16 rounded-xl object-cover" />
							<span className="text-sm font-normal text-fg-body"><ImagePlus className="mb-1 h-5 w-5" />{t("branding.chooseImage")}<br /><span className="text-xs text-fg-muted">{t("branding.maxSize")}</span></span>
						</Button>
					</div>
					{status && <p role="status" className="text-sm text-fg-body">{status}</p>}
					<Button type="submit" disabled={saving || !appName.trim()}>{saving ? t("common.saving") : t("branding.save")}</Button>
				</form>
			</Panel>
		</div>
	);
}
