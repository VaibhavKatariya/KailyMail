"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useLanguage } from "@/components/language-provider";
import { PageLoadingContext } from "@/components/page-loading";
import { RouteLoadingBar } from "@/components/route-loading-bar";
import { RouteSkeleton } from "@/components/route-skeleton";
import { zLayer } from "@/design-system";
import { cn } from "@/lib/utils";
import type { LoadingTransitionProps } from "./loading-transition-types";

const MINIMUM_LOADING_TIME = 600;
const COMPLETION_TIME = 220;
// Loads often start in waves, so they must stay finished this long before the splash fills the bar.
const SETTLE_TIME = 200;
const MAXIMUM_DATA_WAIT = 10_000;
let hasShownInitialLoadingTransition = false;

// The splash is for entering the app: the home page, sign-in, a typed URL, a bookmark or another site. A full page load
// whose referrer is another page of this app (a "View on calendar" link in an email) is not an entry.
const ENTRY_PATHS = ["/", "/login", "/setup"];

function arrivedFromInsideApp(): boolean {
	try {
		if (!document.referrer) return false;
		const referrer = new URL(document.referrer);
		return referrer.origin === window.location.origin && !ENTRY_PATHS.includes(referrer.pathname);
	} catch { return false; }
}

function splashAlreadySeen(): boolean {
	return hasShownInitialLoadingTransition || arrivedFromInsideApp();
}

// Runs while the server HTML is parsed, before first paint and before hydration, so an in-app full page load never
// flashes the splash.
const SPLASH_GUARD_SCRIPT = `try{var r=document.referrer;if(r){var u=new URL(r);if(u.origin===location.origin&&${JSON.stringify(ENTRY_PATHS)}.indexOf(u.pathname)<0)document.documentElement.setAttribute("data-splash-seen","")}}catch(e){}`;
const SPLASH_GUARD_STYLE = "html[data-splash-seen] .splash-overlay{display:none!important}";

function rememberSplashSeen() {
	hasShownInitialLoadingTransition = true;
}

