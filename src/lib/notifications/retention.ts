import { lte } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";

export const NOTIFICATION_RETENTION_DAYS = 30;

/** Deletes notifications older than 30 days. Runs once a day from the scheduled handler. */
export async function pruneOldNotifications(env: CloudflareEnv, now = new Date()): Promise<void> {
	const db = getDb(env);
	const cutoff = new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60_000);
	await db.delete(notifications).where(lte(notifications.createdAt, cutoff));
}
