import { and, eq, isNull } from "drizzle-orm";
import type { getDb } from "@/db";
import { mailboxes, users } from "@/db/schema";
import { canManageUserAccount, isPrimaryAdmin } from "@/lib/auth/admin";
import type { SessionUser } from "@/lib/auth/types";
import { getFeatureConfig } from "@/lib/features/config";

type Db = ReturnType<typeof getDb>;

export type SharedMailboxAdminActor = Pick<
	SessionUser,
	"id" | "role" | "isPrimaryAdmin" | "canManageUsers" | "canManageMailboxes"
>;

/**
 * Only administrators who own the shared mailbox, the primary admin, or an authorized
 * team admin who passes account-hierarchy checks can manage shared mailbox membership.
 */
export function canManageSharedMailbox(
	actor: SharedMailboxAdminActor,
	mailbox: { type: "personal" | "shared"; userId: string },
	owner: { role: "admin" | "user"; isPrimaryAdmin: boolean },
): boolean {
	if (actor.role !== "admin" || mailbox.type !== "shared" || !getFeatureConfig().sharedMailboxes) {
		return false;
	}
	if (mailbox.userId === actor.id || isPrimaryAdmin(actor)) {
		return true;
	}
	return (actor.canManageUsers || actor.canManageMailboxes) && canManageUserAccount(actor, owner);
}

export async function getSharedMailboxForAdmin(
	db: Db,
	mailboxId: string,
	actor: SharedMailboxAdminActor,
) {
	if (actor.role !== "admin") return null;
	const [row] = await db
		.select({
			id: mailboxes.id,
			userId: mailboxes.userId,
			type: mailboxes.type,
			ownerRole: users.role,
			ownerIsPrimaryAdmin: users.isPrimaryAdmin,
		})
		.from(mailboxes)
		.innerJoin(users, eq(mailboxes.userId, users.id))
		.where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.type, "shared"), eq(mailboxes.disabled, false), isNull(users.deletedAt)))
		.limit(1);
	if (!row) return null;
	if (!canManageSharedMailbox(actor, row, { role: row.ownerRole, isPrimaryAdmin: row.ownerIsPrimaryAdmin })) {
		return null;
	}
	return { id: row.id, userId: row.userId };
}
