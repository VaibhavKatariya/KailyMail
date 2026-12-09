import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { getEnv } from "@/lib/cloudflare";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { authenticateAdminApiKey, canManageAdminAccounts } from "@/lib/api/admin-auth";
import { canManageUsers, isPrimaryAdmin } from "@/lib/auth/admin";
import { createUserAccountSchema } from "@/lib/validators";
import { accountListItemFromUser, listAccountsForAdmin, withoutAccountContacts } from "@/app/api/accounts/utils";
import { createAccountResponse } from "@/app/api/accounts/create";

export async function GET(request: Request) {
	const env = getEnv();
	const auth = await authenticateAdminApiKey(env, request, "accounts");
	if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	if (!(await canManageAdminAccounts(env))) return NextResponse.json({ error: "Account management is disabled" }, { status: 403 });
	const db = getDb(env);
	const includeContacts = canManageUsers(auth.user);
	const rows = includeContacts
		? await listAccountsForAdmin(db)
		: await db.select().from(users).where(or(eq(users.id, auth.userId), eq(users.createdByUserId, auth.userId)));
	return NextResponse.json({
		accounts: rows.map((row) => (includeContacts ? accountListItemFromUser(row) : withoutAccountContacts(accountListItemFromUser(row)))),
	});
}

export async function POST(request: Request) {
	const env = getEnv();
	const auth = await authenticateAdminApiKey(env, request, "accounts");
	if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	if (!(await canManageAdminAccounts(env))) return NextResponse.json({ error: "Account management is disabled" }, { status: 403 });
	if (!canManageUsers(auth.user)) return NextResponse.json({ error: "You do not have permission to manage users" }, { status: 403 });
	const parsed = createUserAccountSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	if (parsed.data.role === "admin" && !isPrimaryAdmin(auth.user)) {
		return NextResponse.json({ error: "Only the primary admin can create admin accounts" }, { status: 403 });
	}
	return createAccountResponse(env, auth.user, parsed.data);
}
