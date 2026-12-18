import * as React from "react";
import { Select, type SelectProps } from "@/design-system";
import { cn } from "@/lib/utils";

export const RoutingRuleSelect = React.forwardRef<HTMLButtonElement, SelectProps>(
	({ className, containerClassName, ...props }, ref) => (
		<Select
			ref={ref}
			containerClassName={cn("block min-w-0 rounded-none border-0 px-0", containerClassName)}
			className={cn(
				"h-10 rounded-md border border-line py-2 pl-3 pr-3 text-sm shadow-whisper focus-visible:border-line-strong",
				className,
			)}
			{...props}
		/>
	),
);
RoutingRuleSelect.displayName = "RoutingRuleSelect";
