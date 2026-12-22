"use client";

import { createContext, useContext } from "react";

export type SettingsModalContextValue = {
	mailboxesBase: string;
	mailboxId?: string;
	matchingSettingIds?: ReadonlySet<string> | null;
};

/** Set while a page renders inside the settings modal, where the route pathname and params do not apply. */
export const SettingsModalContext = createContext<SettingsModalContextValue | null>(null);

export function useSettingsModal() {
	return useContext(SettingsModalContext);
}

/** Returns true when no settings search filter is active, or when the given setting ID matches. */
export function useIsSettingVisible(id: string): boolean {
	const context = useContext(SettingsModalContext);
	if (!context?.matchingSettingIds) return true;
	return context.matchingSettingIds.has(id);
}
