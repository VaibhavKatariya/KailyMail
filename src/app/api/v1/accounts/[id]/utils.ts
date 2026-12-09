import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getEnv } from "@/lib/cloudflare";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { authenticateAdminApiKey, canManageAdminAccounts } from "@/lib/api/admin-auth";
import { canManageUserAccount, canManageUsers, isPrimaryAdmin } from "@/lib/auth/admin";
import { updateManagedAccountSchema } from "@/lib/validators";
import { getFeatureEntitlements } from "@/lib/features/config";
import { AccountSecurityChangedError, PasskeyOnlyPasswordError, selectAccountById, updateAccountCredentials } from "@/app/api/accounts/[id]/utils";
import { deleteUserSessions } from "@/lib/auth/session";
import { createAuditLog } from "@/lib/mailboxes/audit";
import type { AdminAccountRouteParams } from "./types";

export async function GET(request: Request, { params }: AdminAccountRouteParams) {
	const env = getEnv();
	const auth = await authenticateAdminApiKey(env, request, "accounts");
	if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	if (!(await canManageAdminAccounts(env))) return NextResponse.json({ error: "Account management is disabled" }, { status: 403 });
	const { id } = await params;
	const account = await selectAccountById(getDb(env), id);
	if (!account || (account.id !== auth.userId && !canManageUserAccount(auth.user, account))) {
		return NextResponse.json({ error: "Account not found" }, { status: 404 });
	}
	return NextResponse.json({ account: {
		id: account.id, email: account.email, name: account.name, role: account.role,
		disabled: account.disabled, canManageMailboxes: account.canManageMailboxes,
		calendarEnabled: account.calendarEnabled, driveEnabled: account.driveEnabled,
		...(account.id === auth.userId || canManageUsers(auth.user) ? { forwardingEmail: account.forwardingEmail } : {}),
		hasAvatar: !!account.avatarKey,
	} });
}

