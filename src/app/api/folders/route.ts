import { and, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { folders, messages, routingRules } from "@/db/schema";
import { requireSessionUser } from "@/lib/api/auth";
import { requireUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { newId } from "@/lib/ids";
import { folderDeleteSchema, folderSchema, folderUpdateSchema } from "@/lib/validators";
import { getFolderForMailbox, getMailboxFolderAccess, listFoldersForMailbox } from "./utils";
import { readJsonObject } from "@/lib/http/request";

export async function GET(request: Request) {
	const env = getEnv();
	const user = await requireUser(env, request);
	const url = new URL(request.url);
	const mailboxId = url.searchParams.get("mailboxId");
	if (!mailboxId) {
		return NextResponse.json({ folders: [] });
	}

	const db = getDb(env);
	const access = await getMailboxFolderAccess(db, user, mailboxId);
	if (!access) {
		return NextResponse.json({ error: "Mailbox not found" }, { status: 404 });
	}

	const rows = await listFoldersForMailbox(db, mailboxId);
	return NextResponse.json({ folders: rows });
}

export async function POST(request: Request) {
	const env = getEnv();
	const user = await requireUser(env, request);
	const parsed = folderSchema.safeParse(await readJsonObject(request));
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const db = getDb(env);
	const access = await getMailboxFolderAccess(db, user, parsed.data.mailboxId);
	if (!access?.canManage) {
		return NextResponse.json({ error: "Mailbox not found" }, { status: 404 });
	}

	const name = parsed.data.name.trim();
	const [existing] = await db
		.select()
		.from(folders)
		.where(and(eq(folders.mailboxId, parsed.data.mailboxId), eq(folders.name, name)))
		.limit(1);
	if (existing) {
		return NextResponse.json({ error: "Folder already exists" }, { status: 409 });
	}

	const id = newId("fld");
	await db.insert(folders).values({
		id,
		userId: access.mailboxUserId,
		mailboxId: parsed.data.mailboxId,
		name,
		color: parsed.data.color,
	});

	return NextResponse.json({ id, mailboxId: parsed.data.mailboxId, name, color: parsed.data.color });
}

export async function PATCH(request: Request) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return auth.error;
	const parsed = folderUpdateSchema.safeParse(await readJsonObject(request));
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const { id, mailboxId, name, color } = parsed.data;
	const db = getDb(env);
	const access = await getMailboxFolderAccess(db, auth.user, mailboxId);
	if (!access?.canManage) {
		return NextResponse.json({ error: "Mailbox not found" }, { status: 404 });
	}
	if (!(await getFolderForMailbox(db, id, mailboxId))) {
		return NextResponse.json({ error: "Folder not found" }, { status: 404 });
	}

	const [existing] = await db
		.select({ id: folders.id })
		.from(folders)
		.where(and(eq(folders.mailboxId, mailboxId), eq(folders.name, name), ne(folders.id, id)))
		.limit(1);
	if (existing) {
		return NextResponse.json({ error: "Folder already exists" }, { status: 409 });
	}

	await db.update(folders).set({ name, color }).where(and(eq(folders.id, id), eq(folders.mailboxId, mailboxId)));

	return NextResponse.json({ id, mailboxId, name, color });
}

export async function DELETE(request: Request) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return auth.error;
	const parsed = folderDeleteSchema.safeParse(await readJsonObject(request));
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const { id, mailboxId } = parsed.data;
	const db = getDb(env);
	const access = await getMailboxFolderAccess(db, auth.user, mailboxId);
	if (!access?.canManage) {
		return NextResponse.json({ error: "Mailbox not found" }, { status: 404 });
	}
	if (!(await getFolderForMailbox(db, id, mailboxId))) {
		return NextResponse.json({ error: "Folder not found" }, { status: 404 });
	}

	// Move inbound messages back to Inbox without touching `createdAt`, so older
	// emails blend into Inbox in their original chronological order instead of bubbling up.
	await db
		.update(messages)
		.set({ folderId: null, status: "received", snoozedUntil: null })
		.where(and(eq(messages.mailboxId, mailboxId), eq(messages.folderId, id), eq(messages.direction, "inbound")));

	// Unlink any remaining messages in this folder (e.g. outbound/sent/draft rows)
	// before deleting the folder row so update triggers run and their status is preserved.
	await db
		.update(messages)
		.set({ folderId: null })
		.where(and(eq(messages.mailboxId, mailboxId), eq(messages.folderId, id)));

	// Clear folder references on routing rules targeting this folder.
	await db
		.update(routingRules)
		.set({ folderId: null })
		.where(and(eq(routingRules.mailboxId, mailboxId), eq(routingRules.folderId, id)));

	await db.delete(folders).where(and(eq(folders.id, id), eq(folders.mailboxId, mailboxId)));

	return NextResponse.json({ id, mailboxId, deleted: true });
}
