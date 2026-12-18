import Link from "next/link";
import type { DragEvent } from "react";
import { useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { getMessageDragData } from "@/lib/messages/drag-utils";
import { useMailSearch } from "@/components/mail-search/mail-search-context";
import { useConversationView } from "@/components/messages/use-conversation-view";
import { useSelectedMailbox } from "./mailbox-provider";
import { useSidebar } from "./sidebar-state";
import { Edit02 } from "./icons";
import { useCompose } from "./compose/compose-context";
import { Button, Tooltip } from "@/design-system";
import { FULL_ROUTE_PREFETCH } from "@/lib/navigation/prefetch";
import { preloadMailboxPage } from "./components-nav-utils";
import type { NavLink } from "./components-nav-types";

type Props = {
  link: NavLink,
  iconClassName?: string,
  labelClassName?: string,
  wrap?: boolean,
  /** Shows an edit button on hover. */
  onEdit?: () => void,
  editLabel?: string,
  boldActive?: boolean
}
export function NavItem({ link, iconClassName, labelClassName, wrap, onEdit, editLabel, boldActive = true }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { openComposer } = useCompose();
  const { selectedMailbox } = useSelectedMailbox();
  const { minimal } = useSidebar();
  const { query } = useMailSearch();
  const [conversationView] = useConversationView();
  const [dragOver, setDragOver] = useState(false);
  const prefetchedKey = useRef<string | null>(null);

  if (!link.href) {
    return <span className="flex-1" />;
  }

  const Icon = link.icon;
  if (!Icon) return null;
  const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
  const classes = cn(
    "flex h-9 items-center gap-3 rounded-md text-sm transition-colors max-md:min-h-11 max-md:text-base",
    minimal ? "relative mx-auto w-10 justify-center px-0" : "ml-3 px-3",
    active
      ? cn("bg-surface-muted text-fg font-medium", boldActive && "font-medium")
      : "text-fg-body hover:bg-canvas-hover hover:text-fg",
    onEdit && !active && "group-hover/nav:bg-canvas-hover group-hover/nav:text-fg",
    onEdit && active && "group-hover/nav:bg-surface-muted",
    dragOver && "bg-accent-tint text-fg ring-1 ring-focus/40",
    link.count && !active && "font-medium",
    wrap && !minimal && "h-auto min-h-9 items-start py-2",
  );
  const dropProps = link.onMessageDrop
    ? {
      onDragOver: (event: DragEvent) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDragOver(true);
      },
      onDragLeave: () => setDragOver(false),
      onDrop: (event: DragEvent) => {
        const payload = getMessageDragData(event.dataTransfer);
        setDragOver(false);
        if (!payload) return;
        event.preventDefault();
        link.onMessageDrop?.(payload.messageIds);
      },
    }
    : {};

  if (link.href === "/compose") {
    const composeButton = (
      <Button
        type="button"
        variant="default"
        onClick={() => openComposer()}
        className={cn(
          "mb-3 h-10 rounded-md shadow-whisper",
          minimal ? "relative mx-auto w-10 justify-center px-0" : "ml-3 w-fit justify-start gap-2.5 px-4",
          dragOver && "ring-2 ring-focus/40",
        )}
        aria-label={minimal ? link.label : undefined}
        {...dropProps}
      >
        <Icon
          size={18}
          style={{ color: link.iconColor }}
          className={iconClassName}
          strokeWidth={2}
        />
        {!minimal && <span className={cn("flex-1", typeof link.count === "number" && link.count > 0 && "font-semibold")}>{link.label}</span>}
        {!minimal && typeof link.count === "number" && link.count > 0 && (
          <span className="ml-auto font-mono text-xs font-medium text-on-fill">
            {link.count > 99 ? "99+" : link.count}
          </span>
        )}
        {minimal && typeof link.count === "number" && link.count > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-accent px-1 text-center font-mono text-xs font-medium leading-4 text-on-fill">
            {link.count > 99 ? "99+" : link.count}
          </span>
        )}
      </Button>
    );
    return minimal && link.label ? <Tooltip label={link.label} placement="right" className="mx-auto">{composeButton}</Tooltip> : composeButton;
  }

  function prefetch() {
    if (!link.preloadMessages || active || !link.href) return;
    const key = [link.href, selectedMailbox?.id ?? "", query, conversationView].join("\u0000");
    if (prefetchedKey.current === key) return;
    prefetchedKey.current = key;
    router.prefetch(link.href, FULL_ROUTE_PREFETCH);
    void preloadMailboxPage(link.href, selectedMailbox?.id, { query, grouped: conversationView })
      .catch(() => { prefetchedKey.current = null; });
  }

  const navLink = (
    <Link
      href={link.href}
      // The whole page ahead of the click: by default only an empty frame is fetched and the click waits for the rest.
      prefetch={true}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      aria-current={active ? "page" : undefined}
      aria-label={minimal ? (typeof link.count === "number" && link.count > 0 ? `${link.label}, ${link.count}` : link.label) : undefined}
      className={cn(classes, onEdit && !minimal && !link.count && "[@media(hover:hover)]:pr-10")}
      {...dropProps}
    >
      <Icon
        // className={minimal ? "h-4 w-4" : "h-5 w-5"}
        style={{ color: link.iconColor }}
        size={16}
        strokeWidth={2}
        className={cn("max-md:h-5 max-md:w-5", !link.iconColor && (active ? "text-fg" : "text-fg-muted"), wrap && !minimal && "mt-0.5 shrink-0", iconClassName)}
      />
      {!minimal && <span className={cn("flex-1", wrap && "min-w-0 break-words leading-5 max-md:leading-6", labelClassName, typeof link.count === "number" && link.count > 0 && "font-medium")}>{link.label}</span>}
      {!minimal && typeof link.count === "number" && link.count > 0 && (
        <span className={cn("ml-auto font-mono text-xs font-medium", active ? "text-fg-secondary" : "text-fg-muted", wrap && "shrink-0 leading-5", onEdit && "[@media(hover:hover)]:group-focus-within/nav:invisible [@media(hover:hover)]:group-hover/nav:invisible")}>
          {link.count > 99 ? "99+" : link.count}
        </span>
      )}
      {minimal && typeof link.count === "number" && link.count > 0 && (
        <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-primary px-1 text-center font-mono text-xs font-medium leading-4 text-on-fill">
          {link.count > 99 ? "99+" : link.count}
        </span>
      )}
    </Link>
  );

  if (onEdit && !minimal) {
    // The button sits beside the link, since a link cannot contain a button.
    return (
      <div className="group/nav relative">
        {navLink}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onEdit}
          aria-label={editLabel}
          title={editLabel}
          className="pointer-events-none absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-fg-muted opacity-0 hover:bg-surface hover:text-fg focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover/nav:pointer-events-auto group-hover/nav:opacity-100 [@media(hover:none)]:hidden"
        >
          <Edit02 size={14} aria-hidden="true" />
        </Button>
      </div>
    );
  }

  return (
    <>
      {minimal && link.label ? <Tooltip label={link.label} placement="right" className="mx-auto">{navLink}</Tooltip> : navLink}
    </>
  );
}
