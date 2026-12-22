"use client";

import { createContext, useContext } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight } from "@/components/icons";
import { cn } from "@/lib/utils";
import { zLayer } from "../tokens";
import type {
	DropdownMenuCheckboxItemProps,
	DropdownMenuContentProps,
	DropdownMenuHighlight,
	DropdownMenuItemLayout,
	DropdownMenuItemProps,
	DropdownMenuLabelProps,
	DropdownMenuSeparatorProps,
	DropdownMenuSubContentProps,
	DropdownMenuSubTriggerProps,
} from "./types";

const MenuAppearance = createContext<{ itemLayout: DropdownMenuItemLayout; highlight: DropdownMenuHighlight }>({
	itemLayout: "default",
	highlight: "accent",
});

const highlightedItemClasses: Record<DropdownMenuHighlight, string> = {
	accent: "[&_[role^=menuitem][data-highlighted]]:bg-accent-tint [&_[role^=menuitem][data-highlighted]]:text-accent-strong",
	neutral: "[&_[role^=menuitem][data-highlighted]]:bg-surface-muted [&_[role^=menuitem][data-highlighted]]:text-fg",
};

const compactClass = "min-w-44 rounded-lg p-1 text-xs [&_[role^=menuitem]]:gap-2 [&_[role^=menuitem]]:px-2 [&_[role^=menuitem]]:py-1.5 [&_[role^=menuitem]]:text-xs [&_[role^=menuitem]]:leading-4";
const compactSelectionClass = "[&_[role=menuitemcheckbox][data-state=checked]]:bg-accent-tint [&_[role=menuitemcheckbox][data-state=checked]]:text-accent-strong";
const checkLayoutClass = "[&_[data-menu-check]]:flex";

const contentVariants = {
	default: cn(zLayer.menu, "min-w-56 rounded-lg border border-line bg-surface p-1 text-sm text-fg shadow-floating"),
	raised: cn(zLayer.menuTop, "min-w-52 rounded-xl border border-line bg-surface p-1.5 text-fg shadow-floating"),
} as const;

// Long menus scroll inside the viewport instead of running off screen.
const scrollClass = "max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto";

const itemClass =
	"flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-fg-body outline-none data-[disabled]:cursor-not-allowed data-[disabled]:text-fg-subtle data-[highlighted]:bg-surface-muted data-[highlighted]:text-fg";

function ItemIcon({ children }: { children: React.ReactNode }) {
	return <span className="flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true">{children}</span>;
}

/**
 * Menu root (Radix).
 *
 * @example
 * <DropdownMenu><DropdownMenuTrigger asChild><Button>More</Button></DropdownMenuTrigger><DropdownMenuContent>…</DropdownMenuContent></DropdownMenu>
 */
export const DropdownMenu = Menu.Root;

/**
 * Element that opens the menu.
 *
 * @example
 * <DropdownMenuTrigger asChild><IconButton aria-label="More">…</IconButton></DropdownMenuTrigger>
 */
export const DropdownMenuTrigger = Menu.Trigger;

/**
 * Portaled menu panel. `raised` sits above dialogs and sheets.
 *
 * @example
 * <DropdownMenuContent variant="raised" align="start">…</DropdownMenuContent>
 */
export function DropdownMenuContent({ variant = "default", density, itemLayout = "default", highlight = "accent", align = "end", sideOffset = density === "compact" ? 3 : 6, className, ...props }: DropdownMenuContentProps) {
	return (
		<MenuAppearance.Provider value={{ itemLayout, highlight }}>
			<Menu.Portal>
				<Menu.Content
					align={align}
					sideOffset={sideOffset}
					collisionPadding={8}
					className={cn(
						contentVariants[variant],
						scrollClass,
						density === "compact" && [compactClass, highlightedItemClasses[highlight]],
						density === "compact" && itemLayout === "default" && compactSelectionClass,
						itemLayout === "check" && checkLayoutClass,
						className,
					)}
					{...props}
				/>
			</Menu.Portal>
		</MenuAppearance.Provider>
	);
}

/**
 * One menu action. `icon` sits in a fixed slot before the label.
 *
 * @example
 * <DropdownMenuItem icon={<Trash2 className="h-4 w-4" />} destructive onSelect={onDelete}>Delete</DropdownMenuItem>
 */
export function DropdownMenuItem({ destructive = false, icon, inset = true, className, children, ...props }: DropdownMenuItemProps) {
	const { itemLayout } = useContext(MenuAppearance);
	const showLeadingCheck = itemLayout === "check" && inset;
	const content = icon ? (
		<>
			<ItemIcon>{icon}</ItemIcon>
			<span className="min-w-0 flex-1">{children}</span>
		</>
	) : children;
	return (
		<Menu.Item className={cn(itemClass, destructive && "text-danger data-[highlighted]:bg-danger-tint", !inset && "p-0", className)} {...props}>
			{showLeadingCheck ? (
				<>
					<span data-menu-check className="hidden h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true" />
					{content}
				</>
			) : content}
		</Menu.Item>
	);
}

