"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Search } from "@/components/icons";
import { Button, Input, zLayer } from "@/design-system";
import { cn } from "@/lib/utils";
import type { HeaderSearchProps } from "./header-search-types";

// The header search shared by every layout. On phones it is an icon beside the menu button
// until tapped, then covers the header at full width; the wrapper still fills the row so
// whatever follows it stays pushed to the right.
export function HeaderSearch({ value, onChange, label, placeholder, onSubmit, trailing, inputProps, mobileEnd }: HeaderSearchProps) {
	const [expanded, setExpanded] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (expanded) inputRef.current?.focus();
	}, [expanded]);

	return (
		<div className={clsx("flex min-w-0 flex-1 items-center", mobileEnd && !expanded && "max-md:justify-end")}>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				onClick={() => setExpanded(true)}
				aria-label={label}
				className={clsx("flex h-9 w-9 shrink-0 items-center justify-center rounded-md hover:bg-canvas-hover md:hidden", value ? "bg-surface-muted text-fg" : "text-fg-secondary", expanded && "hidden")}
			>
				<Search className="h-4 w-4" />
			</Button>
			<form
				role="search"
				onSubmit={(event) => { event.preventDefault(); onSubmit?.(); }}
				className={cn(
					"h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-3 text-fg-muted transition-colors focus-within:border-line-strong focus-within:ring-2 focus-within:ring-focus/20 md:flex",
					expanded ? cn("flex max-md:fixed max-md:inset-x-2 max-md:top-2 max-md:shadow-floating", zLayer.menu) : "max-md:hidden",
				)}
			>
				<Search className="h-4 w-4 shrink-0 text-fg-muted" />
				<Input
					ref={inputRef}
					{...inputProps}
					onBlur={() => setExpanded(false)}
					value={value}
					onChange={(event) => onChange(event.target.value)}
					aria-label={label}
					placeholder={placeholder ?? label}
					className="h-full min-w-0 flex-1 border-none bg-transparent px-0 py-0 text-sm text-fg outline-none! shadow-none! ring-0! focus-visible:ring-0! placeholder:text-fg-muted"
				/>
				{trailing}
			</form>
		</div>
	);
}
