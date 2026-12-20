import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";

export async function POST(
	request: Request,
	context: { params: Promise<{ id: string }> },
) {
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const { id } = await context.params;
	if (!id) return NextResponse.json({ error: "Notification not found" }, { status: 404 });

	const db = getDb(env);
	const rows = await db
		.select({ id: notifications.id, readAt: notifications.readAt })
		.from(notifications)
		.where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
		.limit(1);

	const existing = rows[0];
	if (!existing) return NextResponse.json({ error: "Notification not found" }, { status: 404 });

	if (existing.readAt) {
		return NextResponse.json({
			ok: true,
			id: existing.id,
			readAt: existing.readAt.toISOString(),
		});
	}

	const readAt = new Date();
	await db
		.update(notifications)
		.set({ readAt })
		.where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));

	return NextResponse.json({
		ok: true,
		id: existing.id,
		readAt: readAt.toISOString(),
	});
}
