import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { driveShares, users } from "@/db/schema";
import { newId } from "@/lib/ids";
import { authorizeDrive } from "@/lib/drive/auth";
import { getDriveItem } from "@/lib/drive/access";
import { dispatchNotification } from "@/lib/notifications/dispatch";
import type { DriveItemParams } from "../types";

async function loadOwnedItem(request: Request, params: DriveItemParams["params"], mutation: boolean) {
	const { id } = await params;
	const auth = await authorizeDrive(request, mutation);
	if (auth.error) return { error: auth.error } as const;
	const item = await getDriveItem(auth.db, id);
	if (!item || item.ownerId !== auth.user.id || item.trashedAt) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
	return { ...auth, item } as const;
}

async function listShares(db: Parameters<typeof getDriveItem>[0], itemId: string) {
	return db
		.select({ id: driveShares.id, userId: driveShares.userId, name: users.name, email: users.email, role: driveShares.role })
		.from(driveShares)
		.innerJoin(users, eq(driveShares.userId, users.id))
		.where(eq(driveShares.itemId, itemId))
		.orderBy(driveShares.createdAt);
}

export async function GET(request: Request, { params }: DriveItemParams) {
	const ctx = await loadOwnedItem(request, params, false);
	if (ctx.error) return ctx.error;
	return NextResponse.json({ shares: await listShares(ctx.db, ctx.item.id), linkToken: ctx.item.linkToken });
}

export async function POST(request: Request, { params }: DriveItemParams) {
	const ctx = await loadOwnedItem(request, params, true);
	if (ctx.error) return ctx.error;
	const { env, db, user, item } = ctx;
	const body = await request.json().catch(() => ({})) as { email?: unknown; role?: unknown };
	const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
	const role = body.role === "edit" ? "edit" : "view";
	if (!email) return NextResponse.json({ error: "Enter an email address" }, { status: 400 });
	const [target] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
	if (!target) return NextResponse.json({ error: "No account uses that email address" }, { status: 404 });
	if (target.id === user.id) return NextResponse.json({ error: "You already own this item" }, { status: 400 });
	const [existingShare] = await db.select({ id: driveShares.id }).from(driveShares).where(and(eq(driveShares.itemId, item.id), eq(driveShares.userId, target.id))).limit(1);
	const isNew = !existingShare;
	await db.insert(driveShares).values({ id: newId("dshr"), itemId: item.id, userId: target.id, role }).onConflictDoUpdate({ target: [driveShares.itemId, driveShares.userId], set: { role } });
	try {
		await dispatchNotification(env, {
			userIds: [target.id],
			category: "drive",
			type: isNew ? "drive.shared" : "drive.role_updated",
			title: isNew ? "Item shared with you" : "Share permissions updated",
			body: `${item.name} (${role})`,
			url: "/drive",
			tag: `drive-share:${item.id}:${role}`,
		});
	} catch (error) {
		console.error("Drive share notification failed", error);
	}
	return NextResponse.json({ shares: await listShares(db, item.id) });
}

export async function DELETE(request: Request, { params }: DriveItemParams) {
	const ctx = await loadOwnedItem(request, params, true);
	if (ctx.error) return ctx.error;
	const shareId = new URL(request.url).searchParams.get("shareId");
	if (!shareId) return NextResponse.json({ error: "Missing share" }, { status: 400 });
	await ctx.db.delete(driveShares).where(and(eq(driveShares.id, shareId), eq(driveShares.itemId, ctx.item.id)));
	return NextResponse.json({ shares: await listShares(ctx.db, ctx.item.id) });
}
