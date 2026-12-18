import * as React from "react";
import { cn } from "@/lib/utils";
import type { CheckboxProps } from "./checkbox-types";

/**
 * Native checkbox with the app styling.
 *
 * @example
 * <Checkbox checked={all} onChange={(event) => setAll(event.target.checked)} />
 */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
	({ className, ...props }, ref) => (
		<input
			type="checkbox"
			className={cn(
				"h-4 w-4 shrink-0 rounded-md border border-line bg-surface accent-primary text-fg focus-visible:outline-none focus-visible:border-line-strong focus-visible:ring-2 focus-visible:ring-focus/20 disabled:cursor-not-allowed disabled:opacity-50",
				className,
			)}
			ref={ref}
			{...props}
		/>
	),
);
Checkbox.displayName = "Checkbox";
