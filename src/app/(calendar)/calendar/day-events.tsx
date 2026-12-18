"use client";

import { Fragment, memo, useMemo } from "react";
import type { DragEvent, PointerEvent as ReactPointerEvent } from "react";
import clsx from "clsx";
import { Button } from "@/design-system";
import { useLanguage } from "@/components/language-provider";
import { normalizeCalendarColor } from "@/lib/calendar/colors";
import { addDays, dateKey, eventColorStyle, eventPosition, formatEventRange, isPendingInvite, PENDING_EVENT_CLASSES } from "./utils";
import type { CalendarEvent, EventResizeEdge } from "./types";
import type { DayEventsProps } from "./day-events-types";

// Memoized so pointer-move / drag-over preview updates in the page do not
// recompute positions (timezone math) and re-render every event block.
function DayEventsImpl({ day, events, currentTime, busy, activeEventId, onEdit, onDragStart, onDragEnd, onResizeStart, onResizeMove, onResizeEnd, onResizeCancel }: DayEventsProps) {
	const { t } = useLanguage();
	const nextDay = useMemo(() => addDays(day, 1), [day]);
	const items = useMemo(() => events.flatMap((event) => {
		if (!(new Date(event.startsAt) < nextDay && new Date(event.endsAt) > day)) return [];
		const position = eventPosition(event, day);
		if (!position) return [];
		return [{
			event,
			position,
			color: normalizeCalendarColor(event.color),
			range: formatEventRange(event),
			canResizeStart: dateKey(new Date(event.startsAt)) === dateKey(day),
			canResizeEnd: new Date(event.endsAt).getTime() <= nextDay.getTime(),
		}];
	}), [events, day, nextDay]);

	return (
		<>
			{items.map(({ event, position, color, range, canResizeStart, canResizeEnd }) => {
				const isPastEvent = new Date(event.endsAt).getTime() <= currentTime;
				const pending = isPendingInvite(event);
				const edges = (["start", "end"] as const).filter((edge) => edge === "start" ? canResizeStart : canResizeEnd);
				// Keep the grab zone inside the event so it never steals clicks from neighbours.
				const handleHeight = Math.max(4, Math.min(10, position.height / 3));
				return (
					<Fragment key={event.id}>
						<Button type="button" variant="ghost" size="icon" draggable={!busy && !pending} onClick={() => onEdit(event)}
							onDragStart={(dragEvent: DragEvent<HTMLButtonElement>) => onDragStart(dragEvent, event)}
							onDragEnd={onDragEnd}
							title={`${event.title} · ${range}`}
							className={clsx(
								"absolute left-1 right-1 z-10 flex h-auto cursor-move flex-col items-start justify-start gap-0 overflow-hidden whitespace-normal rounded-lg pr-2 pl-4 text-left font-normal hover:brightness-95",
								pending && PENDING_EVENT_CLASSES,
								position.height >= 20 ? "py-1.5" : "py-0",
								activeEventId === event.id && "opacity-40",
							)}
							style={pending ? { top: position.top, height: position.height } : { top: position.top, height: position.height, ...eventColorStyle(color, isPastEvent) }}>
							<span
								className="absolute top-1 left-1 block h-[calc(100%-8px)] w-1 rounded-xl"
								style={{ backgroundColor: pending ? "currentColor" : isPastEvent ? color : "rgba(255, 255, 255, 0.75)" }}
							/>
							{position.height >= 15 && <span className="block w-full truncate text-xs font-semibold leading-4">{event.title}</span>}
							{position.height >= 34 && <span className="block w-full truncate text-xs leading-4 opacity-75">{range}</span>}
						</Button>
						{!pending && edges.map((edge: EventResizeEdge) => (
							<Button key={edge} type="button" variant="ghost" size="icon" draggable={false}
								aria-label={t(edge === "start" ? "calendar.resizeEdge.start" : "calendar.resizeEdge.end", { title: event.title })}
								onPointerDown={(pointerEvent: ReactPointerEvent<HTMLButtonElement>) => onResizeStart(pointerEvent, event, day, edge)}
								onPointerMove={onResizeMove}
								onPointerUp={onResizeEnd}
								onPointerCancel={onResizeCancel}
								onClick={(clickEvent) => clickEvent.stopPropagation()}
								className="absolute left-1 right-1 z-20 h-auto cursor-ns-resize touch-none rounded-none bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:outline-focus focus-visible:ring-0"
								style={{ height: handleHeight, top: edge === "start" ? position.top : position.top + position.height - handleHeight }} />
						))}
					</Fragment>
				);
			})}
		</>
	);
}

export const DayEvents = memo(DayEventsImpl);
export type { CalendarEvent };
