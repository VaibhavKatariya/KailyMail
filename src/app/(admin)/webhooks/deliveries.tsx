"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Alert, Badge, Button } from "@/design-system";
import type { WebhookDelivery } from "./types";
import {
	DELIVERY_STATUS_LABELS,
	fetchDeliveries,
	formatDuration,
	formatTimestamp,
	isRetryable,
	retryDelivery,
} from "./utils";

const STATUS_STYLES: Record<WebhookDelivery["status"], string> = {
	delivered: "border-success-line bg-success-tint text-success",
	failed: "border-danger-line bg-danger-tint text-danger-text",
	exhausted: "border-danger-line bg-danger-tint text-danger-text",
	retrying: "border-warning-line bg-warning-tint text-warning",
	pending: "border-line bg-surface-muted text-fg-body",
};

export function WebhookDeliveries({ webhookId }: { webhookId: string }) {
	const { t } = useLanguage();
	const qc = useQueryClient();
	const deliveries = useQuery({
		queryKey: ["webhook-deliveries", webhookId],
		queryFn: () => fetchDeliveries(webhookId),
		// Retries land asynchronously from the queue, so keep the table fresh while it is open.
		refetchInterval: 15_000,
	});

	const retry = useMutation({
		mutationFn: (deliveryId: string) => retryDelivery(webhookId, deliveryId),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["webhook-deliveries", webhookId] });
			qc.invalidateQueries({ queryKey: ["webhooks"] });
		},
	});

	if (deliveries.isLoading) {
		return <p className="text-sm text-fg-muted">{t("webhooks.loadingDeliveries")}</p>;
	}

	if (deliveries.isError && !deliveries.data) {
		return <Alert tone="danger" role="alert">{deliveries.error.message}</Alert>;
	}

	if (!deliveries.data?.length) {
		return <p className="text-sm text-fg-muted">{t("webhooks.noDeliveries")}</p>;
	}

	return (
		<div role="region" tabIndex={0} aria-label={t("webhooks.stat.deliveries")} className="overflow-x-auto rounded-xl border border-line">
			<table className="w-full min-w-[820px] text-left text-sm">
				<thead className="bg-surface-subtle text-xs uppercase tracking-wide text-fg-muted">
					<tr>
						<th scope="col" className="px-3 py-2 font-medium">{t("webhooks.col.event")}</th>
						<th scope="col" className="px-3 py-2 font-medium">{t("webhooks.col.status")}</th>
						<th scope="col" className="px-3 py-2 font-medium">{t("webhooks.col.attempts")}</th>
						<th scope="col" className="px-3 py-2 font-medium">{t("webhooks.col.response")}</th>
						<th scope="col" className="px-3 py-2 font-medium">{t("webhooks.col.lastAttempt")}</th>
						<th scope="col" className="px-3 py-2 font-medium">{t("webhooks.col.nextRetry")}</th>
						<th scope="col" className="px-3 py-2 font-medium" />
					</tr>
				</thead>
				<tbody>
					{deliveries.data.map((delivery) => (
						<tr key={delivery.id} className="border-t border-line-subtle align-top">
							<td className="px-3 py-2">
								<span className="block font-mono text-xs text-fg">{delivery.eventType}</span>
								<span className="block text-xs text-fg-muted">
									{formatTimestamp(delivery.createdAt)}
								</span>
							</td>
							<td className="px-3 py-2">
								<Badge variant="outline" className={STATUS_STYLES[delivery.status]}>
									{DELIVERY_STATUS_LABELS[delivery.status] ? t(DELIVERY_STATUS_LABELS[delivery.status]) : delivery.status}
								</Badge>
							</td>
							<td className="px-3 py-2 whitespace-nowrap tabular-nums">
								{/* Manual retries can push attempts past the configured max, so never show "3 / 2". */}
								{delivery.attempts} / {Math.max(delivery.maxAttempts, delivery.attempts)}
							</td>
							<td className="px-3 py-2">
								<span className="block whitespace-nowrap font-mono text-xs">
									{delivery.responseStatus ?? "—"}
									{delivery.durationMs !== null && (
										// An explicit separator: "200" next to "6ms" otherwise reads as "2006ms".
										<span className="ml-1 text-fg-muted">
											· {formatDuration(delivery.durationMs)}
										</span>
									)}
								</span>
								{delivery.error && (
									<span className="mt-1 block max-w-xs truncate text-xs text-danger-text" title={delivery.error}>
										{delivery.error}
									</span>
								)}
							</td>
							<td className="px-3 py-2 whitespace-nowrap text-fg-body">
								{formatTimestamp(delivery.lastAttemptAt)}
							</td>
							<td className="px-3 py-2 whitespace-nowrap text-fg-body">
								{formatTimestamp(delivery.nextRetryAt)}
							</td>
							<td className="px-3 py-2">
								{isRetryable(delivery) && (
									<Button
										variant="outline"
										size="sm"
										disabled={retry.isPending}
										onClick={() => retry.mutate(delivery.id)}
									>
										<RotateCw className="h-3 w-3" /> {t("webhooks.retry")}
									</Button>
								)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
