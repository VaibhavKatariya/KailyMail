"use client";

import type { ReactNode } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from "@/design-system";
import { cn } from "@/lib/utils";

export const messageActionMenuItemClass =
	"flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-fg-body outline-none data-[disabled]:cursor-not-allowed data-[disabled]:text-fg-subtle data-[highlighted]:bg-surface-muted data-[highlighted]:text-fg";

type MessageActionMenuProps = {
	/** Tooltip and accessible name for the trigger. */
	label: string;
	trigger: ReactNode;
	children: ReactNode;
	/** Extra classes for the portaled panel, never for positioning it. */
	className?: string;
};

/**
 * The overflow menu for message actions. Radix portals it to the body and
 * keeps it inside the viewport, so a trigger near the left edge opens to the
 * right instead of off-screen, and a long list scrolls instead of running
 * below the screen.
 */
export function MessageActionMenu({ label, trigger, children, className }: MessageActionMenuProps) {
	return (
		<DropdownMenu>
			<Tooltip label={label}>
				<DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
			</Tooltip>
			<DropdownMenuContent
				variant="raised"
				align="end"
				sideOffset={6}
				className={cn("w-56 p-2 text-sm", className)}
			>
				{children}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

type MessageActionMenuItemProps = {
	icon: ReactNode;
	children: ReactNode;
	onSelect: () => void;
	disabled?: boolean;
	destructive?: boolean;
};

export function MessageActionMenuItem({ icon, children, onSelect, disabled, destructive }: MessageActionMenuItemProps) {
	return (
		<DropdownMenuItem
			icon={icon}
			disabled={disabled}
			destructive={destructive}
			onSelect={onSelect}
		>
			{children}
		</DropdownMenuItem>
	);
}

export function MessageActionMenuSeparator() {
	return <DropdownMenuSeparator />;
}

export function MessageActionMenuLabel({ children }: { children: ReactNode }) {
	return <DropdownMenuLabel className="mt-1">{children}</DropdownMenuLabel>;
}
