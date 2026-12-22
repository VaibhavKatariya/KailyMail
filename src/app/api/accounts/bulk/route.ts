import { NextResponse } from "next/server";
import { requireTeamAdmin } from "@/app/api/accounts/utils";
import { bulkCreateAccounts, bulkCreateInput, bulkDisableAccounts, bulkDisableInput, mayManageAccountsInBulk } from "@/lib/accounts/bulk-admin";

export async function POST(request: Request) {
	const access = await requireTeamAdmin(request);
	if (access.error) return access.error;
	const actor = access.user!;
	if (!mayManageAccountsInBulk(actor)) {
		return NextResponse.json({ error: "You do not have permission to manage users" }, { status: 403 });
	}
	const parsed = bulkCreateInput.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	try {
		return NextResponse.json(await bulkCreateAccounts(access.env, actor, parsed.data, request.url));
	} catch (error) {
		return NextResponse.json({ error: error instanceof Error ? error.message : "Bulk create failed" }, { status: 500 });
	}
}

export async function PATCH(request: Request) {
	const access = await requireTeamAdmin(request);
	if (access.error) return access.error;
	const actor = access.user!;
	if (!mayManageAccountsInBulk(actor)) {
		return NextResponse.json({ error: "You do not have permission to manage users" }, { status: 403 });
	}
	const parsed = bulkDisableInput.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	try {
		return NextResponse.json(await bulkDisableAccounts(access.env, actor, parsed.data));
	} catch (error) {
		return NextResponse.json({ error: error instanceof Error ? error.message : "Bulk disable failed" }, { status: 500 });
	}
}
