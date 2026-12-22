"use client";

import { SectionHeading } from "@/design-system";
import { cn } from "@/lib/utils";
import { useSettingsModal } from "./settings-modal-context";

/** Keeps a heading at the top of the settings modal, fading into its background. Undefined outside the modal. */
export function useSettingsHeaderClass() {
	return useSettingsModal() ? "sticky top-0 z-10 bg-linear-to-b from-canvas from-75% to-transparent py-4" : undefined;
}

export function SettingsPageHeader({ title, className }: { title: string; className?: string }) {
	const headerClass = useSettingsHeaderClass();
	return (
		<header className={cn("flex items-center gap-4", headerClass ?? "py-4", className)}>
			<nav aria-label="Breadcrumb" className="mr-auto flex min-w-0 items-center gap-2">
				<h1 className="truncate text-xl font-semibold text-fg">{title}</h1>
			</nav>
		</header>
	);
}

export function SettingsHeading({ title, description, className }: { title: string; description?: string; className?: string }) {
	return <SectionHeading title={title} description={description} level={3} className={cn("px-1", className)} />;
}
