import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

/**
 * Stacked rows with rounded outer corners.
 *
 * @example
 * <List><ListRow>…</ListRow></List>
 */
export function List({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
	return (
		<div
			className={cn(
				"grid gap-1 [&>*:first-child]:rounded-t-xl [&>*:last-child]:rounded-b-xl",
				className,
			)}
			{...props}
		/>
	);
}

export interface ListRowProps extends React.HTMLAttributes<HTMLElement> {
	asChild?: boolean;
}

/**
 * One row of a List.
 *
 * @example
 * <ListRow asChild><a href="/domains">Domains</a></ListRow>
 */
export function ListRow({ className, asChild = false, ...props }: ListRowProps) {
	const Comp: React.ElementType = asChild ? Slot : "div";
	return (
		<Comp
			className={cn("flex items-center gap-4 rounded-md border border-line bg-surface p-5 text-fg", className)}
			{...props}
		/>
	);
}
