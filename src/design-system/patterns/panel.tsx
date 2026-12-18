import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";
import type { PanelProps } from "./types";

const radii = {
	xl: "rounded-xl",
	"2xl": "rounded-2xl",
	// Deprecated alias kept for unmigrated callers; maps to the 16px panel ceiling.
	"3xl": "rounded-2xl",
} as const;
const paddings = { none: "", md: "p-5", lg: "p-6" } as const;

/**
 * Hairline-bordered surface container for a group of content.
 *
 * @example
 * <Panel className="divide-y divide-line-subtle"><PanelSection title="Appearance">…</PanelSection></Panel>
 */
export function Panel({ radius = "xl", padding = "lg", asChild = false, className, ...props }: PanelProps) {
	const Comp: React.ElementType = asChild ? Slot : "div";
	return <Comp className={cn(radii[radius], "border border-line bg-surface", paddings[padding], className)} {...props} />;
}
