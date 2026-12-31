import type * as Menu from "@radix-ui/react-dropdown-menu";
import type { ButtonHTMLAttributes, ComponentPropsWithoutRef, HTMLAttributes, ReactNode } from "react";

export type PanelProps = HTMLAttributes<HTMLElement> & {
	radius?: "xl" | "2xl" | "3xl";
	padding?: "none" | "md" | "lg";
	asChild?: boolean;
};

export type PageHeaderProps = {
	eyebrow?: string;
	title: ReactNode;
	description?: ReactNode;
	className?: string;
};

export type TableProps = ComponentPropsWithoutRef<"table"> & {
	/** Keep the header row at the top of the scrolling page, below whatever sticks above it (set `--sticky-top` on a parent). */
	stickyHeader?: boolean;
	/** Plain rows split by a line, with no background or border, for a table inside a card. */
	divided?: boolean;
};

export type TableActionProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "name"> & { label: string; name?: string };

export type SectionHeadingProps = PageHeaderProps & { level?: 2 | 3 };

export type PanelSectionProps = PageHeaderProps & { children: ReactNode; id?: string };

export type FieldProps = {
	label: ReactNode;
	htmlFor: string;
	hint?: ReactNode;
	spacing?: "sm" | "md";
	children: ReactNode;
	className?: string;
};

export type AlertProps = HTMLAttributes<HTMLDivElement> & {
	tone: "danger" | "warning" | "success";
	shape?: "inline" | "banner";
};

export type SlotDivProps = HTMLAttributes<HTMLElement> & { asChild?: boolean };

export type SpinnerProps = {
	size?: "sm" | "md" | "lg";
	className?: string;
};

export type ProgressBarProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "aria-label"> & {
	/** 0 to 100. */
	value: number;
	"aria-label": string;
};

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
	"aria-label": string;
};

export type DropdownMenuItemLayout = "default" | "check";
export type DropdownMenuHighlight = "accent" | "neutral";

export type DropdownMenuContentProps = ComponentPropsWithoutRef<typeof Menu.Content> & {
	variant?: "default" | "raised";
	density?: "compact";
	itemLayout?: DropdownMenuItemLayout;
	highlight?: DropdownMenuHighlight;
};

export type DropdownMenuItemProps = ComponentPropsWithoutRef<typeof Menu.Item> & {
	destructive?: boolean;
	icon?: ReactNode;
	/** Set to false for items with their own visual layout, such as a colour swatch. */
	inset?: boolean;
};

export type DropdownMenuCheckboxItemProps = ComponentPropsWithoutRef<typeof Menu.CheckboxItem> & {
	icon?: ReactNode;
};

export type DropdownMenuLabelProps = ComponentPropsWithoutRef<typeof Menu.Label>;

export type DropdownMenuSeparatorProps = ComponentPropsWithoutRef<typeof Menu.Separator>;

export type DropdownMenuSubTriggerProps = ComponentPropsWithoutRef<typeof Menu.SubTrigger> & {
	icon?: ReactNode;
};

export type DropdownMenuSubContentProps = ComponentPropsWithoutRef<typeof Menu.SubContent> & {
	variant?: "default" | "raised";
	density?: "compact";
	itemLayout?: DropdownMenuItemLayout;
	highlight?: DropdownMenuHighlight;
};

export type ToolbarProps = HTMLAttributes<HTMLDivElement> & {
	"aria-label": string;
};

export type ToolbarButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
	/** Accessible name, and the tooltip unless `hint` is given. */
	label: string;
	/** Tooltip text when it differs from the name, such as one naming a shortcut. */
	hint?: string;
	icon: ReactNode;
	destructive?: boolean;
	/** Small badge on the icon; hidden when 0. */
	count?: number;
	tooltipClassName?: string;
};

export type ToolbarAction = {
	id: string;
	label: string;
	hint?: string;
	icon: ReactNode;
	onSelect?: () => void;
	/** Menu items opened when the action button is clicked; rendered as a submenu when overflowed. */
	menu?: ReactNode;
	/** Submenu items rendered when the action overflows into the "More" menu. */
	submenu?: ReactNode;
	/** A divider is drawn where the group changes. */
	group?: string;
	disabled?: boolean;
	destructive?: boolean;
	count?: number;
	/** In the overflow menu, listed after `children` under a divider. */
	menuEnd?: boolean;
};

export type ToolbarOverflowProps = {
	/** In priority order: what does not fit moves into the menu. */
	actions: ToolbarAction[];
	moreLabel: string;
	/** Menu items that always stay in the menu, after the overflowed actions. */
	children?: ReactNode;
	/** Menu items that always stay at the very end, after any `menuEnd` actions. */
	footer?: ReactNode;
	disabled?: boolean;
	className?: string;
};
