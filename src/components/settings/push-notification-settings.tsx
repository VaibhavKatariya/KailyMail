"use client";

import { useEffect, useState } from "react";
import { LockKeyhole } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Alert, InfoRow, Skeleton, SkeletonRows, Switch } from "@/design-system";
import {
	disablePushNotifications,
	enablePushNotifications,
	getPushState,
} from "@/lib/push/client";

type NotificationCategory =
	| "mail"
	| "follow_ups"
	| "bookings"
	| "calendar"
	| "drive"
	| "security";

type NotificationPreference = {
	category: NotificationCategory;
	inAppEnabled: boolean;
	pushEnabled: boolean;
	locked: boolean;
};

type State = {
	loading: boolean;
	supported: boolean;
	configured: boolean;
	permission: NotificationPermission | "unsupported";
	subscribed: boolean;
	error: string | null;
};

const initialState: State = {
	loading: true,
	supported: false,
	configured: false,
	permission: "unsupported",
	subscribed: false,
	error: null,
};

const CATEGORY_META: Array<{
	category: NotificationCategory;
	label: string;
	description: string;
}> = [
	{
		category: "mail",
		label: "Mail",
		description: "New incoming messages in your inbox.",
	},
	{
		category: "follow_ups",
		label: "Follow-ups",
		description: "Reminders when a follow-up is due.",
	},
	{
		category: "bookings",
		label: "Bookings",
		description: "New bookings scheduled through your links.",
	},
	{
		category: "calendar",
		label: "Calendar",
		description: "Event reminders, invites, updates, and RSVPs.",
	},
	{
		category: "drive",
		label: "Drive",
		description: "Files or folders shared with you.",
	},
	{
		category: "security",
		label: "Security alerts",
		description: "New sign-ins and account security events.",
	},
];

