"use client";

import packageJson from "../../package.json";
import { Keyboard } from "@/components/icons";
import { Button } from "@/design-system";
import { cn } from "@/lib/utils";
import { useLanguage } from "./language-provider";
import { useShortcuts } from "./shortcuts";
import { useSidebar } from "./sidebar-state";

export function SidebarFooter() {
	const { t } = useLanguage();
	const { minimal } = useSidebar();
	const { openHelpModal, shortcutsEnabled, shortcutsPreferenceLoading } = useShortcuts();
	if (minimal) return null;

	return (
		<div className="flex flex-col gap-2 px-3 pt-3">
			{shortcutsEnabled && !shortcutsPreferenceLoading && (
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={openHelpModal}
					className="w-full justify-between px-2.5 text-xs font-normal text-fg-muted hover:bg-surface-strong hover:text-fg"
				>
					<span className="flex items-center gap-1.5">
						<Keyboard className="h-3.5 w-3.5 text-fg-subtle" />
						{t("navigation.shortcuts")}
					</span>
					<kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-xs text-fg-muted">
						?
					</kbd>
				</Button>
			)}
			<AppAttribution />
		</div>
	);
}

/** KailyMail version and AGPL-3.0 §5/§13 derivative notice, shared by the mail and Drive sidebars. */
export function AppAttribution({ className = "px-1" }: { className?: string }) {
	return (
		<p className={cn(className, "text-xs leading-snug text-fg-muted")}>
			KailyMail v{packageJson.version}
		</p>
	);
}
