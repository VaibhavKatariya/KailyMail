"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
	Bell,
	CalendarDays,
	Check,
	Clock,
	HardDrive,
	Mail,
	ShieldAlert,
} from "@/components/icons";
import {
	Alert,
	Badge,
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
	EmptyState,
	IconButton,
	Spinner,
} from "@/design-system";
import { cn } from "@/lib/utils";

export type NotificationCategory =
	| "mail"
	| "follow_ups"
	| "bookings"
	| "calendar"
	| "drive"
	| "security";

type NotificationItem = {
	id: string;
	category: NotificationCategory;
	type: string;
	title: string;
	body: string;
	url: string;
	tag: string;
	urgency: "low" | "normal" | "high";
	metadata: Record<string, unknown> | null;
	readAt: string | null;
	createdAt: string;
};

type NotificationsResponse = {
	notifications?: NotificationItem[];
	unreadCount?: number;
};

const POLL_INTERVAL_MS = 60_000;
const FETCH_LIMIT = 25;

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
	mail: "Mail",
	follow_ups: "Follow-ups",
	bookings: "Bookings",
	calendar: "Calendar",
	drive: "Drive",
	security: "Security",
};

function CategoryIcon({ category }: { category: NotificationCategory }) {
	switch (category) {
		case "mail":
			return <Mail className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />;
		case "follow_ups":
			return <Clock className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />;
		case "bookings":
		case "calendar":
			return <CalendarDays className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />;
		case "drive":
			return <HardDrive className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />;
		case "security":
			return <ShieldAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />;
		default:
			return <Bell className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />;
	}
}