export function PushNotificationSettings() {
	const { t } = useLanguage();
	const [state, setState] = useState<State>(initialState);
	const [preferences, setPreferences] = useState<NotificationPreference[]>([]);
	const [prefsLoading, setPrefsLoading] = useState(true);
	const [prefsSaving, setPrefsSaving] = useState(false);
	const [prefsError, setPrefsError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		getPushState()
			.then((next) => {
				if (!cancelled) setState({ ...next, loading: false, error: null });
			})
			.catch((error) => {
				if (!cancelled) {
					setState((current) => ({
						...current,
						loading: false,
						error: error instanceof Error ? error.message : t("settings.push.loadFailed"),
					}));
				}
			});
		return () => {
			cancelled = true;
		};
		// Translations are only read when an error happens; reloading push state on a language change is not needed.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		let cancelled = false;
		fetch("/api/notifications/preferences", { cache: "no-store" })
			.then(async (response) => {
				if (!response.ok) throw new Error("Could not load notification categories.");
				return (await response.json()) as { preferences?: NotificationPreference[] };
			})
			.then((data) => {
				if (cancelled) return;
				setPreferences(Array.isArray(data.preferences) ? data.preferences : []);
				setPrefsError(null);
			})
			.catch((error) => {
				if (cancelled) return;
				setPrefsError(
					error instanceof Error ? error.message : "Could not load notification categories.",
				);
			})
			.finally(() => {
				if (!cancelled) setPrefsLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const updatePreference = (
		category: NotificationCategory,
		field: "inAppEnabled" | "pushEnabled",
		value: boolean,
	) => {
		const target = preferences.find((pref) => pref.category === category);
		if (!target || target.locked || prefsSaving) return;

		const previous = preferences;
		const next = preferences.map((pref) =>
			pref.category === category ? { ...pref, [field]: value } : pref,
		);
		setPreferences(next);
		setPrefsSaving(true);
		setPrefsError(null);

		void fetch("/api/notifications/preferences", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				preferences: next.map(({ category: cat, inAppEnabled, pushEnabled }) => ({
					category: cat,
					inAppEnabled,
					pushEnabled,
				})),
			}),
		})
			.then(async (response) => {
				if (!response.ok) throw new Error("Could not save notification preferences.");
				const data = (await response.json()) as { preferences?: NotificationPreference[] };
				if (Array.isArray(data.preferences)) {
					setPreferences(data.preferences);
				}
			})
			.catch((error) => {
				setPreferences(previous);
				setPrefsError(
					error instanceof Error ? error.message : "Could not save notification preferences.",
				);
			})
			.finally(() => {
				setPrefsSaving(false);
			});
	};

	const disabled =
		state.loading ||
		!state.supported ||
		(!state.configured && !state.subscribed) ||
		(state.permission === "denied" && !state.subscribed);
	let description = t("settings.push.description");
	if (state === initialState) description = t("settings.push.description");
	else if (!state.supported) description = t("settings.push.unsupported");
	else if (!state.configured) description = t("settings.push.notConfigured");
	else if (state.permission === "denied") description = t("settings.push.blocked");

	return (
		<div className="space-y-6">
			<div>
				<InfoRow asChild>
					<label>
						<span className="flex-1">
							<span className="block text-sm font-medium text-fg">{t("settings.push.title")}</span>
							<span className="mt-1 block text-sm text-fg-muted">{description}</span>
						</span>
						{state === initialState ? (
							<Skeleton className="h-6 w-11 rounded-full" />
						) : (
							<Switch
								checked={state.subscribed}
								disabled={disabled}
								onCheckedChange={(enabled) => {
									setState((current) => ({ ...current, loading: true, error: null }));
									void (enabled ? enablePushNotifications() : disablePushNotifications())
										.then(() => getPushState())
										.then((next) => setState({ ...next, loading: false, error: null }))
										.catch((error) => {
											setState((current) => ({
												...current,
												loading: false,
												error:
													error instanceof Error
														? error.message
														: t("settings.push.updateFailed"),
											}));
										});
								}}
								aria-label={t("settings.push.toggleLabel")}
							/>
						)}
					</label>
				</InfoRow>
				{state.error && (
					<Alert tone="danger" role="alert" className="mt-2">
						{state.error}
					</Alert>
				)}
			</div>

			<div className="space-y-3">
				<div>
					<h3 className="text-sm font-semibold text-fg">Notification Categories</h3>
					<p className="mt-1 text-sm text-fg-muted">
						Choose which categories appear in your notification bell or send browser push alerts.
					</p>
				</div>

				{prefsError && (
					<Alert tone="danger" role="alert">
						{prefsError}
					</Alert>
				)}

				{prefsLoading ? (
					<SkeletonRows count={4} compact />
				) : (
					<div className="overflow-x-auto rounded-xl border border-line bg-surface">
						<table className="w-full border-collapse text-left text-sm">
							<thead>
								<tr className="border-b border-line bg-surface-subtle text-xs font-medium text-fg-muted">
									<th className="px-4 py-2.5 font-medium">Category</th>
									<th className="px-4 py-2.5 text-center font-medium">In-app</th>
									<th className="px-4 py-2.5 text-center font-medium">Push</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-line-subtle">
								{CATEGORY_META.map(({ category, label, description: categoryDescription }) => {
									const pref = preferences.find((entry) => entry.category === category);
									const isLocked = pref?.locked ?? category === "security";
									const inAppEnabled = isLocked ? true : (pref?.inAppEnabled ?? true);
									const pushEnabled = isLocked ? true : (pref?.pushEnabled ?? true);

									return (
										<tr key={category}>
											<td className="px-4 py-3">
												<div className="flex items-center gap-1.5 font-medium text-fg">
													<span>{label}</span>
													{isLocked && (
														<LockKeyhole
															className="h-3.5 w-3.5 text-fg-muted"
															aria-hidden="true"
														/>
													)}
												</div>
												<p className="mt-0.5 text-xs text-fg-muted">
													{isLocked
														? "Always on for account security"
														: categoryDescription}
												</p>
											</td>
											<td className="px-4 py-3 text-center">
												<div className="inline-flex justify-center">
													<Switch
														checked={inAppEnabled}
														disabled={isLocked || prefsSaving}
														onCheckedChange={(checked) =>
															updatePreference(category, "inAppEnabled", checked)
														}
														aria-label={`${label} in-app notifications`}
													/>
												</div>
											</td>
											<td className="px-4 py-3 text-center">
												<div className="inline-flex justify-center">
													<Switch
														checked={pushEnabled}
														disabled={isLocked || prefsSaving}
														onCheckedChange={(checked) =>
															updatePreference(category, "pushEnabled", checked)
														}
														aria-label={`${label} push notifications`}
													/>
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</div>
		</div>
	);
}
