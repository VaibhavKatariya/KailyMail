import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/api/auth";
import { getEnv } from "@/lib/cloudflare";
import { canReadAuditLogs, queryAuditLogs } from "@/lib/mailboxes/audit";

export async function GET(request: Request) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return auth.error;
	if (!canReadAuditLogs(auth.user)) {
		return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	}

	const result = await queryAuditLogs(env, auth.user, new URL(request.url));
	return NextResponse.json({
		activities: result.items,
		nextCursor: result.nextCursor,
		hasMore: result.hasMore,
		limit: result.limit,
		offset: result.offset,
	});
}
