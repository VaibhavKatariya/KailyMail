import { NextResponse } from "next/server";
import { getEnv } from "@/lib/cloudflare";
import { requireUser } from "@/lib/auth/cookies";
import { canManageDomains } from "@/lib/auth/admin";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { getDomainForUser } from "@/lib/domains/service";
import { clearProviderStates, readProviderState, saveProviderState } from "@/lib/domains/provider-state";
import { getBrevoDomainView, setupBrevoDomain, verifyBrevoDomainView } from "@/lib/domains/brevo-domain";
import { getBrevoKeyStatus } from "@/lib/email/outbound-provider";
import { sendSystemEmail } from "@/lib/email/system-mail";
import { createAuditLog } from "@/lib/mailboxes/audit";

type Params = { params: Promise<{ id: string }> };
const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request, { params }: Params) {
	const { id } = await params;
	const env = getEnv();
	const user = await requireUser(env, request);
	if (!canManageDomains(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	const domain = await getDomainForUser(env, user, id);
	if (!domain) return NextResponse.json({ error: "Not found" }, { status: 404 });
	if (domain.sendingProvider !== "brevo") return NextResponse.json({ error: "Brevo is not selected for this domain" }, { status: 400 });
	const key = await getBrevoKeyStatus(env);
	if (!key.configured) return NextResponse.json({ keyConfigured: false, brevo: null }, { headers: noStore });
	try {
		return NextResponse.json({ keyConfigured: true, brevo: await readProviderState(env, domain, "brevo-sending-view", () => getBrevoDomainView(env, domain)) }, { headers: noStore });
	} catch (error) {
		return NextResponse.json({ error: error instanceof Error ? error.message : "Could not reach Brevo" }, { status: 502 });
	}
}

export async function POST(request: Request, { params }: Params) {
	const { id } = await params;
	const env = getEnv();
	const user = await requireUser(env, request);
	if (!canManageDomains(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	if (!hasValidSessionMutationOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
	const domain = await getDomainForUser(env, user, id);
	if (!domain) return NextResponse.json({ error: "Not found" }, { status: 404 });
	const body = (await request.json().catch(() => ({}))) as { action?: string };
	if (body.action !== "setup" && body.action !== "verify" && body.action !== "test") {
		return NextResponse.json({ error: "Unknown action" }, { status: 400 });
	}
	try {
		if (body.action === "test") {
			const sent = await sendSystemEmail(env, {
				to: user.email,
				subject: "KailyMail test email",
				text: `This message confirms ${domain.hostname} can send mail through Brevo.`,
				hostname: domain.hostname,
			});
			if (!sent) return NextResponse.json({ error: `Create a mailbox on ${domain.hostname} to send the test from.` }, { status: 400 });
			return NextResponse.json({ ok: true, to: user.email });
		}
		const brevo = body.action === "setup" ? await setupBrevoDomain(env, domain) : await verifyBrevoDomainView(env, domain);
		await clearProviderStates(env, domain.id);
		await saveProviderState(env, domain, "brevo-sending-view", brevo);
		await createAuditLog(env, {
			actorUserId: user.id,
			action: "domain.update",
			metadata: { domainId: domain.id, hostname: domain.hostname, provider: "brevo", action: body.action },
		}).catch(() => undefined);
		return NextResponse.json({ brevo }, { headers: noStore });
	} catch (error) {
		await clearProviderStates(env, domain.id);
		return NextResponse.json({ error: error instanceof Error ? error.message : "Brevo request failed" }, { status: 502 });
	}
}
