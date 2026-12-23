"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "@/components/icons";
import * as React from "react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/language-provider";
import { zLayer } from "../tokens";

/**
 * Modal root (Radix).
 *
 * @example
 * <Dialog open={open} onOpenChange={setOpen}><DialogContent>…</DialogContent></Dialog>
 */
export const Dialog = DialogPrimitive.Root;
/**
 * Element that opens a Dialog.
 *
 * @example
 * <DialogTrigger asChild><Button>Open</Button></DialogTrigger>
 */
export const DialogTrigger = DialogPrimitive.Trigger;
/**
 * Element that closes a Dialog.
 *
 * @example
 * <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
 */
export const DialogClose = DialogPrimitive.Close;

/**
 * Centred modal panel with overlay and close button.
 *
 * @example
 * <DialogContent className="sm:max-w-[440px]">…</DialogContent>
 */
export function DialogContent({
	className,
	children,
	closeLabel,
	overlayClassName,
	closeClassName,
	showCloseButton = true,
	...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { closeLabel?: string; overlayClassName?: string; closeClassName?: string; showCloseButton?: boolean }) {
	const { t } = useLanguage();
	return (
		<DialogPrimitive.Portal>
			<DialogPrimitive.Overlay className={cn("dialog-overlay fixed inset-0 bg-black/35", zLayer.menuRaised, overlayClassName)} />
			<DialogPrimitive.Content
				className={cn(
					"dialog-content fixed left-1/2 top-1/2 max-h-[calc(100dvh-2rem)] w-[min(520px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-6 text-fg shadow-floating",
					zLayer.menuRaised,
					className,
				)}
				{...props}
			>
				{children}
				{showCloseButton && <DialogPrimitive.Close className={cn("absolute right-4 top-4 rounded-md p-1 text-fg-muted hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/20", closeClassName)}>
					<X className="h-4 w-4" />
					<span className="sr-only">{closeLabel ?? t("navigation.close")}</span>
				</DialogPrimitive.Close>}
			</DialogPrimitive.Content>
		</DialogPrimitive.Portal>
	);
}

/**
 * Title area of a dialog.
 *
 * @example
 * <DialogHeader><DialogTitle>New template</DialogTitle></DialogHeader>
 */
export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
	return <div className={cn("mb-5 space-y-1.5", className)} {...props} />;
}

/**
 * Required accessible dialog name.
 *
 * @example
 * <DialogTitle>New template</DialogTitle>
 */
export function DialogTitle({
	className,
	...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>) {
	return <DialogPrimitive.Title className={cn("text-lg font-semibold tracking-tight text-fg", className)} {...props} />;
}

/**
 * Muted text under a DialogTitle.
 *
 * @example
 * <DialogDescription>Original message source.</DialogDescription>
 */
export function DialogDescription({
	className,
	...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>) {
	return <DialogPrimitive.Description className={cn("text-sm text-fg-muted", className)} {...props} />;
}
