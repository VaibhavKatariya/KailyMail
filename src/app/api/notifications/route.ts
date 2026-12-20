import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import type {
	NotificationCategory,
	NotificationRecordDTO,
	NotificationUrgency,
} from "@/lib/notifications/types";

function parseMetadata(value: string | null): Record<string, unknown> | null {
	if (!value) return null;
	try {
		const parsed = JSON.parse(value);
		return parsed && typeof parsed === "object" && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

export async function GET(request: Request) {
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const searchParams = new URL(request.url).searchParams;
	const rawLimit = Number(searchParams.get("limit") ?? "25");
	const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 100) : 25;
	const unreadOnlyParam = searchParams.get("unreadOnly");
	const unreadOnly = unreadOnlyParam === "true" || unreadOnlyParam === "1";

	const db = getDb(env);
	const filter = unreadOnly
		? and(eq(notifications.userId, user.id), isNull(notifications.readAt))
		: eq(notifications.userId, user.id);

	const [rows, countRows] = await Promise.all([
		db
			.select({
				id: notifications.id,
				category: notifications.category,
				type: notifications.type,
				title: notifications.title,
				body: notifications.body,
				url: notifications.url,
				tag: notifications.tag,
				urgency: notifications.urgency,
				metadata: notifications.metadata,
				readAt: notifications.readAt,
				createdAt: notifications.createdAt,
			})
			.from(notifications)
			.where(filter)
			.orderBy(desc(notifications.createdAt))
			.limit(limit),
		db
			.select({ count: sql<number>`count(*)` })
			.from(notifications)
			.where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
	]);

	const items: NotificationRecordDTO[] = rows.map((row) => ({
		id: row.id,
		category: row.category as NotificationCategory,
		type: row.type,
		title: row.title,
		body: row.body,
		url: row.url,
		tag: row.tag,
		urgency: (row.urgency === "low" || row.urgency === "high" ? row.urgency : "normal") as NotificationUrgency,
		metadata: parseMetadata(row.metadata),
		readAt: row.readAt ? row.readAt.toISOString() : null,
		createdAt: row.createdAt.toISOString(),
	}));

	const unreadCount = Number(countRows[0]?.count ?? 0);

	return NextResponse.json({ notifications: items, unreadCount });
}
