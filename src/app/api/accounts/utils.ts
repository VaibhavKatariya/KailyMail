import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import type { getDb } from "@/db";
import { domains, mailboxes, users } from "@/db/schema";
import { assertAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/cookies";
import { getFeatureConfig } from "@/lib/features/config";
import { getEnv } from "@/lib/cloudflare";

type Db = ReturnType<typeof getDb>;

export function listAccountsForAdmin(db: Db) {
	return db
		.select({
			id: users.id,
			email: users.email,
			name: users.name,
			resetEmail: users.resetEmail,
			role: users.role,
			isPrimaryAdmin: users.isPrimaryAdmin,
			disabled: users.disabled,
			avatarKey: users.avatarKey,
			canManageMailboxes: users.canManageMailboxes,
			canManageDomains: users.canManageDomains,
			canManageUsers: users.canManageUsers,
			calendarEnabled: users.calendarEnabled,
			driveEnabled: users.driveEnabled,
			createdAt: users.createdAt,
			lastSignInAt: users.lastSignInAt,
			deletedAt: users.deletedAt,
		})
		.from(users)
		.orderBy(desc(users.createdAt));
}

type DomainAdminActor = {
	id: string;
	role?: "admin" | "user";
	isPrimaryAdmin?: boolean;
	canManageMailboxes: boolean;
	canManageDomains?: boolean;
	canManageUsers?: boolean;
	createdByUserId: string | null;
};

/**
 * Domains an admin may use for mailboxes and account addresses.
 * Matches mailbox creation and the domains API: a delegated admin created by
 * another admin may use that creator's domains as well as their own.
 */
export function domainOwnerIdsForAdmin(actor: DomainAdminActor): string[] {
	if ((actor.canManageMailboxes || actor.canManageDomains || actor.canManageUsers) && actor.createdByUserId) {
		return [actor.id, actor.createdByUserId];
	}
	return [actor.id];
}

export async function getTeamDomainOwnerIdsForAdmin(db: Db, actor: DomainAdminActor): Promise<string[]> {
	const ids = new Set(domainOwnerIdsForAdmin(actor));
	if (actor.role === "admin" && actor.isPrimaryAdmin) {
		const teamAdmins = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.createdByUserId, actor.id));
		for (const member of teamAdmins) ids.add(member.id);
	}
	return [...ids];
}

export async function getDomainForAdmin(db: Db, actor: DomainAdminActor, domainId: string) {
	const ownerIds = await getTeamDomainOwnerIdsForAdmin(db, actor);
	const [domain] = await db
		.select()
		.from(domains)
		.where(and(eq(domains.id, domainId), inArray(domains.userId, ownerIds)))
		.limit(1);
	return domain ?? null;
}

export async function getExistingMailbox(db: Db, domainId: string, localPart: string) {
	const [mailbox] = await db
		.select()
		.from(mailboxes)
		.where(and(eq(mailboxes.domainId, domainId), eq(mailboxes.localPart, localPart)))
		.limit(1);
	return mailbox ?? null;
}

export function accountListItemFromUser(user: {
	id: string;
	email: string;
	name: string;
	resetEmail: string | null;
	role: "admin" | "user";
	isPrimaryAdmin?: boolean;
	disabled: boolean;
	avatarKey?: string | null;
	canManageMailboxes?: boolean;
	canManageDomains?: boolean;
	canManageUsers?: boolean;
	calendarEnabled?: boolean;
	driveEnabled?: boolean;
	createdAt: Date;
	lastSignInAt?: Date | null;
	deletedAt?: Date | null;
}) {
	return {
		id: user.id,
		email: user.email,
		name: user.name,
		resetEmail: user.resetEmail,
		role: user.role,
		isPrimaryAdmin: !!user.isPrimaryAdmin,
		disabled: user.disabled,
		hasAvatar: !!user.avatarKey,
		canManageMailboxes: !!user.canManageMailboxes,
		canManageDomains: !!user.canManageDomains,
		canManageUsers: !!user.canManageUsers,
		calendarEnabled: user.calendarEnabled !== false,
		driveEnabled: user.driveEnabled !== false,
		createdAt: user.createdAt,
		lastSignInAt: user.lastSignInAt ?? null,
		deletedAt: user.deletedAt ?? null,
	};
}

/** Recovery addresses are personal; the list shows them only to an admin who manages users. */
export function withoutAccountContacts<T extends { resetEmail?: string | null }>(item: T): Omit<T, "resetEmail"> {
	const rest = { ...item };
	delete rest.resetEmail;
	return rest;
}

/** Admin session with shared mailbox management enabled. */
export async function requireTeamSharingAdmin(request: Request) {
	const access = await requireTeamAdmin(request);
	if (access.error) return access;
	if (!getFeatureConfig().sharedMailboxes) {
		return { ...access, error: NextResponse.json({ error: "Shared mailboxes are disabled" }, { status: 403 }) };
	}
	return access;
}

export async function requireTeamAdmin(request: Request) {
	const env = getEnv();
	try {
		const user = await requireUser(env, request);
		assertAdmin(user);
		if (!getFeatureConfig().accountManagement) {
			return {
				env,
				user,
				error: NextResponse.json({ error: "Account management is disabled" }, { status: 403 }),
			};
		}
		return { env, user, error: null };
	} catch {
		return { env, user: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
	}
}
