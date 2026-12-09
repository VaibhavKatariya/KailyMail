import { and, eq, gte, inArray } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/db";
import { auditLogs } from "@/db/schema";
import { newId } from "@/lib/ids";
import { getAuthActivityMetadata } from "./activity";

/**
 * Wrong second-factor codes are limited per account, across every IP and login
 * challenge, so a known password does not leave the six-digit code to the
 * per-IP login limiter alone. audit_logs is strictly append-only: each check
 * appends an attempt reservation before verifying, failed checks append
 * `auth.second_factor_failed`, and successful checks append
 * `auth.second_factor_verified`, which starts a fresh window for future checks.
 */
const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;
const ATTEMPT_ACTION = "auth.second_factor_attempt";
const FAILED_ACTION = "auth.second_factor_failed";
const VERIFIED_ACTION = "auth.second_factor_verified";

type AttemptRow = {
	id: string;
	action: string;
	createdAt: Date;
	metadata: string | null;
};

type ParsedMeta = {
	ts?: number;
	attemptId?: string;
};

function parseMeta(metadata: string | null): ParsedMeta {
	if (!metadata) return {};
	try {
		const parsed = JSON.parse(metadata) as Record<string, unknown>;
		return {
			ts: typeof parsed.ts === "number" ? parsed.ts : undefined,
			attemptId: typeof parsed.attemptId === "string" ? parsed.attemptId : undefined,
		};
	} catch {
		return {};
	}
}

function rowTs(row: AttemptRow, meta: ParsedMeta): number {
	return meta.ts ?? row.createdAt.getTime();
}

function compareRows(a: { ts: number; id: string }, b: { ts: number; id: string }): number {
	return a.ts !== b.ts ? a.ts - b.ts : a.id.localeCompare(b.id);
}

async function listRelevantRows(db: AppDatabase, userId: string, windowStart: Date): Promise<AttemptRow[]> {
	return db
		.select({
			id: auditLogs.id,
			action: auditLogs.action,
			createdAt: auditLogs.createdAt,
			metadata: auditLogs.metadata,
		})
		.from(auditLogs)
		.where(
			and(
				eq(auditLogs.targetUserId, userId),
				inArray(auditLogs.action, [ATTEMPT_ACTION, FAILED_ACTION, VERIFIED_ACTION]),
				gte(auditLogs.createdAt, windowStart),
			),
		);
}

function getActiveAttempts(rows: AttemptRow[]) {
	const enriched = rows.map((row) => {
		const meta = parseMeta(row.metadata);
		return { row, meta, ts: rowTs(row, meta) };
	});

	const verifiedRows = enriched.filter((entry) => entry.row.action === VERIFIED_ACTION).sort(
		(a, b) => compareRows({ ts: a.ts, id: a.row.id }, { ts: b.ts, id: b.row.id }),
	);
	const lastVerified = verifiedRows.at(-1);

	const active = enriched.filter((entry) => {
		if (!lastVerified) return true;
		if (entry.row.id === lastVerified.row.id) return false;
		if (lastVerified.meta.attemptId && (entry.row.id === lastVerified.meta.attemptId || entry.meta.attemptId === lastVerified.meta.attemptId)) {
			return false;
		}
		if (entry.meta.ts !== undefined && lastVerified.meta.ts !== undefined) {
			return compareRows({ ts: entry.ts, id: entry.row.id }, { ts: lastVerified.ts, id: lastVerified.row.id }) > 0;
		}
		return entry.row.createdAt.getTime() > lastVerified.row.createdAt.getTime();
	});

	const attempts = active
		.filter((entry) => entry.row.action === ATTEMPT_ACTION)
		.sort((a, b) => compareRows({ ts: a.ts, id: a.row.id }, { ts: b.ts, id: b.row.id }));
	const attemptIds = new Set(attempts.map((entry) => entry.row.id));

	// Count standalone `auth.second_factor_failed` rows (not already paired with an attempt reservation).
	const standaloneFailures = active
		.filter(
			(entry) =>
				entry.row.action === FAILED_ACTION &&
				(!entry.meta.attemptId || !attemptIds.has(entry.meta.attemptId)),
		)
		.sort((a, b) => compareRows({ ts: a.ts, id: a.row.id }, { ts: b.ts, id: b.row.id }));

	const combined = [...attempts, ...standaloneFailures].sort((a, b) =>
		compareRows({ ts: a.ts, id: a.row.id }, { ts: b.ts, id: b.row.id }),
	);

	return {
		attempts: combined,
		lastVerifiedTs: lastVerified?.ts ?? 0,
	};
}

/**
 * Reserves one second-factor check in the append-only audit log and returns its
 * attempt id, or null when the account has already reached the 5-attempt cap.
 */
export async function reserveSecondFactorAttempt(
	env: CloudflareEnv,
	userId: string,
	request: Request,
): Promise<string | null> {
	const db = getDb(env);
	const windowStart = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);
	const initial = getActiveAttempts(await listRelevantRows(db, userId, windowStart));
	if (initial.attempts.length >= MAX_FAILED_ATTEMPTS) {
		return null;
	}

	const id = newId("aud");
	const ts = Math.max(Date.now(), initial.lastVerifiedTs + 1);
	await db.insert(auditLogs).values({
		id,
		targetUserId: userId,
		action: ATTEMPT_ACTION,
		metadata: JSON.stringify({ ...getAuthActivityMetadata(request), ts }),
	});

	// Re-read and rank deterministically so concurrent parallel requests cannot exceed MAX_FAILED_ATTEMPTS.
	const current = getActiveAttempts(await listRelevantRows(db, userId, windowStart));
	const rank = current.attempts.findIndex((entry) => entry.row.id === id);
	return rank >= 0 && rank < MAX_FAILED_ATTEMPTS ? id : null;
}

/** Appends a failed second-factor verification event without modifying prior audit rows. */
export async function recordSecondFactorFailed(
	env: CloudflareEnv,
	userId: string,
	request: Request,
	attemptId?: string,
): Promise<void> {
	await getDb(env).insert(auditLogs).values({
		id: newId("aud"),
		actorUserId: userId,
		targetUserId: userId,
		action: FAILED_ACTION,
		metadata: JSON.stringify({
			...getAuthActivityMetadata(request),
			...(attemptId ? { attemptId } : {}),
			ts: Date.now(),
		}),
	});
}

/** Appends a successful second-factor verification event, starting a fresh attempt window. */
export async function recordSecondFactorVerified(
	env: CloudflareEnv,
	userId: string,
	request: Request,
	attemptId?: string,
): Promise<void> {
	await getDb(env).insert(auditLogs).values({
		id: newId("aud"),
		actorUserId: userId,
		targetUserId: userId,
		action: VERIFIED_ACTION,
		metadata: JSON.stringify({
			...getAuthActivityMetadata(request),
			...(attemptId ? { attemptId } : {}),
			ts: Date.now(),
		}),
	});
}
