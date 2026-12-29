import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { decodeSessionCookie } from "@/lib/auth/session-cookie-utils";
import { mailboxAccess, mailboxes } from "@/db/schema";
import { isTeamMailboxSharingEnabled } from "@/lib/mailboxes/access-utils";
import { getUserMailRevision } from "./revision";
import type { NewMessageNotification, AgentDraftNotification, RevisionNotification } from "./types";
import { buildNewMessagePushContent } from "@/lib/push/server";
import { dispatchNotification } from "@/lib/notifications/dispatch";
import { sendNativePush } from "@/lib/push/native";

export function getSessionTokenFromRequest(request: Request): string | undefined {
	const cookie = request.headers.get("Cookie");
	if (!cookie) return undefined;

	for (const part of cookie.split(";")) {
		const [name, ...valueParts] = part.trim().split("=");
		if (name === "ep_session") {
			const value = valueParts.join("=");
			return decodeSessionCookie(value);
		}
	}

	return undefined;
}

export async function getMailboxNotificationUserIds(
	env: CloudflareEnv,
	mailboxId: string,
	ownerUserId: string,
): Promise<string[]> {
	const db = getDb(env);
	const mailboxRows = await db
		.select({ type: mailboxes.type })
		.from(mailboxes)
		.where(eq(mailboxes.id, mailboxId))
		.limit(1);
	const sharedUserIds = mailboxRows[0]?.type === "shared" && await isTeamMailboxSharingEnabled(db)
		? (await db
			.select({ userId: mailboxAccess.userId })
			.from(mailboxAccess)
			.where(eq(mailboxAccess.mailboxId, mailboxId)))
			.map((access) => access.userId)
		: [];

	// Only people who can read the mailbox: owning its domain gives no access to its mail.
	return [...new Set([ownerUserId, ...sharedUserIds].filter((userId): userId is string => !!userId))];
}

export async function notifyUsersOfNewMessage(
	env: CloudflareEnv,
	userIds: string[],
	payload: NewMessageNotification | AgentDraftNotification,
	options: { silent?: boolean } = {},
): Promise<void> {
	if (options.silent) {
		// Next dev uses a bindings-only proxy; realtime delivery runs in worker.ts.
		if (!env.REALTIME) return;
		return refreshUsersSilently(env, userIds);
	}
	const tasks: Promise<unknown>[] = [];
	if (env.REALTIME) {
		for (const userId of userIds) {
			const hub = env.REALTIME.getByName(userId);
			tasks.push(
				hub.fetch("https://kailymail-realtime/notify", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(payload),
				}),
			);
		}
	}
	if (payload.type !== "agent_draft") {
		const content = buildNewMessagePushContent(payload);
		tasks.push(
			dispatchNotification(env, {
				userIds,
				category: "mail",
				type: "mail.received",
				title: content.title,
				body: content.body,
				tag: payload.messageId,
				messageId: payload.messageId,
				url: `/inbox/${payload.messageId}`,
				dedupeKey: `mail:${payload.messageId}`,
				skipRealtime: true,
			}),
			sendNativePush(env, userIds, payload),
		);
	}
	if (tasks.length === 0) return;
	const results = await Promise.allSettled(tasks);
	for (const result of results) {
		if (result.status === "rejected") console.error("New-message notification failed", result.reason);
	}
}

/** No popup and no push: tells open sessions their lists changed through the same revision message the heartbeat uses. */
async function refreshUsersSilently(env: CloudflareEnv, userIds: string[]): Promise<void> {
	if (!env.REALTIME) return;
	const results = await Promise.allSettled(userIds.map(async (userId) => {
		const notification: RevisionNotification = { type: "revision", revision: await getUserMailRevision(env, userId), changed: true };
		await env.REALTIME.getByName(userId).fetch("https://kailymail-realtime/notify", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(notification),
		});
	}));
	for (const result of results) {
		if (result.status === "rejected") console.error("Silent refresh notification failed", result.reason);
	}
}
