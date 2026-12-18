"use client";

import clsx from "clsx";
import { Menu } from "@/components/icons";
import Link from "next/link";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { useSidebar } from "./sidebar-state";
import { useLanguage } from "./language-provider";
import { useBranding } from "./branding-provider";
import { Button, zLayer } from "@/design-system";
import { cn } from "@/lib/utils";

export function SidebarAside({ children, className }: { children: ReactNode; className?: string }) {
	const { mobile, mobileOpen, toggle } = useSidebar();
	const hidden = mobile && !mobileOpen;

	useEffect(() => {
		if (!mobile || !mobileOpen) return;
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== "Escape") return;
			toggle();
			document.querySelector<HTMLElement>("[data-mobile-menu]")?.focus();
		}
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [mobile, mobileOpen, toggle]);

	return (
		<>
			<div
				onClick={toggle}
				aria-hidden="true"
				className={cn("fixed inset-0 bg-black/40 transition-opacity duration-200 ease-out motion-reduce:transition-none md:hidden", zLayer.tooltip, mobileOpen ? "opacity-100" : "pointer-events-none opacity-0")}
			/>
			<aside
				aria-hidden={hidden}
				inert={hidden}
				className={cn(
					"fixed inset-y-0 left-0 w-[min(85vw,300px)] pb-[env(safe-area-inset-bottom)] md:pb-0 min-h-0 min-w-0 bg-canvas max-md:border-r max-md:border-line transition-transform duration-200 ease-out motion-reduce:transition-none",
					zLayer.menuRaised,
					"md:relative md:z-30 md:w-[var(--sidebar-width)] md:translate-x-0 md:shadow-none",
					mobileOpen ? "translate-x-0 shadow-floating" : "-translate-x-full",
					className,
				)}
			>
				{children}
			</aside>
		</>
	);
}

export function MobileMenuButton({ className }: { className?: string }) {
	const { t } = useLanguage();
	const branding = useBranding();
	const { mobile, mobileOpen, toggle } = useSidebar();
	if (!mobile) return null;
	return (
		<>
			<Button type="button" variant="ghost" size="icon" data-mobile-menu onClick={toggle} aria-label={t("navigation.openMenu")} aria-expanded={mobileOpen} className={clsx("flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-fg-secondary hover:bg-canvas-hover hover:text-fg md:hidden", className)}>
				<Menu size={20} />
			</Button>
			<Link href="/inbox" aria-label={t("navigation.inbox")} className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-md hover:bg-canvas-hover md:hidden">
				<img src={branding.iconUrl} height={28} width={28} alt="" />
			</Link>
		</>
	);
}

// Phone top bar for pages without a header of their own: menu button, then the page title.
export function MobileTopBar({ title }: { title?: string }) {
	return (
		<div className="flex h-16 shrink-0 items-center gap-2 border-b border-line bg-canvas pl-2 md:hidden">
			<MobileMenuButton />
			{title && <p aria-hidden="true" className="min-w-0 max-w-[40vw] truncate text-base font-medium text-fg">{title}</p>}
		</div>
	);
}
