"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { useShortcuts } from "@/components/shortcuts";
import { Alert, InfoRow, Skeleton, Switch } from "@/design-system";

export function InboxShortcutsSettings() {
	const { t } = useLanguage();
	const {
		shortcutsEnabled,
		shortcutsPreferenceLoading,
		shortcutsPreferenceError,
		setShortcutsEnabled,
	} = useShortcuts();
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);

	return (
		<div>
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.shortcuts.title")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("settings.shortcuts.description")}
						</span>
					</span>
					{shortcutsPreferenceLoading ? <Skeleton className="h-6 w-11 rounded-full" /> : <Switch
						checked={shortcutsEnabled}
						disabled={shortcutsPreferenceLoading || saving}
						onCheckedChange={(enabled) => {
							setSaving(true);
							setSaveError(null);
							void setShortcutsEnabled(enabled)
								.catch((error) => setSaveError(error instanceof Error ? error.message : t("settings.shortcuts.failed")))
								.finally(() => setSaving(false));
						}}
						aria-label={t("settings.shortcuts.enable")}
					/>}
				</label>
			</InfoRow>
			{(saveError || shortcutsPreferenceError) && (
				<Alert tone="danger" role="alert" className="mt-2">{saveError || shortcutsPreferenceError}</Alert>
			)}
		</div>
	);
}
