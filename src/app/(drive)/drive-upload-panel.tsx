"use client";

import clsx from "clsx";
import { AlertCircle, CheckCircle2, X } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { IconButton, Panel, ProgressBar, zLayer } from "@/design-system";
import type { DriveUploadEntry } from "./drive-upload-types";

// Every upload of the session stacked in one card: a row per file with its bar and percentage.
export function DriveUploadPanel({ uploads, onClose }: { uploads: DriveUploadEntry[]; onClose: () => void }) {
	const { t } = useLanguage();
	if (!uploads.length) return null;
	const active = uploads.filter((entry) => entry.status === "queued" || entry.status === "uploading").length;
	const done = uploads.filter((entry) => entry.status === "done").length;

	return (
		<Panel asChild radius="xl" padding="none" className={clsx(zLayer.tooltip, "fixed bottom-4 right-4 w-[min(360px,calc(100vw-2rem))] overflow-hidden shadow-floating")}>
			<section aria-label={t("drive.uploads")}>
				<header className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle px-4 py-2.5 text-sm font-medium text-fg">
					<span aria-live="polite">{active ? t("drive.uploadingCount", { count: active }) : t("drive.uploaded", { count: done })}</span>
					<IconButton onClick={onClose} disabled={active > 0} aria-label={t("navigation.close")} className="h-7 w-7 p-0 disabled:invisible"><X size={16} /></IconButton>
				</header>
				<ul className="max-h-64 divide-y divide-line-subtle overflow-y-auto">
					{uploads.map((entry) => (
						<li key={entry.id} className="px-4 py-2.5 text-sm">
							<div className="flex items-center gap-2">
								<span className="min-w-0 flex-1 truncate text-fg" title={entry.name}>{entry.name}</span>
								{entry.status === "done" && <CheckCircle2 size={16} className="shrink-0 text-success-accent" aria-label={t("drive.uploadDone")} />}
								{entry.status === "failed" && <AlertCircle size={16} className="shrink-0 text-danger" aria-hidden="true" />}
							</div>
							{entry.status === "failed" ? <p className="mt-1 text-xs text-danger-text">{entry.error ?? t("drive.uploadFailed", { name: entry.name })}</p> : (
								<div className="mt-1.5 flex items-center gap-3">
									<ProgressBar value={entry.percent} aria-label={entry.name} className="min-w-0 flex-1" />
									<span className="w-10 shrink-0 text-right text-xs tabular-nums text-fg-muted">{entry.status === "queued" ? "—" : `${entry.percent}%`}</span>
								</div>
							)}
							{entry.resumed && entry.status === "uploading" && <p className="mt-1 text-xs text-fg-muted">{t("drive.resuming", { name: entry.name })}</p>}
						</li>
					))}
				</ul>
			</section>
		</Panel>
	);
}
