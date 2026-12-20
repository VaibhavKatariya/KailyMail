import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { notificationPreferences } from "@/db/schema";
import {
	NOTIFICATION_CATEGORIES,
	type NotificationCategory,
	type NotificationPreferenceDTO,
} from "./types";

export async function getUserNotificationPreferences(
	env: CloudflareEnv,
	userId: string,
): Promise<NotificationPreferenceDTO[]> {
	const db = getDb(env);
	const rows = await db
		.select({
			category: notificationPreferences.category,
			inAppEnabled: notificationPreferences.inAppEnabled,
			pushEnabled: notificationPreferences.pushEnabled,
		})
		.from(notificationPreferences)
		.where(eq(notificationPreferences.userId, userId));

	const byCategory = new Map<string, { inAppEnabled: boolean; pushEnabled: boolean }>();
	for (const row of rows) {
		byCategory.set(row.category, {
			inAppEnabled: row.inAppEnabled,
			pushEnabled: row.pushEnabled,
		});
	}

	return NOTIFICATION_CATEGORIES.map((category) => {
		if (category === "security") {
			return {
				category,
				inAppEnabled: true,
				pushEnabled: true,
				locked: true,
			};
		}
		const saved = byCategory.get(category);
		return {
			category,
			inAppEnabled: saved ? saved.inAppEnabled : true,
			pushEnabled: saved ? saved.pushEnabled : true,
			locked: false,
		};
	});
}

export async function updateUserNotificationPreferences(
	env: CloudflareEnv,
	userId: string,
	updates: Array<{
		category: NotificationCategory;
		inAppEnabled: boolean;
		pushEnabled: boolean;
	}>,
): Promise<NotificationPreferenceDTO[]> {
	const db = getDb(env);
	const now = new Date();
	const existingRows = await db
		.select({
			id: notificationPreferences.id,
			category: notificationPreferences.category,
		})
		.from(notificationPreferences)
		.where(eq(notificationPreferences.userId, userId));

	const existingIdByCategory = new Map<string, string>();
	for (const row of existingRows) {
		existingIdByCategory.set(row.category, row.id);
	}

	const normalizedUpdates = new Map<
		NotificationCategory,
		{ inAppEnabled: boolean; pushEnabled: boolean }
	>();
	for (const update of updates) {
		if (update.category === "security") {
			normalizedUpdates.set("security", { inAppEnabled: true, pushEnabled: true });
		} else {
			normalizedUpdates.set(update.category, {
				inAppEnabled: Boolean(update.inAppEnabled),
				pushEnabled: Boolean(update.pushEnabled),
			});
		}
	}
	// Always keep security locked on even if omitted from updates.
	normalizedUpdates.set("security", { inAppEnabled: true, pushEnabled: true });

	for (const [category, values] of normalizedUpdates) {
		const existingId = existingIdByCategory.get(category);
		if (existingId) {
			await db
				.update(notificationPreferences)
				.set({
					inAppEnabled: values.inAppEnabled,
					pushEnabled: values.pushEnabled,
					updatedAt: now,
				})
				.where(eq(notificationPreferences.id, existingId));
		} else {
			await db.insert(notificationPreferences).values({
				id: crypto.randomUUID(),
				userId,
				category,
				inAppEnabled: values.inAppEnabled,
				pushEnabled: values.pushEnabled,
				updatedAt: now,
			});
		}
	}

	return getUserNotificationPreferences(env, userId);
}

export async function getEffectivePreferencesForUsers(
	env: CloudflareEnv,
	userIds: string[],
	category: NotificationCategory,
): Promise<Map<string, { inAppEnabled: boolean; pushEnabled: boolean }>> {
	const uniqueUserIds = [...new Set(userIds.filter(Boolean))];
	const result = new Map<string, { inAppEnabled: boolean; pushEnabled: boolean }>();
	if (uniqueUserIds.length === 0) return result;

	for (const userId of uniqueUserIds) {
		result.set(userId, { inAppEnabled: true, pushEnabled: true });
	}
	if (category === "security") return result;

	const db = getDb(env);
	const rows = await db
		.select({
			userId: notificationPreferences.userId,
			inAppEnabled: notificationPreferences.inAppEnabled,
			pushEnabled: notificationPreferences.pushEnabled,
		})
		.from(notificationPreferences)
		.where(
			and(
				inArray(notificationPreferences.userId, uniqueUserIds),
				eq(notificationPreferences.category, category),
			),
		);

	for (const row of rows) {
		result.set(row.userId, {
			inAppEnabled: row.inAppEnabled,
			pushEnabled: row.pushEnabled,
		});
	}

	return result;
}
