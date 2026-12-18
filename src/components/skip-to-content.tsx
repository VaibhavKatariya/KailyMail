"use client";

import { useLanguage } from "@/components/language-provider";
import { zLayer } from "@/design-system";
import { cn } from "@/lib/utils";

export function SkipToContent() {
	const { t } = useLanguage();
	return (
		<a
			href="#main-content"
			className={cn(
				"sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:rounded-md focus:border focus:border-line focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-fg focus:shadow-floating focus:ring-2 focus:ring-focus/40",
				zLayer.tooltip,
			)}
		>
			{t("a11y.skipToContent")}
		</a>
	);
}
