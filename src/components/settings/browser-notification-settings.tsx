"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, InfoRow, Switch } from "@/design-system";
import {
	areBrowserNotificationsEnabled,
	setBrowserNotificationsEnabled,
} from "@/hooks/message-realtime-utils";

export function BrowserNotificationSettings() {
	const { t } = useLanguage();
	const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
	const [enabled, setEnabled] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const refresh = () => {
			setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
			setEnabled(areBrowserNotificationsEnabled());
		};
		refresh();
		window.addEventListener("focus", refresh);
		window.addEventListener("storage", refresh);
		return () => {
			window.removeEventListener("focus", refresh);
			window.removeEventListener("storage", refresh);
		};
	}, []);

	return (
		<div>
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.notifications.title")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("settings.notifications.description")}
						</span>
					</span>
					<Switch
						checked={permission === "granted" && enabled}
						disabled={permission === "unsupported" || permission === "denied"}
						onCheckedChange={(nextEnabled) => {
							setError(null);
							if (!nextEnabled) {
								try {
									setBrowserNotificationsEnabled(false);
									setEnabled(false);
								} catch {
									setError(t("settings.notifications.saveFailed"));
								}
								return;
							}
							void (async () => {
								try {
									const nextPermission = permission === "granted" ? permission : await Notification.requestPermission();
									setPermission(nextPermission);
									if (nextPermission !== "granted") return;
									setBrowserNotificationsEnabled(true);
									setEnabled(true);
								} catch {
									setError(t("settings.notifications.enableFailed"));
								}
							})();
						}}
						aria-label={t("settings.notifications.enable")}
					/>
				</label>
			</InfoRow>
			{permission === "denied" && (
				<p className="mt-2 px-4 text-sm text-fg-muted">{t("settings.notifications.blocked")}</p>
			)}
			{permission === "unsupported" && (
				<p className="mt-2 px-4 text-sm text-fg-muted">{t("settings.notifications.unavailable")}</p>
			)}
			{error && <Alert tone="danger" role="alert" className="mt-2">{error}</Alert>}
		</div>
	);
}
