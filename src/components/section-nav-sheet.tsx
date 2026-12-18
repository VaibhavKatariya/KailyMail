"use client";

import clsx from "clsx";
import { ChevronUp } from "@/components/icons";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button, zLayer } from "@/design-system";
import { cn } from "@/lib/utils";
import { useIsMobile } from "./sidebar-mobile-utils";

type SectionNavSheetProps = {
	label: string;
	title: string;
	children: ReactNode;
	className?: string;
};

// Inline column from md up; on phones a bottom sheet opened from a floating pill showing the current section.
export function SectionNavSheet({ label, title, children, className }: SectionNavSheetProps) {
	const mobile = useIsMobile();
	const pathname = usePathname();
	const [open, setOpen] = useState(false);
	const [closedFor, setClosedFor] = useState({ pathname, mobile });
	if (closedFor.pathname !== pathname || closedFor.mobile !== mobile) {
		setClosedFor({ pathname, mobile });
		setOpen(false);
	}
	const hidden = mobile && !open;

	useEffect(() => {
		if (!open) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [open]);

	return (
		<>
			<Button
				type="button"
				variant="pill"
				onClick={() => setOpen(true)}
				aria-haspopup="dialog"
				aria-expanded={open}
				className="fixed bottom-4 left-1/2 z-40 flex h-auto -translate-x-1/2 items-center gap-2 px-4 py-2.5 text-sm font-medium shadow-floating md:hidden"
			>
				<span className="max-w-[60vw] truncate">{label}</span>
				<ChevronUp size={16} aria-hidden="true" />
			</Button>
			<div
				onClick={() => setOpen(false)}
				aria-hidden="true"
				className={cn("fixed inset-0 bg-black/40 transition-opacity duration-200 ease-out motion-reduce:transition-none md:hidden", zLayer.tooltip, open ? "opacity-100" : "pointer-events-none opacity-0")}
			/>
			<aside
				role={mobile ? "dialog" : undefined}
				aria-label={title}
				aria-hidden={hidden}
				inert={hidden}
				className={clsx(
					"fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-floating transition-transform duration-300 ease-out motion-reduce:transition-none",
					zLayer.menuRaised,
					"md:static md:z-auto md:max-h-none md:translate-y-0 md:overflow-visible md:rounded-none md:border-t-0 md:bg-transparent md:pb-0 md:shadow-none",
					open ? "translate-y-0" : "translate-y-full",
					className,
				)}
			>
				<div className="flex justify-center pt-3 md:hidden" onClick={() => setOpen(false)}>
					<span className="h-1.5 w-10 rounded-full bg-line-strong" />
				</div>
				{children}
			</aside>
		</>
	);
}