export function LoadingTransition({ children, ready }: LoadingTransitionProps) {
	const { t } = useLanguage();
	// Always true on the server and first render so hydration matches; corrected before paint below.
	const [showInitialLoader, setShowInitialLoader] = useState(true);
	const [startedAt] = useState(() => Date.now());
	const [progress, setProgress] = useState(8);
	const [loaderVisible, setLoaderVisible] = useState(showInitialLoader);
	const [contentVisible, setContentVisible] = useState(!showInitialLoader);
	const [initialLoadComplete, setInitialLoadComplete] = useState(!showInitialLoader);
	const [pageMounted, setPageMounted] = useState(false);
	const [pendingLoads, setPendingLoads] = useState(0);
	const [dataWaitExpired, setDataWaitExpired] = useState(false);
	const [visibleLoads, setVisibleLoads] = useState(0);
	const loadingIds = useRef(new Set<string>());
	const visibleIds = useRef(new Set<string>());
	const fetchingQueries = useIsFetching();

	const reportLoading = useCallback((id: string, loading: boolean, silent = false) => {
		if (loading) loadingIds.current.add(id);
		else loadingIds.current.delete(id);
		if (loading && !silent) visibleIds.current.add(id);
		else visibleIds.current.delete(id);
		setPendingLoads(loadingIds.current.size);
		setVisibleLoads(visibleIds.current.size);
	}, []);
	const loadingContext = useMemo(() => ({ reportLoading }), [reportLoading]);
	useLayoutEffect(() => {
		if (!splashAlreadySeen()) return;
		// eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is only readable on the client, and this must apply before first paint
		setShowInitialLoader(false);
		setLoaderVisible(false);
		setContentVisible(true);
		setInitialLoadComplete(true);
	}, []);
	const canComplete = ready && pageMounted && (dataWaitExpired || (pendingLoads === 0 && fetchingQueries === 0));

	useEffect(() => {
		if (canComplete) return;
		const timer = window.setInterval(() => {
			// Quick to about 92%, then a slow creep toward 99%. Never moves backwards.
			setProgress((current) => current >= 99 ? current : current + Math.max((92 - current) * 0.08, (99 - current) * 0.004));
		}, 90);
		return () => window.clearInterval(timer);
	}, [canComplete]);

	useEffect(() => {
		if (!ready) return;
		const timer = window.setTimeout(() => setPageMounted(true), 50);
		return () => window.clearTimeout(timer);
	}, [ready]);

	useEffect(() => {
		if (!ready) return;
		const timer = window.setTimeout(() => setDataWaitExpired(true), MAXIMUM_DATA_WAIT);
		return () => window.clearTimeout(timer);
	}, [ready]);

	useEffect(() => {
		if (!canComplete) return;
		const remaining = showInitialLoader
			? Math.max(SETTLE_TIME, MINIMUM_LOADING_TIME - (Date.now() - startedAt))
			: 0;
		const completeTimer = window.setTimeout(() => setProgress(100), remaining);
		const revealTimer = window.setTimeout(() => {
			if (showInitialLoader) {
				rememberSplashSeen();
				setLoaderVisible(false);
				setContentVisible(true);
			}
			setInitialLoadComplete(true);
		}, remaining + COMPLETION_TIME);
		return () => {
			window.clearTimeout(completeTimer);
			window.clearTimeout(revealTimer);
		};
	}, [canComplete, showInitialLoader, startedAt]);

	const showTopLoadingBar = initialLoadComplete && (!ready || visibleLoads > 0);

	return (
		<PageLoadingContext.Provider value={loadingContext}>
			<div className="relative min-h-dvh bg-canvas">
				<style dangerouslySetInnerHTML={{ __html: SPLASH_GUARD_STYLE }} />
				<script dangerouslySetInnerHTML={{ __html: SPLASH_GUARD_SCRIPT }} suppressHydrationWarning />
				{showTopLoadingBar && <RouteLoadingBar />}
				{!ready && !showInitialLoader && <div aria-hidden="true"><RouteSkeleton /></div>}
				{ready && (
					<div
						className={`min-h-dvh transition-opacity duration-300 ${contentVisible ? "opacity-100" : "opacity-0"}`}
					>
						{children}
					</div>
				)}
				<div
					role="status"
					className={cn(
						"splash-overlay fixed inset-0 flex items-center justify-center bg-canvas transition-opacity duration-300",
						zLayer.tooltip,
						loaderVisible ? "opacity-100" : "pointer-events-none opacity-0",
					)}
				>
					<span className="sr-only">{loaderVisible ? t("nav.loading") : ""}</span>
					<div aria-hidden="true" className="flex w-64 flex-col items-center gap-6">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							viewBox="0 0 1000 1000"
							className="h-24 w-24 text-fg"
						>
							<g className="splash-logo-wrap">
								<path
									fill="currentColor"
									d="M 205 468 C 208 426, 232 422, 265 440 L 462 548 C 492 565, 518 565, 548 546 L 725 432 C 760 408, 790 412, 795 458 C 800 508, 800 595, 792 652 C 783 715, 752 745, 688 748 L 312 748 C 248 745, 217 715, 208 652 C 200 595, 200 518, 205 468 Z"
								/>
								<path
									className="splash-logo-flap"
									fill="currentColor"
									d="M 240 380 C 238 345, 275 315, 330 302 C 430 278, 555 253, 645 245 C 715 240, 758 272, 762 332 C 765 370, 738 402, 695 430 L 542 522 C 518 536, 495 536, 468 522 L 272 418 C 250 406, 240 395, 240 380 Z"
								/>
							</g>
						</svg>
						<div className="w-full">
							<div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
								<div
									className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
									style={{ width: `${progress}%` }}
								/>
							</div>
						</div>
					</div>
				</div>
			</div>
		</PageLoadingContext.Provider>
	);
}