/**
 * Menu action that toggles, with a check mark when on.
 *
 * @example
 * <DropdownMenuCheckboxItem checked={on} onCheckedChange={setOn}>Show images</DropdownMenuCheckboxItem>
 */
export function DropdownMenuCheckboxItem({ icon, className, children, ...props }: DropdownMenuCheckboxItemProps) {
	const { itemLayout } = useContext(MenuAppearance);
	if (itemLayout === "check") {
		return (
			<Menu.CheckboxItem className={cn(itemClass, className)} {...props}>
				<ItemIcon>
					<Menu.ItemIndicator><Check className="h-4 w-4" /></Menu.ItemIndicator>
				</ItemIcon>
				{icon && <ItemIcon>{icon}</ItemIcon>}
				<span className="min-w-0 flex-1">{children}</span>
			</Menu.CheckboxItem>
		);
	}
	return (
		<Menu.CheckboxItem className={cn(itemClass, className)} {...props}>
			{icon ? (
				<>
					<ItemIcon>{icon}</ItemIcon>
					<span className="min-w-0 flex-1">{children}</span>
					<ItemIcon>
						<Menu.ItemIndicator><Check className="h-4 w-4" /></Menu.ItemIndicator>
					</ItemIcon>
				</>
			) : (
				<>
					<ItemIcon>
						<Menu.ItemIndicator><Check className="h-4 w-4" /></Menu.ItemIndicator>
					</ItemIcon>
					<span className="min-w-0 flex-1">{children}</span>
				</>
			)}
		</Menu.CheckboxItem>
	);
}

/**
 * Heading for a group of items.
 *
 * @example
 * <DropdownMenuLabel>Move to</DropdownMenuLabel>
 */
export function DropdownMenuLabel({ className, ...props }: DropdownMenuLabelProps) {
	return <Menu.Label className={cn("px-3 pb-1 pt-2 text-sm font-medium text-fg-muted", className)} {...props} />;
}

/**
 * Rule between groups of items.
 *
 * @example
 * <DropdownMenuSeparator />
 */
export function DropdownMenuSeparator({ className, ...props }: DropdownMenuSeparatorProps) {
	return <Menu.Separator className={cn("my-1 h-px bg-line-subtle", className)} {...props} />;
}

/**
 * Submenu root.
 *
 * @example
 * <DropdownMenuSub><DropdownMenuSubTrigger>Templates</DropdownMenuSubTrigger><DropdownMenuSubContent>…</DropdownMenuSubContent></DropdownMenuSub>
 */
export const DropdownMenuSub = Menu.Sub;

/**
 * Item that opens a submenu.
 *
 * @example
 * <DropdownMenuSubTrigger icon={<Folder className="h-4 w-4" />}>Folders</DropdownMenuSubTrigger>
 */
export function DropdownMenuSubTrigger({ icon, className, children, ...props }: DropdownMenuSubTriggerProps) {
	return (
		<Menu.SubTrigger className={cn(itemClass, "data-[state=open]:bg-surface-muted", className)} {...props}>
			{icon && <ItemIcon>{icon}</ItemIcon>}
			<span className="min-w-0 flex-1">{children}</span>
			<ChevronRight className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
		</Menu.SubTrigger>
	);
}

/**
 * Portaled submenu panel. Use the same `variant` as the parent content.
 *
 * @example
 * <DropdownMenuSubContent variant="raised">…</DropdownMenuSubContent>
 */
export function DropdownMenuSubContent({ variant = "default", density, sideOffset = density === "compact" ? 3 : 6, itemLayout, highlight, className, ...props }: DropdownMenuSubContentProps) {
	const parent = useContext(MenuAppearance);
	const layout = itemLayout ?? parent.itemLayout;
	const highlightTone = highlight ?? parent.highlight;
	return (
		<MenuAppearance.Provider value={{ itemLayout: layout, highlight: highlightTone }}>
			<Menu.Portal>
				<Menu.SubContent
					sideOffset={sideOffset}
					collisionPadding={8}
					className={cn(
						contentVariants[variant],
						scrollClass,
						density === "compact" && [compactClass, highlightedItemClasses[highlightTone]],
						density === "compact" && layout === "default" && compactSelectionClass,
						layout === "check" && checkLayoutClass,
						className,
					)}
					{...props}
				/>
			</Menu.Portal>
		</MenuAppearance.Provider>
	);
}
