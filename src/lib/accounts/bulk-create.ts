import { inArray } from "drizzle-orm";
import { createAccountResponse } from "@/app/api/accounts/create";
import { getTeamDomainOwnerIdsForAdmin } from "@/app/api/accounts/utils";
import { getDb } from "@/db";
import { domains } from "@/db/schema";
import { requestPasswordReset } from "@/lib/auth/password-reset";
import type { SessionUser } from "@/lib/auth/types";
import { defaultTranslator } from "@/lib/i18n/utils";
import { createUserAccountSchema } from "@/lib/validators";

export type BulkAccountRow = {
	name: string;
	email: string;
	personalEmail?: string;
	password?: string;
	role?: "admin" | "user";
	useAllDomains?: boolean;
	sendSetupEmail?: boolean;
};

export type BulkAccountResult = {
	email: string;
	ok: boolean;
	emailed?: boolean;
	error?: string;
};

function randomPassword(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	return btoa(String.fromCharCode(...bytes)).replace(/[^a-zA-Z0-9]/g, "").padEnd(24, "x");
}

/** The domains this admin may create addresses on, by hostname. */
export async function managedDomainsByHostname(env: CloudflareEnv, actor: SessionUser) {
	const db = getDb(env);
	const ownerIds = await getTeamDomainOwnerIdsForAdmin(db, actor);
	const rows = await db.select().from(domains).where(inArray(domains.userId, ownerIds));
	return new Map(rows.map((domain) => [domain.hostname.toLowerCase(), domain]));
}

/**
 * Creates user accounts one by one and optionally mails each a password reset/setup link
 * at their recovery email address. Without a password the account starts with a random one.
 * The caller has already checked that the actor may manage users.
 */
export async function createAccountsFromRows(
	env: CloudflareEnv,
	actor: SessionUser,
	rows: BulkAccountRow[],
	requestUrl: string,
	sendSetupEmail = true,
): Promise<BulkAccountResult[]> {
	const byHostname = await managedDomainsByHostname(env, actor);
	const results: BulkAccountResult[] = [];
	const origin = new URL(requestUrl).origin;

	for (const row of rows) {
		const email = row.email.trim().toLowerCase();
		const fail = (error: string) => results.push({ email, ok: false, error });
		const at = email.lastIndexOf("@");
		const domain = at > 0 ? byHostname.get(email.slice(at + 1)) : undefined;
		if (!domain) {
			fail("The domain is not one you manage");
			continue;
		}
		const password = row.password?.trim() || undefined;
		const sendSetup = row.sendSetupEmail ?? sendSetupEmail;
		const input = createUserAccountSchema.safeParse({
			name: row.name.trim() || undefined,
			username: email.slice(0, at),
			domainId: domain.id,
			password: password ?? randomPassword(),
			resetEmail: row.personalEmail?.trim() || undefined,
			role: row.role ?? "user",
			useAllDomains: row.useAllDomains ?? false,
			sendSetupEmail: sendSetup,
		});
		if (!input.success) {
			const issue = input.error.issues[0];
			fail(`${issue?.path.join(".") || "row"}: ${issue?.message ?? "Invalid"}`);
			continue;
		}
		const response = await createAccountResponse(env, actor, input.data);
		const body = (await response.json().catch(() => ({}))) as { error?: unknown; account?: { id: string } };
		if (response.status !== 201 || !body.account) {
			fail(typeof body.error === "string" ? body.error : "Could not create the account");
			continue;
		}
		let emailed = false;
		if (sendSetup && input.data.resetEmail) {
			try {
				await requestPasswordReset(env, email, origin, defaultTranslator);
				emailed = true;
			} catch {
				emailed = false;
			}
		}
		results.push({ email, ok: true, emailed });
	}
	return results;
}
