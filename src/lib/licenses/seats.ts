import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getLicenseEntitlements } from "./service";

/** Enabled accounts occupy a seat; the primary admin is one of them. */
export async function countUsedAccountSeats(env: CloudflareEnv): Promise<number> {
	const [row] = await getDb(env).select({ total: count() }).from(users).where(eq(users.disabled, false));
	return row?.total ?? 0;
}

/** Returns an error message when a configured seat limit is reached, otherwise null (unlimited in KailyMail). */
export async function getAccountSeatError(env: CloudflareEnv): Promise<string | null> {
	const { accountSeatLimit } = await getLicenseEntitlements(env);
	if (accountSeatLimit === null) return null;
	const used = await countUsedAccountSeats(env);
	return used >= accountSeatLimit
		? `All ${accountSeatLimit} account seats are in use. Disable an account to free a seat.`
		: null;
}