function formatRelativeTime(iso: string): string {
	const timestamp = Date.parse(iso);
	if (Number.isNaN(timestamp)) return "";
	const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
	if (diffSeconds < 60) return "just now";
	const diffMinutes = Math.floor(diffSeconds / 60);
	if (diffMinutes < 60) return `${diffMinutes}m`;
	const diffHours = Math.floor(diffMinutes / 60);
	if (diffHours < 24) return `${diffHours}h`;
	const diffDays = Math.floor(diffHours / 24);
	if (diffDays < 7) return `${diffDays}d`;
	return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function getSafeSameOriginPath(rawUrl: string): string | null {
	if (!rawUrl || typeof window === "undefined") return null;
	try {
		const parsed = new URL(rawUrl, window.location.origin);
		if (parsed.origin !== window.location.origin) return null;
		return `${parsed.pathname}${parsed.search}${parsed.hash}`;
	} catch {
		return null;
	}
}

export function NotificationBell() {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [notifications, setNotifications] = useState<NotificationItem[]>([]);
	const [unreadCount, setUnreadCount] = useState(0);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [markingAll, setMarkingAll] = useState(false);

	const loadNotifications = useCallback(async (signal?: AbortSignal) => {
		try {
			const response = await fetch(`/api/notifications?limit=${FETCH_LIMIT}&unreadOnly=false`, {
				cache: "no-store",
				signal,
			});
			if (!response.ok) {
				throw new Error("Could not load notifications.");
			}
			const data = (await response.json()) as NotificationsResponse;
			setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
			setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
			setError(null);
		} catch (err) {
			if (signal?.aborted) return;
			setError(err instanceof Error ? err.message : "Could not load notifications.");
		} finally {
			if (!signal?.aborted) setLoading(false);
		}
	}, []);

	useEffect(() => {
		const controller = new AbortController();
		let active = true;

		const fetchNotifications = (signal?: AbortSignal) => {
			fetch(`/api/notifications?limit=${FETCH_LIMIT}&unreadOnly=false`, {
				cache: "no-store",
				signal,
			})
				.then(async (response) => {
					if (!response.ok) throw new Error("Could not load notifications.");
					return (await response.json()) as NotificationsResponse;
				})
				.then((data) => {
					if (!active || signal?.aborted) return;
					setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
					setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
					setError(null);
				})
				.catch((err) => {
					if (!active || signal?.aborted) return;
					setError(err instanceof Error ? err.message : "Could not load notifications.");
				})
				.finally(() => {
					if (active && !signal?.aborted) setLoading(false);
				});
		};

		fetchNotifications(controller.signal);

		const onFocus = () => {
			fetchNotifications();
		};
		const onNotificationEvent = () => {
			fetchNotifications();
		};
		const interval = window.setInterval(() => {
			if (document.visibilityState === "visible") {
				fetchNotifications();
			}
		}, POLL_INTERVAL_MS);

		window.addEventListener("focus", onFocus);
		window.addEventListener("online", onFocus);
		window.addEventListener("kailymail:notification", onNotificationEvent);

		return () => {
			active = false;
			controller.abort();
			window.clearInterval(interval);
			window.removeEventListener("focus", onFocus);
			window.removeEventListener("online", onFocus);
			window.removeEventListener("kailymail:notification", onNotificationEvent);
		};
	}, []);

	const handleOpenChange = useCallback(
		(nextOpen: boolean) => {
			setOpen(nextOpen);
			if (nextOpen) {
				void loadNotifications();
			}
		},
		[loadNotifications],
	);

	const handleMarkAllRead = useCallback(async () => {
		if (unreadCount === 0 || markingAll) return;
		setMarkingAll(true);
		setError(null);
		const nowIso = new Date().toISOString();
		try {
			const response = await fetch("/api/notifications/read-all", { method: "POST" });
			if (!response.ok) {
				throw new Error("Could not mark notifications as read.");
			}
			setNotifications((current) =>
				current.map((item) => (item.readAt ? item : { ...item, readAt: nowIso })),
			);
			setUnreadCount(0);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not mark notifications as read.");
		} finally {
			setMarkingAll(false);
		}
	}, [markingAll, unreadCount]);

	const handleSelectNotification = useCallback(
		(item: NotificationItem) => {
			const isUnread = !item.readAt;
			if (isUnread) {
				const nowIso = new Date().toISOString();
				setNotifications((current) =>
					current.map((entry) => (entry.id === item.id ? { ...entry, readAt: nowIso } : entry)),
				);
				setUnreadCount((current) => Math.max(0, current - 1));
				void fetch(`/api/notifications/${encodeURIComponent(item.id)}/read`, {
					method: "POST",
				}).catch(() => {
					void loadNotifications();
				});
			}

			setOpen(false);
			const safePath = getSafeSameOriginPath(item.url);
			if (safePath) {
				router.push(safePath);
			}
		},
		[loadNotifications, router],
	);

	const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);
	const triggerLabel =
		unreadCount > 0 ? `Notifications (${badgeText} unread)` : "Notifications";

	return (
		<DropdownMenu open={open} onOpenChange={handleOpenChange}>
			<DropdownMenuTrigger asChild>
				<IconButton aria-label={triggerLabel} className="relative shrink-0">
					<span className="relative inline-flex items-center justify-center">
						<Bell className="h-5 w-5" aria-hidden="true" />
						{unreadCount > 0 && (
							<span
								aria-hidden="true"
								className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold leading-none text-on-fill"
							>
								{badgeText}
							</span>
						)}
					</span>
				</IconButton>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
				<div className="flex items-center justify-between gap-2 px-3 py-2.5">
					<div className="flex items-center gap-2">
						<span className="text-sm font-semibold text-fg">Notifications</span>
						{unreadCount > 0 && <Badge variant="secondary">{badgeText}</Badge>}
					</div>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						disabled={unreadCount === 0 || markingAll}
						onClick={() => void handleMarkAllRead()}
					>
						<Check className="h-3.5 w-3.5" aria-hidden="true" />
						Mark all read
					</Button>
				</div>
				<DropdownMenuSeparator className="my-0" />
				{error && (
					<div className="p-2">
						<Alert tone="danger" role="alert">
							{error}
						</Alert>
					</div>
				)}
				<div className="max-h-96 overflow-y-auto p-1">
					{loading ? (
						<div className="flex items-center justify-center gap-2 py-8 text-sm text-fg-muted">
							<Spinner size="sm" />
							Loading notifications...
						</div>
					) : notifications.length === 0 ? (
						<EmptyState className="py-8">No notifications yet.</EmptyState>
					) : (
						notifications.map((item) => {
							const isUnread = !item.readAt;
							const categoryLabel = CATEGORY_LABELS[item.category] ?? item.category;
							const relativeTime = formatRelativeTime(item.createdAt);
							return (
								<DropdownMenuItem
									key={item.id}
									onSelect={() => handleSelectNotification(item)}
									className={cn(
										"items-start gap-2.5 rounded-lg px-2.5 py-2.5",
										isUnread && "bg-surface-subtle",
									)}
								>
									<span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted">
										<CategoryIcon category={item.category} />
									</span>
									<span className="min-w-0 flex-1">
										<span className="flex items-center justify-between gap-2">
											<span className="flex min-w-0 items-center gap-1.5">
												<span className="text-xs font-medium text-fg-muted">{categoryLabel}</span>
												{isUnread && (
													<span
														className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
														aria-label="Unread"
													/>
												)}
											</span>
											{relativeTime && (
												<span className="shrink-0 text-xs text-fg-subtle">{relativeTime}</span>
											)}
										</span>
										<span
											className={cn(
												"mt-0.5 block truncate text-sm",
												isUnread ? "font-semibold text-fg" : "font-medium text-fg-body",
											)}
										>
											{item.title}
										</span>
										{item.body && (
											<span className="mt-0.5 line-clamp-2 block text-xs text-fg-muted">
												{item.body}
											</span>
										)}
									</span>
								</DropdownMenuItem>
							);
						})
					)}
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
