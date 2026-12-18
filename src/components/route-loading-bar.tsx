"use client";

import { useLanguage } from "@/components/language-provider";
import { zLayer } from "@/design-system";
import { cn } from "@/lib/utils";

export function RouteLoadingBar() {
	const { t } = useLanguage();
	return (
		<div className={cn("fixed inset-x-0 top-0 h-1 overflow-hidden bg-surface-muted", zLayer.menuRaised)} role="progressbar" aria-label={t("nav.loadingPage")}>
			<div className="route-loading-bar h-full w-2/5 bg-primary" />
		</div>
	);
}
