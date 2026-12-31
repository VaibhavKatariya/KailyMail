"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Settings } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, Dialog, DialogContent, DialogTitle } from "@/design-system";
import { useCurrentUser } from "@/hooks/use-current-user";
import { SettingsModalContext } from "./settings-modal-context";
import { getSettingsHref, parseSettingsParam, SETTINGS_PARAM, type SettingsSection } from "./settings-modal-utils";
import { SettingsNav } from "./settings-nav";
import { searchSettings, type SettingsSearchItem } from "./settings-search-utils";

const LOADERS: Record<SettingsSection, () => Promise<{ default: ComponentType }>> = {
	"appearance": () => import("@/app/(settings)/settings/appearance/page"),
	"account": () => import("@/app/(settings)/settings/account/page"),
	"inbox": () => import("@/app/(settings)/settings/inbox/page"),
	"notifications": () => import("@/app/(settings)/settings/notifications/page"),
	"security": () => import("@/app/(settings)/settings/security/page"),
	"api-keys": () => import("@/app/(settings)/settings/api-keys/page"),
	"app-passwords": () => import("@/app/(settings)/settings/app-passwords/page"),
	"mcp-credentials": () => import("@/app/(settings)/settings/mcp-credentials/page"),
	"devices": () => import("@/app/(settings)/settings/devices/page"),
	"rules": () => import("@/app/(settings)/settings/rules/page"),
	"mailboxes": () => import("@/app/(admin)/mailboxes/page"),
	"import-export": () => import("@/app/(settings)/settings/import-export/page"),
	"import": () => import("@/app/(settings)/settings/import-export/page"),
	"export": () => import("@/app/(settings)/settings/import-export/page"),
};
const loadMailboxPage = () => import("@/app/(admin)/mailboxes/[id]/page");

const PAGES = Object.fromEntries(
	Object.entries(LOADERS).map(([section, load]) => [section, lazy(load)]),
) as unknown as Record<SettingsSection, ComponentType>;
const MailboxPage = lazy(loadMailboxPage);

/** Fetches the page code after the inbox is up, so opening settings does not wait on the network. */
function preloadPages() {
	for (const load of [...Object.values(LOADERS), loadMailboxPage]) void load().catch(() => undefined);
}

/** Header button plus the settings modal, opened by the `?settings=` query parameter. */
export function SettingsModal() {
	const { t } = useLanguage();
	const user = useCurrentUser();
	const canManageMailboxes = user?.canManageMailboxes === true;
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const search = searchParams.toString();
	const value = searchParams.get(SETTINGS_PARAM);
	const open = value !== null;
	const { section, mailboxId } = parseSettingsParam(value ?? "");
	const [searchQuery, setSearchQuery] = useState("");
	const [selectedResult, setSelectedResult] = useState<SettingsSearchItem | null>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const searchInputRef = useRef<HTMLInputElement>(null);
	const isSearching = searchQuery.trim().length > 0;
	const searchResults = useMemo(
		() => (isSearching ? searchSettings(searchQuery, t, canManageMailboxes) : []),
		[isSearching, searchQuery, t, canManageMailboxes],
	);
	const activeResult = useMemo(() => {
		if (!isSearching || searchResults.length === 0) return null;
		if (selectedResult && searchResults.some((item) => item.id === selectedResult.id && item.section === selectedResult.section)) {
			return selectedResult;
		}
		return searchResults[0];
	}, [isSearching, searchResults, selectedResult]);
	const displayedSection = isSearching ? (activeResult?.section ?? section) : section;
	const matchingSettingIds = useMemo(() => {
		if (!isSearching || !activeResult) return null;
		return new Set(
			searchResults
				.filter((item) => item.section === displayedSection)
				.map((item) => item.id),
		);
	}, [isSearching, activeResult, searchResults, displayedSection]);
	const Page = PAGES[displayedSection];
	const label = t("account.settings");

	function handleQueryChange(next: string) {
		setSearchQuery(next);
		if (!next.trim()) setSelectedResult(null);
	}

	function handleSelectResult(item: SettingsSearchItem) {
		setSelectedResult(item);
		window.requestAnimationFrame(() => {
			const container = contentRef.current;
			const target = container?.querySelector(`#${CSS.escape(item.id)}`);
			if (target instanceof HTMLElement) {
				target.scrollIntoView({ block: "start", behavior: "smooth" });
			}
		});
	}

	useEffect(() => {
		if (!open) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
			const target = event.target as HTMLElement | null;
			if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
			event.preventDefault();
			searchInputRef.current?.focus();
			searchInputRef.current?.select();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [open]);

	useEffect(() => {
		// Safari has no requestIdleCallback.
		if (typeof window.requestIdleCallback !== "function") {
			const timer = window.setTimeout(preloadPages, 2_000);
			return () => window.clearTimeout(timer);
		}
		const handle = window.requestIdleCallback(preloadPages);
		return () => window.cancelIdleCallback(handle);
	}, []);

	return (
		<>
			<Button type="button" variant="ghost" size="sm" data-settings-trigger="" onClick={() => router.push(getSettingsHref(pathname, search, "appearance"), { scroll: false })} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open}>
				<Settings className="h-5 w-5" />
			</Button>
			<Dialog open={open} onOpenChange={(next) => {
				if (!next) {
					setSearchQuery("");
					setSelectedResult(null);
					router.replace(getSettingsHref(pathname, search, null), { scroll: false });
				}
			}}>
				<DialogContent
					aria-describedby={undefined}
					onOpenAutoFocus={(event) => {
						event.preventDefault();
						contentRef.current?.focus();
					}}
					className="flex h-5/6 w-11/12 max-w-5xl flex-col overflow-hidden bg-canvas p-0"
				>
					<DialogTitle className="sr-only">{label}</DialogTitle>
					<div className="flex min-h-0 flex-1 flex-col md:flex-row">
						<SettingsNav
							section={displayedSection}
							getHref={(next) => getSettingsHref(pathname, search, next)}
							query={searchQuery}
							onQueryChange={handleQueryChange}
							searchResults={searchResults}
							selectedResultId={activeResult?.id ?? null}
							onSelectResult={handleSelectResult}
							searchInputRef={searchInputRef}
						/>
						<div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
							<div
								ref={contentRef}
								key={isSearching ? `search:${displayedSection}` : value}
								tabIndex={-1}
								data-settings-content=""
								className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 focus:outline-none md:px-6"
							>
								<div className="mx-auto flex min-h-full w-full max-w-3xl flex-col">
									{isSearching && searchResults.length === 0 ? (
										<div className="flex flex-1 items-center justify-center py-16 text-sm text-fg-muted">
											{t("settings.nav.noResults")}
										</div>
									) : (
										<SettingsModalContext.Provider value={{ mailboxesBase: getSettingsHref(pathname, search, "mailboxes"), mailboxId: isSearching ? undefined : mailboxId, matchingSettingIds }}>
											<Suspense fallback={null}>{!isSearching && mailboxId ? <MailboxPage /> : <Page />}</Suspense>
										</SettingsModalContext.Provider>
									)}
								</div>
							</div>
						</div>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
