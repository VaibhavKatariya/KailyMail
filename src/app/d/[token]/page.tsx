"use client";

import { use, useEffect, useState } from "react";
import { ChevronRight, Download } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, Panel } from "@/design-system";
import { formatDriveSize } from "@/lib/drive/utils";
import { DrivePreviewBody } from "@/app/(drive)/drive-preview";
import { driveIconFor, publicContentUrl, sortDriveItems } from "@/app/(drive)/drive-utils";
import type { PublicDriveItem, PublicDriveListing } from "./types";

export default function PublicDrivePage({ params }: { params: Promise<{ token: string }> }) {
	const { token } = use(params);
	const { t } = useLanguage();
	const [itemId, setItemId] = useState<string | null>(null);
	const [data, setData] = useState<PublicDriveListing | null>(null);
	const [missing, setMissing] = useState(false);

	useEffect(() => {
		let active = true;
		const search = itemId ? `?item=${encodeURIComponent(itemId)}` : "";
		void fetch(`/api/drive/public/${encodeURIComponent(token)}${search}`)
			.then(async (response) => {
				if (!response.ok) throw new Error();
				return response.json() as Promise<PublicDriveListing>;
			})
			.then((listing) => { if (active) { setData(listing); setMissing(false); } })
			.catch(() => { if (active) setMissing(true); });
		return () => { active = false; };
	}, [token, itemId]);

	if (missing) return <main className="safe-area flex min-h-dvh items-center justify-center bg-canvas text-center text-fg-muted"><p className="p-6">{t("drive.publicNotFound")}</p></main>;
	if (!data) return <main className="safe-area min-h-dvh bg-canvas" aria-busy="true" />;
	const { item, items, path } = data;
	const isFile = item.kind === "file";

	return (
		<main className="mx-auto flex min-h-dvh max-w-5xl flex-col bg-canvas p-4 md:p-8 pt-[max(1rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] md:pt-[max(2rem,env(safe-area-inset-top))] md:pr-[max(2rem,env(safe-area-inset-right))] md:pb-[max(2rem,env(safe-area-inset-bottom))] md:pl-[max(2rem,env(safe-area-inset-left))]">
			<nav className="mb-4 flex flex-wrap items-center gap-1 text-lg font-medium text-fg">
				{path.map((crumb, index) => (
					<span key={crumb.id} className="flex items-center gap-1">
						{index > 0 && <ChevronRight size={16} className="text-fg-muted" />}
						{index === path.length - 1 ? <h1 className="px-2 py-1 font-semibold tracking-tight">{crumb.name}</h1> : <Button type="button" variant="ghost" size="sm" onClick={() => setItemId(crumb.id)} className="h-auto px-2 py-1 text-lg font-medium text-fg-body hover:text-fg">{crumb.name}</Button>}
					</span>
				))}
				{isFile && <Button asChild size="sm" className="ml-auto"><a href={publicContentUrl(token, item.id, true)}><Download size={16} />{t("drive.download")}</a></Button>}
			</nav>
			{isFile ? (
				<Panel radius="xl" padding="none" className="min-h-[70vh] flex-1 overflow-hidden p-3"><DrivePreviewBody src={publicContentUrl(token, item.id)} downloadHref={publicContentUrl(token, item.id, true)} contentType={item.contentType} name={item.name} /></Panel>
			) : (
				<Panel radius="xl" padding="none" className="divide-y divide-line-subtle overflow-hidden p-2">
					{items.length === 0 ? <p className="p-10 text-center text-sm text-fg-muted">{t("drive.empty")}</p> : sortDriveItems(items, "name", true).map((entry) => <PublicRow key={entry.id} entry={entry} token={token} onOpen={setItemId} />)}
				</Panel>
			)}
		</main>
	);
}

function PublicRow({ entry, token, onOpen }: { entry: PublicDriveItem; token: string; onOpen: (id: string) => void }) {
	const { Icon, className } = driveIconFor(entry);
	return (
		<div className="flex items-center gap-4 rounded-md px-3 text-sm transition-colors hover:bg-surface-subtle">
			<Button type="button" variant="ghost" size="icon" onClick={() => onOpen(entry.id)} className="flex h-auto min-w-0 flex-1 items-center justify-start gap-4 rounded-none py-3 text-left font-normal hover:bg-transparent">
				<Icon size={16} className={className} fill={entry.kind === "folder" ? "currentColor" : "none"} />
				<span className="truncate text-fg">{entry.name}</span>
			</Button>
			{entry.kind === "file" && <span className="hidden shrink-0 tabular-nums text-fg-muted sm:block">{formatDriveSize(entry.size)}</span>}
			{entry.kind === "file" && <Button asChild variant="round" size="round" className="shrink-0"><a href={publicContentUrl(token, entry.id, true)} aria-label={entry.name}><Download size={16} /></a></Button>}
		</div>
	);
}