export async function PATCH(request: Request, { params }: AdminAccountRouteParams) {
	const env = getEnv();
	const auth = await authenticateAdminApiKey(env, request, "accounts");
	if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	if (!(await canManageAdminAccounts(env))) return NextResponse.json({ error: "Account management is disabled" }, { status: 403 });
	const { id } = await params;
	const db = getDb(env);
	const account = await selectAccountById(db, id);
	if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });
	const actorIsPrimary = isPrimaryAdmin(auth.user);
	if (account.id !== auth.userId && !canManageUsers(auth.user)) {
		return NextResponse.json({ error: "You do not have permission to manage users" }, { status: 403 });
	}
	if (!canManageUserAccount(auth.user, account)) {
		return NextResponse.json({ error: "Only the primary admin can manage admin accounts" }, { status: 403 });
	}
	const parsed = updateManagedAccountSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	if (!actorIsPrimary && parsed.data.role !== account.role) {
		return NextResponse.json({ error: "Only the primary admin can manage admin accounts" }, { status: 403 });
	}
	if (account.deletedAt) return NextResponse.json({ error: "This account has been deleted" }, { status: 409 });
	// A key cannot prove who is holding it, so it never sets its owner's own password.
	if (account.id === auth.userId && parsed.data.password) {
		return NextResponse.json({ error: "Change your own password from the web app, where it asks you to confirm it is you", code: "verification_required" }, { status: 403 });
	}
	const canForwardEmail = getFeatureEntitlements().canForwardEmail;
	if (!canForwardEmail && parsed.data.forwardingEmail && parsed.data.forwardingEmail !== account.forwardingEmail) return NextResponse.json({ error: "Email forwarding is disabled" }, { status: 403 });
	// A forwarding address receives a copy of the account's mail. An API key cannot present the
	// step-up proof the web UI asks for, so a key may only set it on accounts it manages (the same
	// authority it already has to reset their password), never on its owner's own account.
	if (account.id === auth.userId && parsed.data.forwardingEmail !== undefined && parsed.data.forwardingEmail !== account.forwardingEmail) {
		return NextResponse.json({ error: "Change your own forwarding address from the web app, where it asks you to confirm it is you", code: "verification_required" }, { status: 403 });
	}
	try {
		await updateAccountCredentials(db, id, { name: parsed.data.name, password: parsed.data.password ?? null });
	} catch (error) {
		if (error instanceof PasskeyOnlyPasswordError) {
			return NextResponse.json({ error: "This account uses passkeys only. Send it a recovery link instead.", code: "passkey_only_password" }, { status: 409 });
		}
		if (error instanceof AccountSecurityChangedError) {
			return NextResponse.json({ error: "Another security change is in progress. Refresh and try again.", code: "action_conflict" }, { status: 409 });
		}
		throw error;
	}
	if (parsed.data.password) {
		await deleteUserSessions(env, id);
		await createAuditLog(env, {
			actorUserId: auth.userId,
			targetUserId: id,
			action: "auth.admin_password_reset",
			metadata: { ipAddress: request.headers.get("cf-connecting-ip") ?? "unknown" },
		});
	}
	const role = account.isPrimaryAdmin ? "admin" : actorIsPrimary ? parsed.data.role : account.role;
	const disabled = account.isPrimaryAdmin ? false : parsed.data.disabled;
	const nextCanManageDomains = actorIsPrimary && parsed.data.canManageDomains !== undefined
		? parsed.data.canManageDomains
		: account.canManageDomains;
	const nextCanManageUsers = actorIsPrimary && parsed.data.canManageUsers !== undefined
		? parsed.data.canManageUsers
		: account.canManageUsers;
	const permissionsChanged =
		role !== account.role ||
		parsed.data.canManageMailboxes !== account.canManageMailboxes ||
		nextCanManageDomains !== account.canManageDomains ||
		nextCanManageUsers !== account.canManageUsers;
	const disabledChanged = disabled !== account.disabled;
	const forwardingChanged = parsed.data.forwardingEmail !== undefined && parsed.data.forwardingEmail !== account.forwardingEmail;
	const detailsChanged =
		parsed.data.name !== account.name ||
		(parsed.data.calendarEnabled !== undefined && parsed.data.calendarEnabled !== account.calendarEnabled) ||
		(parsed.data.driveEnabled !== undefined && parsed.data.driveEnabled !== account.driveEnabled) ||
		forwardingChanged;
	await db.update(users).set({
		role,
		disabled,
		canManageMailboxes: parsed.data.canManageMailboxes,
		...(actorIsPrimary && parsed.data.canManageDomains !== undefined ? { canManageDomains: parsed.data.canManageDomains } : {}),
		...(actorIsPrimary && parsed.data.canManageUsers !== undefined ? { canManageUsers: parsed.data.canManageUsers } : {}),
		...(parsed.data.calendarEnabled !== undefined ? { calendarEnabled: parsed.data.calendarEnabled } : {}),
		...(parsed.data.driveEnabled !== undefined ? { driveEnabled: parsed.data.driveEnabled } : {}),
		...(parsed.data.forwardingEmail !== undefined ? { forwardingEmail: parsed.data.forwardingEmail } : {}),
	}).where(eq(users.id, id));
	if (disabledChanged) {
		await createAuditLog(env, {
			actorUserId: auth.userId,
			targetUserId: id,
			action: disabled ? "account.disable" : "account.update",
			metadata: { email: account.email, disabled },
		});
	}
	if (permissionsChanged) {
		await createAuditLog(env, {
			actorUserId: auth.userId,
			targetUserId: id,
			action: "permission.change",
			metadata: {
				role,
				canManageMailboxes: parsed.data.canManageMailboxes,
				canManageDomains: nextCanManageDomains,
				canManageUsers: nextCanManageUsers,
			},
		});
	}
	if (detailsChanged) {
		await createAuditLog(env, {
			actorUserId: auth.userId,
			targetUserId: id,
			action: "account.update",
			metadata: { email: account.email, forwardingChanged },
		});
	}
	return NextResponse.json({ ok: true });
}
