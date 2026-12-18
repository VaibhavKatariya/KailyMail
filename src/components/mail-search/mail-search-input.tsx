"use client";

import { useEffect, useState } from "react";
import { X } from "@/components/icons";
import { Button } from "@/design-system";
import { useLanguage } from "@/components/language-provider";
import { HeaderSearch } from "@/components/header-search";
import { useMailSearch } from "./mail-search-context";
import { useShortcuts } from "@/components/shortcuts";

const SEARCH_DEBOUNCE_MS = 250;

export function MailSearchInput({ mobileEnd }: { mobileEnd?: boolean }) {
	const { t } = useLanguage();
	const { query, setQuery } = useMailSearch();
	const [input, setInput] = useState(query);
	const { openCommandPalette, shortcutsEnabled, shortcutsPreferenceLoading } = useShortcuts();
	const showShortcutHints = shortcutsEnabled && !shortcutsPreferenceLoading;

	useEffect(() => {
		const delay = input.trim() ? SEARCH_DEBOUNCE_MS : 0;
		const timer = window.setTimeout(() => setQuery(input.trim() ? input : ""), delay);
		return () => window.clearTimeout(timer);
	}, [input, setQuery]);

	return (
		<HeaderSearch
			value={input}
			onChange={setInput}
			label={t("search.mail")}
			mobileEnd={mobileEnd}
			placeholder={showShortcutHints ? t("search.mailHint") : t("search.mail")}
			inputProps={{ "data-mail-search-input": "" }}
			trailing={input ? (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => {
						setInput("");
						setQuery("");
					}}
					className="h-6 w-6 rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
					aria-label={t("search.clear")}
				>
					<X className="h-4 w-4" />
				</Button>
			) : showShortcutHints ? (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					onClick={openCommandPalette}
					className="hidden sm:inline-flex items-center gap-1 rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-xs font-medium text-fg-muted hover:bg-surface-muted hover:text-fg"
					title={t("search.openPalette")}
				>
					⌘K
				</Button>
			) : null}
		/>
	);
}
