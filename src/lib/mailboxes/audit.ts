import { aliasedTable, and, desc, eq, gte, isNotNull, isNull, lt, lte, notLike, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLogs, domains, mailboxes, users } from "@/db/schema";
import { containsLike, escapeLike, insensitiveLike } from "@/db/sql";
import { parseLimit, parseOffset } from "@/lib/api/query-params";
import { canManageUsers, isPrimaryAdmin } from "@/lib/auth/admin";
import type { SessionUser } from "@/lib/auth/types";
import { newId } from "@/lib/ids";
import type { AuditLogInput } from "./types";

export async function createAuditLog(env: CloudflareEnv, input: AuditLogInput): Promise<void> {
	await createAuditLogs(env, [input]);
}

export async function createAuditLogs(env: CloudflareEnv, inputs: AuditLogInput[]): Promise<void> {
	if (inputs.length === 0) return;
	const db = getDb(env);
	// Keep each insert well under the dialects' bound-parameter limits.
	for (let index = 0; index < inputs.length; index += 10) {
		await db.insert(auditLogs).values(inputs.slice(index, index + 10).map((input) => ({
			id: newId("aud"),
			actorUserId: input.actorUserId ?? null,
			targetUserId: input.targetUserId ?? null,
			mailboxId: input.mailboxId ?? null,
			messageId: input.messageId ?? null,
			action: input.action,
			metadata: input.metadata ? JSON.stringify(input.metadata) : null,
		})));
	}
}

export type AuditLogQueryRow = {
	id: string;
	action: string;
	metadata: string | null;
	createdAt: Date;
	actorUserId: string | null;
	targetUserId: string | null;
	mailboxId: string | null;
	messageId: string | null;
	actorEmail: string | null;
	targetEmail: string | null;
	mailboxLocalPart: string | null;
	mailboxHostname: string | null;
};

