import type { ReactNode } from "react";
import { AlertTriangle, Check } from "@/components/icons";

export const ROW_GRID = "grid gap-3 rounded-xl px-4 py-3 text-sm sm:grid-cols-[auto_minmax(8rem,12rem)_minmax(0,1fr)_auto] sm:items-start";

export function StatusBadge({ ok, tone = "red" }: { ok: boolean; tone?: "red" | "neutral" }) {
	if (ok) {
		return (
			<span className="flex h-7 w-7 items-center justify-center rounded-full bg-success text-on-fill">
				<Check className="h-4 w-4" />
			</span>
		);
	}
	return (
		<span className="flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface">
			<AlertTriangle className={`h-4 w-4 ${tone === "red" ? "text-danger" : "text-fg-muted"}`} />
		</span>
	);
}

/** An icon-left status line shared by the domain setup and sending setup lists. */
export function StatusRow({ ok, title, hint, children, action, className = "", badge, surface }: { ok: boolean; title: ReactNode; hint: string; children?: ReactNode; action?: ReactNode; className?: string; /** Replace the pass/fail icon and colours, for rows that are not simply right or wrong. */ badge?: ReactNode; surface?: string }) {
	return (
		<li className={`${ROW_GRID} ${surface ?? (ok ? "border border-success-line bg-success-tint text-success" : "border border-danger-line bg-danger-tint text-danger-text")} ${className}`}>
			{badge ?? <StatusBadge ok={ok} />}
			<span className="min-w-0">
				<span className="block font-medium text-fg">{title}</span>
				<span className="block text-xs text-fg-muted">{hint}</span>
			</span>
			<span className="min-w-0 break-words text-fg-secondary">{children}</span>
			{action && <span className="flex flex-wrap items-center gap-2">{action}</span>}
		</li>
	);
}
