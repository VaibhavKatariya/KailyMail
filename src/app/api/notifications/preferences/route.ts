import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import {
	getUserNotificationPreferences,
	updateUserNotificationPreferences,
} from "@/lib/notifications/preferences";
import { NOTIFICATION_CATEGORIES } from "@/lib/notifications/types";

const preferencesUpdateSchema = z.object({
	preferences: z.array(
		z.object({
			category: z.enum(NOTIFICATION_CATEGORIES),
			inAppEnabled: z.boolean(),
			pushEnabled: z.boolean(),
		}),
	),
});

export async function GET(request: Request) {
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const preferences = await getUserNotificationPreferences(env, user.id);
	return NextResponse.json({ preferences });
}

export async function PUT(request: Request) {
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
	}

	const parsed = preferencesUpdateSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json(
			{ error: "Invalid preferences payload", details: parsed.error.flatten() },
			{ status: 400 },
		);
	}

	const preferences = await updateUserNotificationPreferences(
		env,
		user.id,
		parsed.data.preferences,
	);
	return NextResponse.json({ preferences });
}