export type AuditLogQueryResult = {
	items: AuditLogQueryRow[];
	nextCursor: string | null;
	hasMore: boolean;
	limit: number;
	offset: number;
};

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseDateBound(value: string | null, bound: "start" | "end"): Date | null {
	const trimmed = value?.trim();
	if (!trimmed) return null;
	if (DATE_ONLY_PATTERN.test(trimmed)) {
		const iso = bound === "start" ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999Z`;
		const parsed = new Date(iso);
		return Number.isNaN(parsed.getTime()) ? null : parsed;
	}
	const parsed = new Date(trimmed);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseCursor(value: string | null): { createdAt: Date; id: string } | null {
	const trimmed = value?.trim();
	if (!trimmed) return null;
	const separator = trimmed.indexOf(":");
	if (separator <= 0 || separator === trimmed.length - 1) return null;
	const ms = Number(trimmed.slice(0, separator));
	const id = trimmed.slice(separator + 1);
	if (!Number.isFinite(ms) || !id) return null;
	const createdAt = new Date(ms);
	return Number.isNaN(createdAt.getTime()) ? null : { createdAt, id };
}

function buildActionFilter(raw: string | null): SQL | undefined {
	const value = raw?.trim();
	if (!value || value === "all") return undefined;
	if (value.endsWith(".*")) {
		const prefix = value.slice(0, -1);
		if (!prefix) return undefined;
		return insensitiveLike(auditLogs.action, `${escapeLike(prefix)}%`);
	}
	if (!value.includes(".")) {
		return or(
			eq(auditLogs.action, value),
			insensitiveLike(auditLogs.action, `${escapeLike(value)}.%`),
		);
	}
	return eq(auditLogs.action, value);
}

export function canReadAuditLogs(user: Pick<SessionUser, "role" | "isPrimaryAdmin" | "canManageUsers">): boolean {
	return isPrimaryAdmin(user) || canManageUsers(user);
}

export async function queryAuditLogs(
	env: CloudflareEnv,
	actor: Pick<SessionUser, "id" | "role" | "isPrimaryAdmin" | "canManageUsers">,
	url: URL,
): Promise<AuditLogQueryResult> {
	const db = getDb(env);
	const targetUsers = aliasedTable(users, "target_users");

	const limit = parseLimit(url.searchParams.get("limit"), 100, 200);
	const offset = parseOffset(url.searchParams.get("offset"));
	const cursor = parseCursor(url.searchParams.get("cursor"));

	const conditions: SQL[] = [];

	// Primary admin has full installation visibility; delegated user admins see
	// only non-admin user activity and their own user-scoped events.
	if (!isPrimaryAdmin(actor)) {
		conditions.push(
			or(isNotNull(auditLogs.actorUserId), isNotNull(auditLogs.targetUserId))!,
			or(
				isNull(auditLogs.actorUserId),
				eq(auditLogs.actorUserId, actor.id),
				and(eq(users.role, "user"), eq(users.isPrimaryAdmin, false)),
			)!,
			or(
				isNull(auditLogs.targetUserId),
				eq(auditLogs.targetUserId, actor.id),
				and(eq(targetUsers.role, "user"), eq(targetUsers.isPrimaryAdmin, false)),
			)!,
			notLike(auditLogs.action, "domain.%"),
			notLike(auditLogs.action, "backup.%"),
			notLike(auditLogs.action, "account.primary_transferred"),
		);
	}

	const actionFilter = buildActionFilter(url.searchParams.get("action"));
	if (actionFilter) conditions.push(actionFilter);

	const categoryFilter = buildActionFilter(url.searchParams.get("category"));
	if (categoryFilter) conditions.push(categoryFilter);

	const userId = url.searchParams.get("userId")?.trim();
	if (userId) {
		conditions.push(or(eq(auditLogs.actorUserId, userId), eq(auditLogs.targetUserId, userId))!);
	}

	const email = url.searchParams.get("email")?.trim();
	if (email) {
		conditions.push(or(containsLike(users.email, email), containsLike(targetUsers.email, email))!);
	}

	const search = url.searchParams.get("q")?.trim();
	if (search) {
		conditions.push(
			or(
				containsLike(users.email, search),
				containsLike(targetUsers.email, search),
				containsLike(auditLogs.action, search),
				containsLike(domains.hostname, search),
				containsLike(mailboxes.localPart, search),
				containsLike(auditLogs.metadata, search),
			)!,
		);
	}

	const fromDate = parseDateBound(url.searchParams.get("from"), "start");
	if (fromDate) conditions.push(gte(auditLogs.createdAt, fromDate));

	const toDate = parseDateBound(url.searchParams.get("to"), "end");
	if (toDate) conditions.push(lte(auditLogs.createdAt, toDate));

	const mailboxId = url.searchParams.get("mailboxId")?.trim();
	if (mailboxId) conditions.push(eq(auditLogs.mailboxId, mailboxId));

	const resource = url.searchParams.get("resource")?.trim();
	if (resource) {
		conditions.push(
			or(
				eq(auditLogs.mailboxId, resource),
				eq(auditLogs.messageId, resource),
				containsLike(domains.hostname, resource),
				containsLike(mailboxes.localPart, resource),
				containsLike(auditLogs.metadata, resource),
			)!,
		);
	}

	if (cursor) {
		conditions.push(
			or(
				lt(auditLogs.createdAt, cursor.createdAt),
				and(eq(auditLogs.createdAt, cursor.createdAt), lt(auditLogs.id, cursor.id)),
			)!,
		);
	}

	const baseQuery = db
		.select({
			id: auditLogs.id,
			action: auditLogs.action,
			metadata: auditLogs.metadata,
			createdAt: auditLogs.createdAt,
			actorUserId: auditLogs.actorUserId,
			targetUserId: auditLogs.targetUserId,
			mailboxId: auditLogs.mailboxId,
			messageId: auditLogs.messageId,
			actorEmail: users.email,
			targetEmail: targetUsers.email,
			mailboxLocalPart: mailboxes.localPart,
			mailboxHostname: domains.hostname,
		})
		.from(auditLogs)
		.leftJoin(users, eq(users.id, auditLogs.actorUserId))
		.leftJoin(targetUsers, eq(targetUsers.id, auditLogs.targetUserId))
		.leftJoin(mailboxes, eq(mailboxes.id, auditLogs.mailboxId))
		.leftJoin(domains, eq(domains.id, mailboxes.domainId));

	const filtered = conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery;
	const rows = await filtered
		.orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
		.limit(limit + 1)
		.offset(cursor ? 0 : offset);

	const hasMore = rows.length > limit;
	const items = hasMore ? rows.slice(0, limit) : rows;
	const last = items.at(-1);
	const nextCursor = hasMore && last ? `${last.createdAt.getTime()}:${last.id}` : null;

	return { items, nextCursor, hasMore, limit, offset: cursor ? 0 : offset };
}
