"use client";

import { mobilePrimaryActionClass } from "@/components/page-header-utils";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Plus, RefreshCw, Send, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import {
	Alert,
	Badge,
	Button,
	Checkbox,
	confirmDestructive,
	confirmDialog,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	EmptyState,
	Input,
	Label,
	PageHeader,
	Panel,
	Switch,
} from "@/design-system";
import { SectionRowSkeleton } from "@/components/page-skeletons";
import type { Webhook, WebhookEvent } from "./types";
import {
	WEBHOOK_EVENTS,
	createWebhook,
	deleteWebhook,
	fetchWebhooks,
	testWebhook,
	updateWebhook,
} from "./utils";
import { WebhookDeliveries } from "./deliveries";
import { useSecurityStatus } from "@/components/settings/security-status-store";
import { StepUpDialog } from "@/components/settings/step-up-dialog";
import { ClientRequestError } from "@/lib/http/client-error";

export default function WebhooksPage() {
	const { t } = useLanguage();
	const qc = useQueryClient();
	const [dialogOpen, setDialogOpen] = useState(false);
	const [url, setUrl] = useState("");
	const [description, setDescription] = useState("");
	const [maxAttempts, setMaxAttempts] = useState(5);
	const [events, setEvents] = useState<WebhookEvent[]>(WEBHOOK_EVENTS.map((e) => e.value));
	const [secret, setSecret] = useState<string | null>(null);
	const [confirming, setConfirming] = useState(false);
	const { status: securityStatus } = useSecurityStatus();
	const [error, setError] = useState<string | null>(null);
	const [expanded, setExpanded] = useState<string | null>(null);
	const [testResult, setTestResult] = useState<Record<string, string>>({});

	const webhooks = useQuery({ queryKey: ["webhooks"], queryFn: fetchWebhooks });
	const invalidate = () => qc.invalidateQueries({ queryKey: ["webhooks"] });

	const create = useMutation({
		mutationFn: (stepUpToken?: string) => createWebhook({ url, description: description || undefined, events, maxAttempts, ...(stepUpToken ? { stepUpToken } : {}) }),
		onSuccess: (result) => {
			setConfirming(false);
			setSecret(result.secret);
			setUrl("");
			setDescription("");
			setError(null);
			setDialogOpen(false);
			invalidate();
		},
		// Sending message content to an outside URL asks the user to confirm it is them, then retries.
		onError: (e: Error) => {
			if (e instanceof ClientRequestError && e.code === "verification_failed") {
				setError(null);
				setConfirming(true);
			} else setError(e.message);
		},
	});

	// Switching a disabled webhook back on needs the same proof as creating one.
	const [enabling, setEnabling] = useState<Webhook | null>(null);
	const toggle = useMutation({
		mutationFn: ({ hook, stepUpToken }: { hook: Webhook; stepUpToken?: string }) =>
			updateWebhook(hook.id, { enabled: !hook.enabled, ...(stepUpToken ? { stepUpToken } : {}) }),
		onSuccess: () => {
			setError(null);
			setEnabling(null);
			invalidate();
		},
		onError: (e: Error, { hook }) => {
			if (e instanceof ClientRequestError && e.code === "verification_failed") setEnabling(hook);
			else setError(e.message);
		},
	});
	const rotate = useMutation({
		mutationFn: (id: string) => updateWebhook(id, { rotateSecret: true }),
		onSuccess: (result) => {
			setSecret(result.secret ?? null);
			setError(null);
		},
		onError: (cause: Error) => setError(cause.message),
	});

	const remove = useMutation({
		mutationFn: deleteWebhook,
		onSuccess: () => {
			setError(null);
			invalidate();
		},
		onError: (cause: Error) => setError(cause.message),
	});

	const runTest = useMutation({
		mutationFn: testWebhook,
		onSuccess: (result, id) => {
			setTestResult((prev) => ({ ...prev, [id]: result.status }));
			invalidate();
		},
		onError: (e: Error, id) => setTestResult((prev) => ({ ...prev, [id]: e.message })),
	});

	function toggleEvent(event: WebhookEvent) {
		setEvents((prev) => (prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event]));
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<PageHeader eyebrow="Webhooks" title={t("webhooks.title")} description={t("webhooks.description")} />
				<Button
					className={mobilePrimaryActionClass}
					onClick={() => {
						setError(null);
						setDialogOpen(true);
					}}
				>
					<Plus className="h-4 w-4" /> {t("webhooks.add")}
				</Button>
			</div>

			{secret && (
				<Panel className="space-y-3 text-sm">
					<p className="font-medium text-fg">{t("webhooks.secretTitle")}</p>
					<p className="text-fg-muted">
						{t("webhooks.secretHint", { header: "\u0001" }).split("\u0001").flatMap((part, index) => index === 0 ? [part] : [<code key={index} className="font-mono text-fg">X-Email-Platform-Signature</code>, part])}
					</p>
					<code className="block break-all rounded-md border border-line bg-surface-subtle p-2.5 font-mono text-xs text-fg">
						{secret}
					</code>
					<Button variant="outline" size="sm" onClick={() => setSecret(null)}>
						{t("webhooks.dismiss")}
					</Button>
				</Panel>
			)}
			{error && !dialogOpen && <Alert tone="danger" role="alert">{error}</Alert>}

			{webhooks.isLoading ? (
				<SectionRowSkeleton />
			) : !webhooks.data?.length ? (
				<Panel>
					<EmptyState className="py-4 text-left text-sm">
						{t("webhooks.none")}
					</EmptyState>
				</Panel>
			) : (
				<Panel asChild padding="none" className="divide-y divide-line-subtle overflow-hidden">
					<section>
						{webhooks.data.map((hook) => (
							<div key={hook.id} className="px-5 py-6 sm:px-6">
								<div className="flex flex-wrap items-start justify-between gap-4">
									<div className="min-w-0 flex-1">
										<h2 className="truncate font-mono text-sm font-semibold text-fg">{hook.url}</h2>
										{hook.description && (
											<p className="mt-1 text-sm text-fg-muted">{hook.description}</p>
										)}
										<div className="mt-3 flex flex-wrap gap-1.5">
											{hook.events.map((event) => (
												<Badge key={event} variant="secondary" className="font-mono">
													{event}
												</Badge>
											))}
										</div>
									</div>
									<div className="flex items-center gap-2">
										<span className="text-xs font-medium text-fg-body">{hook.enabled ? t("webhooks.enabled") : t("webhooks.disabled")}</span>
										<Switch
											checked={hook.enabled}
											onCheckedChange={() => toggle.mutate({ hook })}
											aria-label={t(hook.enabled ? "webhooks.toggleLabel.disable" : "webhooks.toggleLabel.enable", { url: hook.url })}
										/>
									</div>
								</div>
								<div className="mt-5 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface-subtle sm:grid-cols-5">
									<div className="px-4 py-3">
										<span className="block text-lg font-semibold tabular-nums text-fg">{hook.stats.total}</span>
										<span className="block text-xs text-fg-muted">{t("webhooks.stat.deliveries")}</span>
									</div>
									<div className="px-4 py-3">
										<span className={`block text-lg font-semibold tabular-nums ${hook.stats.delivered ? "text-success" : "text-fg-muted"}`}>
											{hook.stats.delivered}
										</span>
										<span className="block text-xs text-fg-muted">{t("webhooks.stat.delivered")}</span>
									</div>
									<div className="px-4 py-3">
										<span className={`block text-lg font-semibold tabular-nums ${hook.stats.pending ? "text-warning" : "text-fg-muted"}`}>
											{hook.stats.pending}
										</span>
										<span className="block text-xs text-fg-muted">{t("webhooks.stat.inFlight")}</span>
									</div>
									<div className="px-4 py-3">
										<span className={`block text-lg font-semibold tabular-nums ${hook.stats.failing ? "text-danger-text" : "text-fg-muted"}`}>
											{hook.stats.failing}
										</span>
										<span className="block text-xs text-fg-muted">{t("webhooks.stat.failed")}</span>
									</div>
									<div className="px-4 py-3">
										<span className="block text-lg font-semibold tabular-nums text-fg-muted">{hook.maxAttempts}</span>
										<span className="block text-xs text-fg-muted">{t("webhooks.stat.maxAttempts")}</span>
									</div>
								</div>

								<div className="mt-4 flex flex-wrap items-center gap-3">
									<Button
										variant="ghost"
										size="sm"
										onClick={() => setExpanded(expanded === hook.id ? null : hook.id)}
									>
										<Activity className="h-4 w-4" />
										{expanded === hook.id ? t("webhooks.hideHistory") : t("webhooks.history")}
									</Button>
									<div className="ml-auto flex flex-wrap items-center gap-2">
										{testResult[hook.id] && (
											<p className="mr-1 text-sm text-fg-body">
												{t("webhooks.testDelivery", { result: testResult[hook.id] })}
											</p>
										)}
										<Button
											variant="ghost"
											size="sm"
											onClick={() => runTest.mutate(hook.id)}
											disabled={runTest.isPending}
										>
											<Send className="h-4 w-4" /> {t("webhooks.test")}
										</Button>
										<Button
											variant="ghost"
											size="sm"
											onClick={async () => {
												if (await confirmDialog(t("webhooks.rotateConfirm"))) rotate.mutate(hook.id);
											}}
											disabled={rotate.isPending}
										>
											<RefreshCw className="h-4 w-4" /> {t("webhooks.rotate")}
										</Button>
										<Button
											variant="ghost"
											size="sm"
											onClick={async () => {
												if (await confirmDestructive(t("webhooks.deleteConfirm"))) remove.mutate(hook.id);
											}}
											disabled={remove.isPending}
											aria-label={t("webhooks.deleteLabel", { url: hook.url })}
										>
											<Trash2 className="h-4 w-4" /> {t("common.delete")}
										</Button>
									</div>
								</div>

								{expanded === hook.id && (
									<div className="mt-4">
										<WebhookDeliveries webhookId={hook.id} />
									</div>
								)}
							</div>
						))}
					</section>
				</Panel>
			)}

			<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t("webhooks.add")}</DialogTitle>
						<DialogDescription>
							{t("webhooks.addDescription")}
						</DialogDescription>
					</DialogHeader>
					<form
						className="space-y-4"
						onSubmit={(e) => {
							e.preventDefault();
							create.mutate(undefined);
						}}
					>
						<div className="space-y-2">
							<Label htmlFor="hook-url">{t("webhooks.endpointUrl")}</Label>
							<Input
								id="hook-url"
								type="url"
								required
								className="font-mono"
								value={url}
								onChange={(e) => setUrl(e.target.value)}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="hook-description">{t("webhooks.descriptionLabel")}</Label>
							<Input
								id="hook-description"
								value={description}
								placeholder={t("webhooks.optional")}
								onChange={(e) => setDescription(e.target.value)}
							/>
						</div>
						<div className="space-y-2">
							<Label>{t("webhooks.events")}</Label>
							{WEBHOOK_EVENTS.map((event) => (
								<label
									key={event.value}
									className="flex cursor-pointer items-center justify-between rounded-md border border-line px-3 py-2 hover:bg-surface-subtle"
								>
									<span>
										<span className="block text-sm font-medium text-fg">{t(event.labelKey)}</span>
										<span className="block text-xs text-fg-muted">{t(event.hintKey)}</span>
									</span>
									<Checkbox
										checked={events.includes(event.value)}
										onChange={() => toggleEvent(event.value)}
									/>
								</label>
							))}
						</div>
						<div className="space-y-2">
							<Label htmlFor="hook-attempts">{t("webhooks.stat.maxAttempts")}</Label>
							<Input
								id="hook-attempts"
								type="number"
								min={1}
								max={10}
								value={maxAttempts}
								onChange={(e) => setMaxAttempts(Number(e.target.value))}
							/>
						</div>

						{error && <Alert tone="danger" role="alert">{error}</Alert>}

						<div className="flex justify-end gap-2">
							<Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
								{t("common.cancel")}
							</Button>
							<Button type="submit" disabled={create.isPending || events.length === 0}>
								<RefreshCw
									className={create.isPending ? "h-4 w-4 animate-spin" : "hidden"}
								/>
								{t("webhooks.create")}
							</Button>
						</div>
					</form>
				</DialogContent>
			</Dialog>
			<StepUpDialog
				open={confirming}
				hasPassword={securityStatus?.passwordSet ?? true}
				hasPasskey={(securityStatus?.passkeys.length ?? 0) > 0}
				requireSecondFactor={securityStatus?.requireSecondFactor ?? false}
				totpEnabled={securityStatus?.totpEnabled ?? false}
				action="webhook.change"
				onOpenChange={setConfirming}
				onAuthorized={(token) => create.mutate(token)}
			/>
			<StepUpDialog
				open={!!enabling}
				hasPassword={securityStatus?.passwordSet ?? true}
				hasPasskey={(securityStatus?.passkeys.length ?? 0) > 0}
				requireSecondFactor={securityStatus?.requireSecondFactor ?? false}
				totpEnabled={securityStatus?.totpEnabled ?? false}
				action="webhook.change"
				onOpenChange={(open) => { if (!open) setEnabling(null); }}
				onAuthorized={(token) => { if (enabling) toggle.mutate({ hook: enabling, stepUpToken: token }); }}
			/>
		</div>
	);
}
