"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, MailPlus } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { AuthShell } from "@/components/auth/auth-shell";
import { Alert, Button, InfoRow, Input, Label, Spinner, Switch } from "@/design-system";
import { fetchSessionInfo } from "@/hooks/use-current-user";
import { canReceiveByDefault, defaultPlatform, defaultReceivingCopy, sendsThroughCloudflare } from "@/app/(admin)/domains/platform-utils";
import { checkDomain, createDomain, createMailbox, getDomains } from "./utils";
import type { DomainPreflight } from "./types";

export function OnboardingClient() {
	const { t } = useLanguage();
	const router = useRouter();
	const [step, setStep] = useState<1 | 2>(1);
	const [hostname, setHostname] = useState("");
	const [domainCheck, setDomainCheck] = useState<DomainPreflight | null>(null);
	const [domainChecking, setDomainChecking] = useState(false);
	const [enableSending, setEnableSending] = useState(false);
	const [skipDns, setSkipDns] = useState(false);
	const [domainId, setDomainId] = useState("");
	const [localPart, setLocalPart] = useState("me");
	const [name, setName] = useState("");
	const [platform, setPlatform] = useState(defaultPlatform);
	// False without Cloudflare credentials: there is no zone to check, so DNS is set by hand.
	const managesDns = platform.managesDns;
	// Only Cloudflare sending is something to switch on here; a server mailer is already set up.
	const offersSending = managesDns && sendsThroughCloudflare(platform);
	const [error, setError] = useState<string | null>(null);
	const [mxConflict, setMxConflict] = useState(false);
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		void fetchSessionInfo().then((info) => {
			if (info?.platform) setPlatform(info.platform);
			setName((current) => current || (info?.user?.name ?? ""));
		});
	}, []);

	useEffect(() => {
		void getDomains()
			.then((data) => {
				const primary = data.domains?.[0];
				if (!primary) return;
				setDomainId(primary.id);
				setHostname(primary.hostname);
				setStep(2);
			})
			.catch(() => undefined);
	}, []);

	async function addDomain(replaceMxRecords = false) {
		setLoading(true);
		setError(null);

		try {
			const normalized = hostname.toLowerCase().trim();
			let checkedDomain = domainCheck;
			let sendingRequested = offersSending ? enableSending : true;
			if (skipDns || !managesDns) {
				checkedDomain = { hostname: normalized, zone: { id: "manual", name: normalized } };
			} else if (checkedDomain?.hostname !== normalized) {
				const result = await checkDomain(normalized);
				if (!result.ok || !result.domain) {
					setError(result.error ?? t("onboarding.domainCheckFailed"));
					return;
				}
				checkedDomain = result.domain;
				sendingRequested = !offersSending;
				setDomainCheck(result.domain);
				setEnableSending(false);
			}
			if (!checkedDomain) {
				setError(t("onboarding.domainCheckFailed"));
				return;
			}

			const { ok, data } = await createDomain(checkedDomain.hostname, skipDns ? true : sendingRequested, replaceMxRecords, skipDns);
			if (!ok || !data.domain) {
				if (data.code === "MX_RECORDS_CONFLICT") {
					setMxConflict(true);
					setError(null);
					return;
				}
				setError(data.error ?? t("onboarding.addDomainFailed"));
				return;
			}
			setMxConflict(false);
			setDomainId(data.domain.id);
			setStep(2);
		} catch {
			setError(t("auth.serverUnreachable"));
		} finally {
			setLoading(false);
		}
	}

	async function inspectDomain() {
		const normalized = hostname.toLowerCase().trim();
		if (!managesDns || skipDns || normalized.length < 3 || domainCheck?.hostname === normalized) return;

		setDomainChecking(true);
		setError(null);
		setMxConflict(false);
		try {
			const result = await checkDomain(normalized);
			if (!result.ok || !result.domain) {
				setDomainCheck(null);
				setEnableSending(false);
				setError(result.error ?? t("onboarding.domainCheckFailed"));
				return;
			}

			setDomainCheck(result.domain);
			setEnableSending(false);
		} catch {
			setDomainCheck(null);
			setEnableSending(false);
			setError(t("auth.serverUnreachable"));
		} finally {
			setDomainChecking(false);
		}
	}

	async function addMailbox() {
		setLoading(true);
		setError(null);

		try {
			const { ok, data } = await createMailbox(domainId, localPart, name.trim() || localPart);
			if (!ok) {
				setError(data.error ?? t("onboarding.createMailboxFailed"));
				return;
			}
			router.push("/inbox");
		} catch {
			setError(t("auth.serverUnreachable"));
		} finally {
			setLoading(false);
		}
	}

	return (
		<AuthShell
			icon={MailPlus}
			title={step === 1 ? t("onboarding.connectTitle") : t("onboarding.firstMailboxTitle")}
			description={
				step === 1
					? t(platform.runtime === "cloudflare" ? "onboarding.connectDescription" : "domains.addDescriptionServer")
					: t("onboarding.mailboxDescription")
			}
			steps={[
				{ label: t("onboarding.stepDomain"), active: step === 1 },
				{ label: t("onboarding.stepMailbox"), active: step === 2 },
			]}
			footer={
				<span className="inline-flex items-center gap-2 text-fg-muted">
					{t("onboarding.completesInInbox")}
					<ArrowRight className="h-4 w-4" />
				</span>
			}
		>
			<div className="space-y-5">
				{step === 1 && (
					<>
						<InfoRow className="text-sm leading-6 text-fg-body">
							<span>
								{managesDns
									? t("onboarding.cloudflareDns", { token: "\u0001" }).split("\u0001").flatMap((part, index) => index === 0 ? [part] : [<code key={index} className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs font-medium text-fg">CF_TOKEN</code>, part])
									: t("domains.manualDnsNote")}
							</span>
						</InfoRow>
						{platform.runtime !== "cloudflare" && (
							<p className="text-xs leading-5 text-fg-muted">
								{canReceiveByDefault(platform) ? t(defaultReceivingCopy(platform).descriptionKey) : t("domains.receiveHintNone")}
							</p>
						)}
						<div className="space-y-2">
							<Label htmlFor="domain">{t("onboarding.domain")}</Label>
							<Input
								id="domain"
								value={hostname}
								onChange={(e) => {
									setHostname(e.target.value);
									if (domainCheck?.hostname !== e.target.value.toLowerCase().trim()) {
										setDomainCheck(null);
										setEnableSending(false);
										setMxConflict(false);
									}
								}}
								onBlur={() => void inspectDomain()}
								placeholder="example.com"
							/>
						</div>
						<div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-subtle px-4 py-3">
							<div>
								<Label htmlFor="onboarding-skip-dns">{t("setup.skipDns")}</Label>
								<p className="mt-1 text-xs leading-5 text-fg-muted">
									{skipDns ? t("setup.skipDnsOn") : t("setup.skipDnsHint")}
								</p>
							</div>
							<Switch
								id="onboarding-skip-dns"
								checked={skipDns}
								onCheckedChange={(checked) => {
									setSkipDns(checked);
									setMxConflict(false);
									setError(null);
								}}
							/>
						</div>
						{offersSending && !skipDns && (
						<div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-subtle px-4 py-3">
							<div>
								<Label htmlFor="onboarding-enable-sending">{t("setup.enableSending")}</Label>
								<p className="mt-1 text-xs leading-5 text-fg-muted">
									{domainChecking
										? t("setup.checkingCloudflare")
										: domainCheck
											? enableSending
												? t("setup.requiredToSend")
												: t("setup.receiveOnly")
											: t("onboarding.leaveToVerify")}
								</p>
							</div>
							{domainChecking ? (
								<Spinner className="text-fg-muted" />
							) : (
								<Switch
									id="onboarding-enable-sending"
									checked={enableSending}
									onCheckedChange={setEnableSending}
									disabled={!domainCheck || skipDns}
								/>
							)}
						</div>
						)}
						{managesDns && domainCheck && !skipDns && (
							<Alert tone="success" className="flex items-center gap-3">
								<CheckCircle2 className="h-4 w-4 shrink-0" />
								<span>{t("setup.domainFound", { zone: domainCheck.zone.name })}</span>
							</Alert>
						)}
						{mxConflict && (
							<Alert tone="warning" className="space-y-3">
								<div className="flex items-start gap-3">
									<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
									<p className="text-sm leading-6">
										{t("onboarding.mxConflict")}
									</p>
								</div>
								<Button
									onClick={() => void addDomain(true)}
									disabled={loading}
									className="w-full"
								>
									{loading ? t("onboarding.replacingMx") : t("onboarding.deleteMxContinue")}
								</Button>
							</Alert>
						)}
						{!mxConflict && (
							<Button
								onClick={() => void addDomain()}
								disabled={!hostname || loading || domainChecking}
								className="w-full"
							>
								{loading ? t("onboarding.adding") : t("onboarding.addDomain")}
							</Button>
						)}
					</>
				)}
				{step === 2 && (
					<>
						<div className="space-y-2">
							<Label htmlFor="name">{t("setup.name")}</Label>
							<Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("setup.namePlaceholder")} autoComplete="name" maxLength={100} />
						</div>
						<div className="space-y-2">
							<Label htmlFor="localPart">{t("onboarding.mailboxAddress")}</Label>
							<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
								<Input
									id="localPart"
									value={localPart}
									onChange={(e) => setLocalPart(e.target.value)}
									className="min-w-0"
								/>
								<span className="max-w-36 truncate font-mono text-sm text-fg-muted">@{hostname}</span>
							</div>
						</div>
						<Button
							onClick={addMailbox}
							disabled={!localPart || loading}
							className="w-full"
						>
							{loading ? t("setup.creating") : t("onboarding.goToInbox")}
						</Button>
					</>
				)}
				{error && (
					<Alert tone="danger" role="alert">
						{error}
					</Alert>
				)}
			</div>
		</AuthShell>
	);
}
