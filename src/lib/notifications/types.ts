export const NOTIFICATION_CATEGORIES = [
	"mail",
	"follow_ups",
	"bookings",
	"calendar",
	"drive",
	"security",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationUrgency = "low" | "normal" | "high";

export type DispatchNotificationInput = {
	userIds: string[];
	category: NotificationCategory;
	type: string;
	title: string;
	body: string;
	url: string;
	tag: string;
	messageId?: string;
	urgency?: NotificationUrgency;
	ttl?: number;
	requireInteraction?: boolean;
	dedupeKey?: string;
	metadata?: Record<string, unknown>;
	silent?: boolean;
	skipRealtime?: boolean;
};

export type DispatchNotificationResult = {
	delivered: number;
	deduped: number;
	queuedRetries: number;
};

export type NotificationPreferenceDTO = {
	category: NotificationCategory;
	inAppEnabled: boolean;
	pushEnabled: boolean;
	locked: boolean;
};

export type NotificationRecordDTO = {
	id: string;
	category: NotificationCategory;
	type: string;
	title: string;
	body: string;
	url: string;
	tag: string;
	urgency: NotificationUrgency;
	metadata: Record<string, unknown> | null;
	readAt: string | null;
	createdAt: string;
};
