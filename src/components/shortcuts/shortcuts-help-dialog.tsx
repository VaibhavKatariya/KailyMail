"use client";

import React, { useId, useRef } from "react";
import { X, Keyboard } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import type { TranslationKey } from "@/lib/i18n/types";
import type { ShortcutDefinition } from "./types";
import { useDialogFocus } from "@/components/use-dialog-focus";
import { IconButton, zLayer } from "@/design-system";
import { cn } from "@/lib/utils";

interface ShortcutsHelpDialogProps {
  isOpen: boolean;
  onClose: () => void;
  shortcuts: ShortcutDefinition[];
}

// Puts a styled key badge where the translation has its {key} placeholder.
function withKey(text: string, key: string) {
  const [before, after = ""] = text.split("{key}");
  return (
    <>
      {before}
      <kbd className="px-1.5 py-0.5 bg-surface-subtle border border-line text-fg rounded font-mono text-xs">{key}</kbd>
      {after}
    </>
  );
}

export function ShortcutsHelpDialog({ isOpen, onClose, shortcuts }: ShortcutsHelpDialogProps) {
  if (!isOpen) return null;
  return <ShortcutsHelpDialogContent onClose={onClose} shortcuts={shortcuts} />;
}

function ShortcutsHelpDialogContent({
  onClose,
  shortcuts,
}: Omit<ShortcutsHelpDialogProps, "isOpen">) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useDialogFocus(dialogRef, closeRef);

  const grouped = shortcuts.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {} as Record<string, ShortcutDefinition[]>);

  const formatKey = (shortcut: ShortcutDefinition) => {
    const parts: string[] = [];
    if (shortcut.modifiers) {
      shortcut.modifiers.forEach((m) => {
        if (m === "ctrl") parts.push(t("shortcutsHelp.ctrl"));
        if (m === "meta") parts.push("⌘");
        if (m === "alt") parts.push("Alt");
        if (m === "shift") parts.push("Shift");
      });
    }
    parts.push(shortcut.key.toUpperCase());
    return parts.join(" + ");
  };

  return (
    <div className={cn("fixed inset-0 flex items-center justify-center p-4 bg-black/40 dark:bg-black/55 backdrop-blur-xs animate-in fade-in duration-100", zLayer.menu)}>
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(event) => {
          if (event.key !== "Escape" && event.key !== "?") return;
          event.stopPropagation();
          onClose();
        }}
        className="relative w-full max-w-2xl bg-surface border border-line rounded-xl shadow-floating overflow-hidden flex flex-col z-10 max-h-[85vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line-subtle">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-surface-subtle border border-line text-fg rounded-md">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h2 id={titleId} className="text-base font-semibold text-fg">
                {t("shortcutsHelp.title")}
              </h2>
              <p className="text-xs text-fg-muted">
                {t("shortcutsHelp.subtitle")}
              </p>
            </div>
          </div>
          <IconButton
            ref={closeRef}
            onClick={onClose}
            aria-label={t("shortcutsHelp.close")}
            className="rounded-md p-1.5 text-fg-muted hover:text-fg hover:bg-surface-muted"
          >
            <X className="w-5 h-5" />
          </IconButton>
        </div>

        {/* Categories */}
        <div className="overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category} className="space-y-3">
              <h3 className="text-eyebrow border-b border-line-subtle pb-1.5">
                {t(`shortcut.category.${category}` as TranslationKey)}
              </h3>
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-fg-body">
                      {item.label}
                    </span>
                    <kbd className="px-2 py-0.5 text-xs font-mono font-medium text-fg-muted bg-surface-subtle border border-line rounded">
                      {formatKey(item)}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-surface-subtle border-t border-line-subtle flex items-center justify-between text-xs text-fg-muted">
          <span>{withKey(t("shortcutsHelp.pressToToggle", { key: "{key}" }), "?")}</span>
          <span>{withKey(t("shortcutsHelp.pressToClose", { key: "{key}" }), "ESC")}</span>
        </div>
      </div>
    </div>
  );
}
