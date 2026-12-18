"use client";

import React from "react";
import { Button } from "@/design-system";
import { cn } from "@/lib/utils";
import type { CommandItem } from "./types";

interface CommandPaletteItemProps {
  id: string;
  item: CommandItem;
  isActive: boolean;
  onSelect: () => void;
  onHover: () => void;
}

export function CommandPaletteItem({
  id,
  item,
  isActive,
  onSelect,
  onHover,
}: CommandPaletteItemProps) {
  const Icon = item.icon;

  return (
    <Button
      id={id}
      type="button"
      variant="ghost"
      role="option"
      aria-selected={isActive}
      tabIndex={-1}
      onClick={onSelect}
      onMouseEnter={onHover}
      className={cn(
        "h-auto w-full justify-between rounded-md px-3 py-2 text-left font-normal transition-colors",
        isActive
          ? "bg-surface-muted text-fg hover:bg-surface-muted"
          : "text-fg-body hover:bg-surface-subtle hover:text-fg",
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <Icon
            className={cn(
              "w-4 h-4 shrink-0",
              isActive ? "text-fg" : "text-fg-muted",
            )}
          />
        )}
        <div className="truncate">
          <span className="text-sm font-medium">{item.title}</span>
          {item.subtitle && (
            <span
              className={cn(
                "ml-2 text-xs truncate",
                isActive ? "text-fg-secondary" : "text-fg-muted",
              )}
            >
              {item.subtitle}
            </span>
          )}
        </div>
      </div>
      {item.shortcut && (
        <kbd
          className={cn(
            "text-xs px-1.5 py-0.5 rounded font-mono font-medium shrink-0 border border-line",
            isActive
              ? "bg-surface text-fg"
              : "bg-surface-subtle text-fg-muted",
          )}
        >
          {item.shortcut}
        </kbd>
      )}
    </Button>
  );
}
