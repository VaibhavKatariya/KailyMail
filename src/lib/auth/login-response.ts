import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ACCOUNTS_COOKIE, rememberLogin } from "@/lib/auth/accounts";
import { createSession, SESSION_COOKIE } from "@/lib/auth/session";
import { recordAuthActivity } from "@/lib/auth/activity";
import type { AuthActivityAction } from "@/lib/auth/activity-types";
import { dispatchNotification } from "@/lib/notifications/dispatch";

/**
 * The one place a verified sign-in turns into a session: cookie, Bearer token
 * for the client, account switcher entry, and audit log.
 */
export async function completeLogin(
	env: CloudflareEnv,
	request: Request,
	userId: string,
	options: { activity?: AuthActivityAction; body?: Record<string, unknown> } = {},
): Promise<NextResponse> {
	const token = await createSession(env, userId);
	await recordAuthActivity(env, { action: options.activity ?? "auth.login", userId, request });
	try {
		const userAgent = request.headers.get("user-agent")?.trim();
		const summary = userAgent
			? `Signed in via ${userAgent.slice(0, 80)}`
			: "A new sign-in occurred on your account.";
		const minuteBucket = Math.floor(Date.now() / 60_000);
		await dispatchNotification(env, {
			userIds: [userId],
			category: "security",
			type: "security.new_signin",
			title: "New sign-in to your account",
			body: summary,
			url: "/settings/security",
			urgency: "high",
			tag: `signin:${userId}:${minuteBucket}`,
		});
	} catch (error) {
		console.error("Security sign-in notification failed", error);
	}
	const response = NextResponse.json({
		ok: true,
		token,
		redirect: "/inbox",
		...options.body,
	});
	response.headers.set("Cache-Control", "no-store");
	response.cookies.set(SESSION_COOKIE, token, {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		path: "/",
		maxAge: 60 * 60 * 24 * 30,
	});
	const accountsJar = await cookies();
	await rememberLogin(env, response, accountsJar.get(ACCOUNTS_COOKIE)?.value, token, accountsJar.get(SESSION_COOKIE)?.value);
	return response;
}
