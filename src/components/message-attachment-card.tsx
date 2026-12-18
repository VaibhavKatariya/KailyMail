"use client";

import { ArrowDownToLine, Play } from "@/components/icons";
import { formatAttachmentSize } from "@/app/(dashboard)/inbox/[messageId]/utils";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import type { MessageAttachmentCardProps } from "./message-attachment-card-types";
import { getAttachmentFileUrl } from "./message-attachment-viewer-utils";
import { getAttachmentVisual } from "./message-attachment-card-utils";

export function MessageAttachmentCard({
	attachment,
	messageId,
	onPreview,
}: MessageAttachmentCardProps) {
	const { t } = useLanguage();
	const visual = getAttachmentVisual(attachment);
	const Icon = visual.icon;
	const previewUrl = getAttachmentFileUrl(messageId, attachment.id, "preview");

	return (
		<Button
			type="button"
			variant="ghost"
			onClick={() => onPreview(attachment)}
			className="group flex h-auto w-full items-center justify-start gap-3 rounded-xl border border-line bg-surface p-2.5 text-left font-normal whitespace-normal transition-colors hover:border-line-strong hover:bg-canvas-hover"
		>
			{visual.thumbnail === "image" && (
				<img
					src={previewUrl}
					alt=""
					loading="lazy"
					className="h-14 w-14 shrink-0 rounded-md bg-surface-subtle object-cover"
				/>
			)}
			{visual.thumbnail === "video" && (
				<span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-primary">
					<video
						src={previewUrl}
						muted
						preload="metadata"
						playsInline
						className="h-full w-full object-cover"
					/>
					<span className="absolute inset-0 flex items-center justify-center bg-black/25">
						<Play className="h-5 w-5 fill-on-fill text-on-fill" />
					</span>
				</span>
			)}
			{visual.thumbnail === null && (
				<span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-md ${visual.iconClassName}`}>
					<Icon className="h-6 w-6" />
				</span>
			)}
			<span className="min-w-0 flex-1 text-left">
				<span className="block truncate text-sm font-medium text-fg">
					{attachment.filename}
				</span>
				<span className="mt-0.5 block truncate text-xs text-fg-muted">
					{t(visual.labelKey)} · {formatAttachmentSize(attachment.size)}
				</span>
			</span>
			<ArrowDownToLine className="h-4 w-4 shrink-0 text-fg-muted transition-colors group-hover:text-fg" />
		</Button>
	);
}
