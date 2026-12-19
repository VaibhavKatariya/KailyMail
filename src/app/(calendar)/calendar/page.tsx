"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { DragEvent, PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import toast, { Toaster } from "react-hot-toast";
import { AlignLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, MapPin, Palette, Bell, Plus, Repeat2, Trash2, UsersRound, X } from "@/components/icons";
import {
  Button,
  confirmDestructive,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Input,
  Select,
  Textarea,
  zLayer,
} from "@/design-system";
import { RouteLoadingBarPortal } from "@/components/route-loading-bar-portal";
import { authFetch } from "@/lib/auth/client";
import { formatUserDate, getUserTimeZone, parseUserDateTimeLocal } from "@/lib/time/utils";
import { normalizeCalendarColor } from "@/lib/calendar/colors";
import { REMINDER_MINUTE_OPTIONS } from "@/lib/calendar/reminder-utils";
import { DEFAULT_REPEAT_DAYS, parseCalendarRepeatDays } from "@/lib/calendar/recurrence";
import { DEFAULT_FOLDER_COLOR, FOLDER_COLOR_OPTIONS } from "@/lib/folders/colors";
import type { TranslationKey } from "@/lib/i18n/types";
import type { CalendarRepeat } from "@/lib/calendar/types";
import { useLanguage } from "@/components/language-provider";
import { folderColorKeys } from "@/lib/folders/color-keys";
import { useSelectedMailbox } from "@/components/mailbox-provider";
import { useSidebar } from "@/components/sidebar-state";
import { UpcomingSidebar } from "../upcoming-sidebar";
import { DayEvents } from "./day-events";
import { MonthGrid } from "./month-grid";
import { CalendarSubscribeDialog } from "./subscribe-dialog";
import { InviteResponseDialog } from "./invite-response-dialog";
import type { CalendarEvent, CalendarView, EventDragPreview, EventResizeEdge, EventResizeSession } from "./types";
import {
  addDays, addMonths, calendarAnchorDay, CALENDAR_END_HOUR, CALENDAR_HOUR_HEIGHT, CALENDAR_START_HOUR,
  currentTimePosition, isPendingInvite, dateKey, defaultCalendarStart, dropStartForPosition, eventColorStyle, eventEndAfterMinutes, eventPosition, expandCalendarEvents,
  formatEventRange, formatHour, formatLocalDateTime, toCalendarOverrides,
  monthGridDates, rescheduleCalendarOccurrence, resizeEventTimes, startOfDay, startOfMonth, startOfWeek, WEEKDAY_OPTIONS,
  type CalendarOccurrenceOverride, type CalendarOccurrenceResponse, type CalendarOverridesInput,
} from "./utils";
import clsx from "clsx";
import { DialogFrame } from "@/components/dialog-frame";

const eventFieldClass = "h-9 border-transparent bg-transparent px-2 shadow-none hover:bg-surface-subtle focus:border-line-strong focus:bg-surface focus:shadow-whisper";
// The header slot is a node in the layout; it never changes once mounted, so there is nothing to subscribe to.
const subscribeToHeaderSlot = () => () => {};
const getHeaderSlot = () => document.getElementById("calendar-header-slot");
const getServerHeaderSlot = () => null;

export default function CalendarPage() {
  const { t } = useLanguage();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [eventsVersion, setEventsVersion] = useState(0);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [visibleDate, setVisibleDate] = useState(() => new Date());
  // Only a choice made in the view switcher is remembered; jumping into a day from the month grid is not.
  const [view, setView] = useState<CalendarView>(() => {
    try {
      const saved = window.localStorage.getItem("kailymail.calendar.view");
      if (saved === "month" || saved === "week" || saved === "day") return saved;
    } catch { /* storage can be blocked; the default view is fine */ }
    return "week";
  });
  const [pendingInvite, setPendingInvite] = useState<CalendarEvent | null>(null);
  function chooseView(next: CalendarView) {
    setView(next);
    try { window.localStorage.setItem("kailymail.calendar.view", next); } catch { /* not remembered */ }
  }
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [subscribeOpen, setSubscribeOpen] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(() => new Date());
  const monthPickerRef = useRef<HTMLDivElement | null>(null);
  const monthPickerPopupRef = useRef<HTMLDivElement | null>(null);
  const [monthPickerPos, setMonthPickerPos] = useState<{ top: number; left: number } | null>(null);
  const openedEventFromUrl = useRef<string | null>(null);
  const headerTarget = useSyncExternalStore(subscribeToHeaderSlot, getHeaderSlot, getServerHeaderSlot);
  const [draggedEvent, setDraggedEvent] = useState<CalendarEvent | null>(null);
  const [resizingEvent, setResizingEvent] = useState<CalendarEvent | null>(null);
  const [dragPreview, setDragPreview] = useState<EventDragPreview | null>(null);
  const dragOffsetPixels = useRef(0);
  const resizeSession = useRef<EventResizeSession | null>(null);
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<string>(DEFAULT_FOLDER_COLOR);
  const [repeat, setRepeat] = useState<CalendarRepeat>("none");
  const [repeatDays, setRepeatDays] = useState<number[]>(DEFAULT_REPEAT_DAYS);
  const [repeatInterval, setRepeatInterval] = useState(1);
  const [repeatWeekday, setRepeatWeekday] = useState<number | null>(null);
  const [repeatWeek, setRepeatWeek] = useState<number | null>(null);
  const [monthlyMode, setMonthlyMode] = useState<"day" | "weekday">("day");
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(null);
  const [occurrenceResponses, setOccurrenceResponses] = useState<Record<string, CalendarOccurrenceResponse[]>>({});
  const overridesRef = useRef<Map<string, CalendarOccurrenceOverride[]> | undefined>(undefined);
  const overridesFor = useCallback((event: CalendarEvent) => {
    const seriesId = event.id.includes("@") ? event.id.slice(0, event.id.lastIndexOf("@")) : event.id;
    return overridesRef.current?.get(seriesId) ?? overridesRef.current?.get(event.id);
  }, []);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [durationOptionsOpen, setDurationOptionsOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [closingEventEditor, setClosingEventEditor] = useState(false);
  const [guests, setGuests] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const guestReplies = (() => {
    try {
      const responses = JSON.parse(editing?.attendeeResponses || "{}") as Record<string, string>;
      return Object.entries(responses).map(([email, status]) => `${email} ${t(`calendar.guestResponse.${status}` as Parameters<typeof t>[0])}`).join(", ");
    } catch { return ""; }
  })();
  const occurrenceReplies = (() => {
    if (!editing) return "";
    const separator = editing.id.lastIndexOf("@");
    const seriesId = separator > 0 ? editing.id.slice(0, separator) : editing.id;
    const list = [...(occurrenceResponses[seriesId] ?? []), ...(separator < 0 ? [] : occurrenceResponses[editing.id] ?? [])];
    const occurrenceMs = separator > 0 ? Number(editing.id.slice(separator + 1)) : null;
    const relevant = occurrenceMs != null && Number.isSafeInteger(occurrenceMs) ? list.filter((item) => item.occurrenceMs === occurrenceMs) : list;
    if (!relevant.length) return "";
    return relevant.map((item) => {
      const day = formatUserDate(new Date(item.occurrenceMs), { month: "short", day: "numeric" });
      return `${day}: ${item.guest} ${t(`calendar.guestResponse.${item.status}` as Parameters<typeof t>[0])}`;
    }).join(", ");
  })();
  const [pendingAction, setPendingAction] = useState<"save" | string | null>(null);
  const router = useRouter();
  const eventFromUrl = useSearchParams().get("event");
  const { selectedMailbox } = useSelectedMailbox();
  const { minimal: sidebarMinimal, mobile } = useSidebar();
  const minimal = sidebarMinimal || mobile;

  const now = new Date(currentTime);
  const todayTime = startOfDay(now).getTime();
  const today = useMemo(() => new Date(todayTime), [todayTime]);
  const weekStart = useMemo(() => startOfWeek(visibleDate), [visibleDate]);
  const days = useMemo(
    () => view === "day" ? [startOfDay(visibleDate)] : Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [view, visibleDate, weekStart],
  );
  const pickerDates = useMemo(() => monthGridDates(pickerMonth), [pickerMonth]);
  const previewEvent = useMemo(() => dragPreview && (draggedEvent || resizingEvent)
    ? {
      ...(draggedEvent || resizingEvent)!,
      startsAt: dragPreview.startsAt.toISOString(),
      endsAt: dragPreview.endsAt.toISOString(),
    }
    : null, [dragPreview, draggedEvent, resizingEvent]);
  const previewPosition = useMemo(() => dragPreview && previewEvent
    ? eventPosition(previewEvent, dragPreview.day)
    : null, [dragPreview, previewEvent]);

  useEffect(() => {
    const interval = window.setInterval(() => setCurrentTime(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!monthPickerOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!monthPickerRef.current?.contains(target) && !monthPickerPopupRef.current?.contains(target)) setMonthPickerOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMonthPickerOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [monthPickerOpen]);

  // Every refetch shows the loading bar until it settles.
  const [loadingFor, setLoadingFor] = useState({ today, visibleDate, view, eventsVersion, t });
  if (loadingFor.today !== today || loadingFor.visibleDate !== visibleDate || loadingFor.view !== view || loadingFor.eventsVersion !== eventsVersion || loadingFor.t !== t) {
    setLoadingFor({ today, visibleDate, view, eventsVersion, t });
    setLoading(true);
  }

  useEffect(() => {
    let active = true;
    const monthDates = view === "month" ? monthGridDates(visibleDate) : null;
    const start = new Date(Math.min(today.getTime(), weekStart.getTime(), startOfDay(visibleDate).getTime(), monthDates?.[0].getTime() ?? Infinity));
    const end = new Date(Math.max(addDays(today, 90).getTime(), addDays(weekStart, 7).getTime(), addDays(visibleDate, 1).getTime(), monthDates ? addDays(monthDates[41], 1).getTime() : 0));
    void authFetch(`/api/calendar/events?start=${start.toISOString()}&end=${end.toISOString()}`)
      .then((response) => {
        if (!response.ok) throw new Error(t("calendar.loadFailed"));
        return response.json() as Promise<{ events?: Parameters<typeof expandCalendarEvents>[0]; overrides?: CalendarOverridesInput; occurrenceResponses?: Record<string, CalendarOccurrenceResponse[]> }>;
      })
      .then((data) => {
        if (!active) return;
        const overrides = toCalendarOverrides(data.overrides);
        overridesRef.current = overrides;
        setOccurrenceResponses(data.occurrenceResponses ?? {});
        setEvents(expandCalendarEvents(data.events ?? [], start, end, overrides));
      })
      .catch(() => { if (active) toast.error(t("calendar.loadFailed")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [today, visibleDate, weekStart, view, eventsVersion, t]);

  useEffect(() => {
    if (!eventFromUrl) { openedEventFromUrl.current = null; return; }
    if (openedEventFromUrl.current === eventFromUrl) return;
    const event = events.find((item) => item.id === eventFromUrl);
    if (!event) return;
    openedEventFromUrl.current = eventFromUrl;
    editEvent(event);
    // Drop the param so picking the same event again re-opens it.
    router.replace("/calendar");
  }, [events, eventFromUrl]);

  function openNewEvent(day = visibleDate, startAt?: Date) {
    const start = startAt ? new Date(startAt) : defaultCalendarStart(day);
    setEditing(null);
    setTitle("");
    setColor(DEFAULT_FOLDER_COLOR);
    setRepeat("none");
    setRepeatDays(DEFAULT_REPEAT_DAYS);
    setRepeatInterval(1);
    setRepeatWeekday(null);
    setRepeatWeek(null);
    setMonthlyMode("day");
    setReminderMinutes(null);
    setGuests("");
    setLocation("");
    setDescription("");
    setStartsAt(formatLocalDateTime(start));
    setEndsAt(formatLocalDateTime(new Date(start.getTime() + 60 * 60_000)));
    setDurationOptionsOpen(false);
    setClosingEventEditor(false);
    setAdding(true);
  }

  async function addEvent() {
    setPendingAction("save");
    try {
      const editedStart = editing && startsAt === formatLocalDateTime(new Date(editing.startsAt)) ? new Date(editing.startsAt) : parseUserDateTimeLocal(startsAt);
      const editedEnd = editing && endsAt === formatLocalDateTime(new Date(editing.endsAt)) ? new Date(editing.endsAt) : parseUserDateTimeLocal(endsAt);
      if (!editedStart || !editedEnd || editedEnd <= editedStart) { toast.error(t("calendar.invalidTimes")); return; }
      const movingToPast = Boolean(editing && editing.repeat !== "none" && editedStart.getTime() < Date.now() && editedStart.getTime() !== new Date(editing.startsAt).getTime());
      const effectiveFrom = editing && editing.repeat !== "none" && !movingToPast ? new Date() : null;
      let savedStart = editedStart;
      let savedEnd = editedEnd;
      if (editing && effectiveFrom) {
        const next = rescheduleCalendarOccurrence(editing, editedStart, editedEnd, effectiveFrom, overridesFor(editing));
        if (!next) { toast.error(t("calendar.noFuture")); return; }
        savedStart = next.startsAt;
        savedEnd = next.endsAt;
      }
      const interval = Number.isInteger(repeatInterval) ? Math.min(999, Math.max(1, repeatInterval)) : 1;
      // Mirrors the server: nth-weekday fields are monthly-only and both-or-null.
      const weekday = repeat === "monthly" && monthlyMode === "weekday" ? repeatWeekday : null;
      const week = repeat === "monthly" && monthlyMode === "weekday" ? repeatWeek : null;
      if (repeat === "monthly" && monthlyMode === "weekday" && (weekday == null || week == null)) { toast.error(t("calendar.saveFailed")); return; }
      const repeatAnchorDay = editing?.repeat === "monthly" && startsAt.slice(0, 10) === formatLocalDateTime(new Date(editing.startsAt)).slice(0, 10)
        ? editing.repeatAnchorDay ?? calendarAnchorDay(editing, new Date(editing.seriesStartsAt ?? editing.startsAt))
        : calendarAnchorDay(editing, editedStart);
      const response = await authFetch(editing ? `/api/calendar/events/${editing.id}` : "/api/calendar/events", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, startsAt: savedStart.toISOString(), endsAt: savedEnd.toISOString(), color, repeat, repeatDays, repeatAnchorDay, repeatInterval: interval, repeatWeekday: weekday, repeatWeek: week, reminderMinutes, effectiveFrom: effectiveFrom?.toISOString(), moveOccurrenceToPast: movingToPast, attendees: guests.split(","),
          timeZone: getUserTimeZone(),
          description,
          location,
          mailboxId: selectedMailbox?.id,
          from: selectedMailbox?.senderAddresses?.[0] ??
            (selectedMailbox ? `${selectedMailbox.localPart}@${selectedMailbox.hostname}` : ""),
        }),
      });
      if (response.ok) {
        const result = (await response.json().catch(() => ({}))) as { inviteErrors?: string[] };
        if (result.inviteErrors?.length) toast.error(t("calendar.inviteFailed"));
        setEventsVersion((version) => version + 1);
        setClosingEventEditor(true);
      } else {
        const result = (await response.json()) as { error?: string };
        toast.error(result.error ?? t("calendar.saveFailed"));
      }
    } catch {
      toast.error(t("calendar.saveFailed"));
    } finally {
      setPendingAction(null);
    }
  }

  async function deleteEvent(id: string) {
    const recurring = editing && editing.repeat !== "none";
    if (!await confirmDestructive(recurring ? t("calendar.deleteFuture") : t("calendar.deleteEvent"))) return;
    setPendingAction(id);
    try {
      const effectiveFrom = recurring ? new Date().toISOString() : undefined;
      const from = selectedMailbox?.senderAddresses?.[0] ??
        (selectedMailbox ? `${selectedMailbox.localPart}@${selectedMailbox.hostname}` : "");
      const response = await authFetch(`/api/calendar/events/${id}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ effectiveFrom, from }) });
      if (response.ok) {
        setEventsVersion((version) => version + 1);
        setClosingEventEditor(true);
      } else {
        const result = (await response.json()) as { error?: string };
        toast.error(result.error ?? t("calendar.deleteFailed"));
      }
    } catch {
      toast.error(t("calendar.deleteFailed"));
    } finally {
      setPendingAction(null);
    }
  }

  function editEvent(event: CalendarEvent) {
    if (isPendingInvite(event)) { setPendingInvite(event); return; }
    setEditing(event);
    setTitle(event.title);
    setColor(normalizeCalendarColor(event.color));
    setRepeat(event.repeat);
    setReminderMinutes(event.reminderMinutes ?? null);
    setRepeatDays(event.repeat === "weekdays" ? parseCalendarRepeatDays(event.repeatDays) : DEFAULT_REPEAT_DAYS);
    setRepeatInterval(Number.isInteger(event.repeatInterval) && (event.repeatInterval as number) >= 1 && (event.repeatInterval as number) <= 999 ? event.repeatInterval as number : 1);
    const hasNth = event.repeat === "monthly" && event.repeatWeekday != null && event.repeatWeek != null;
    setMonthlyMode(hasNth ? "weekday" : "day");
    setRepeatWeekday(hasNth ? event.repeatWeekday ?? null : null);
    setRepeatWeek(hasNth ? event.repeatWeek ?? null : null);
    setLocation(event.location ?? "");
    setDescription(event.description ?? "");
    setStartsAt(formatLocalDateTime(new Date(event.startsAt)));
    setEndsAt(formatLocalDateTime(new Date(event.endsAt)));
    setDurationOptionsOpen(false);
    setGuests(JSON.parse(event.attendees || "[]").join(", "));
    setClosingEventEditor(false);
    setAdding(true);
  }

  async function saveEventTimes(event: CalendarEvent, startsAt: Date, endsAt: Date) {
    if (startsAt.getTime() === new Date(event.startsAt).getTime() && endsAt.getTime() === new Date(event.endsAt).getTime()) {
      setDraggedEvent(null);
      setResizingEvent(null);
      setDragPreview(null);
      return;
    }
    setPendingAction(event.id);
    // Non-recurring events move in place right away; the refetch below confirms.
    const previousEvents = event.repeat === "none" ? events : null;
    if (previousEvents) {
      setEvents((current) => current.map((item) => item.id === event.id ? { ...item, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() } : item));
    }
    let saved = false;
    try {
      const movingToPast = event.repeat !== "none" && startsAt.getTime() < Date.now();
      const effectiveFrom = event.repeat !== "none" && !movingToPast ? new Date() : null;
      let savedStart = startsAt;
      let savedEnd = endsAt;
      if (effectiveFrom) {
        const next = rescheduleCalendarOccurrence(event, startsAt, endsAt, effectiveFrom, overridesFor(event));
        if (!next) { toast.error(t("calendar.noFuture")); return; }
        savedStart = next.startsAt;
        savedEnd = next.endsAt;
      }
      const response = await authFetch(`/api/calendar/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: event.title,
          description: event.description,
          location: event.location,
          attendees: JSON.parse(event.attendees || "[]"),
          color: event.color,
          repeat: event.repeat,
          repeatDays: parseCalendarRepeatDays(event.repeatDays),
          repeatInterval: event.repeatInterval ?? 1,
          repeatWeekday: event.repeatWeekday ?? null,
          repeatWeek: event.repeatWeek ?? null,
          timeZone: getUserTimeZone(),
          repeatAnchorDay: event.repeat === "monthly" && dateKey(startsAt) === dateKey(new Date(event.startsAt))
            ? event.repeatAnchorDay ?? calendarAnchorDay(event, new Date(event.seriesStartsAt ?? event.startsAt))
            : calendarAnchorDay(event, startsAt),
          effectiveFrom: effectiveFrom?.toISOString(),
          moveOccurrenceToPast: movingToPast,
          startsAt: savedStart.toISOString(),
          endsAt: savedEnd.toISOString(),
          from: selectedMailbox?.senderAddresses?.[0] ??
            (selectedMailbox ? `${selectedMailbox.localPart}@${selectedMailbox.hostname}` : ""),
        }),
      });
      if (!response.ok) {
        toast.error(t("calendar.updateTimeFailed"));
        return;
      }
      saved = true;
      setEventsVersion((version) => version + 1);
    } catch {
      toast.error(t("calendar.updateTimeFailed"));
    } finally {
      if (previousEvents && !saved) setEvents(previousEvents);
      setDraggedEvent(null);
      setResizingEvent(null);
      setDragPreview(null);
      setPendingAction(null);
    }
  }

  function moveEvent(event: CalendarEvent, day: Date, pixelsFromTop: number) {
    const startsAt = dropStartForPosition(day, pixelsFromTop);
    const endsAt = new Date(startsAt.getTime() + new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime());
    void saveEventTimes(event, startsAt, endsAt);
  }

  function startResize(pointerEvent: ReactPointerEvent<HTMLButtonElement>, event: CalendarEvent, day: Date, edge: EventResizeEdge) {
    if (pendingAction !== null) return;
    const column = pointerEvent.currentTarget.parentElement;
    if (!column) return;
    pointerEvent.preventDefault();
    pointerEvent.stopPropagation();
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
    resizeSession.current = { event, day, edge, columnTop: column.getBoundingClientRect().top, pointerY: pointerEvent.clientY, moved: false };
    setResizingEvent(event);
    setDragPreview({ eventId: event.id, day, startsAt: new Date(event.startsAt), endsAt: new Date(event.endsAt) });
  }

  function updateResize(pointerEvent: ReactPointerEvent<HTMLButtonElement>) {
    const session = resizeSession.current;
    if (!session) return;
    if (Math.abs(pointerEvent.clientY - session.pointerY) < 3) return;
    session.moved = true;
    const times = resizeEventTimes(session.event, session.day, session.edge, pointerEvent.clientY - session.columnTop);
    // Times snap to 15 minutes, so most pointer moves change nothing.
    setDragPreview((current) => current && current.startsAt.getTime() === times.startsAt.getTime() && current.endsAt.getTime() === times.endsAt.getTime()
      ? current
      : { eventId: session.event.id, day: session.day, startsAt: times.startsAt, endsAt: times.endsAt });
  }

  function finishResize(pointerEvent: ReactPointerEvent<HTMLButtonElement>) {
    const session = resizeSession.current;
    if (!session) return;
    pointerEvent.preventDefault();
    pointerEvent.stopPropagation();
    resizeSession.current = null;
    if (!session.moved) {
      setResizingEvent(null);
      setDragPreview(null);
      return;
    }
    const times = resizeEventTimes(session.event, session.day, session.edge, pointerEvent.clientY - session.columnTop);
    void saveEventTimes(session.event, times.startsAt, times.endsAt);
  }

  function cancelResize() {
    resizeSession.current = null;
    setResizingEvent(null);
    setDragPreview(null);
  }

  const handlers = useRef({ editEvent, startResize, updateResize, finishResize, cancelResize });
  handlers.current = { editEvent, startResize, updateResize, finishResize, cancelResize };
  const onEditEvent = useCallback((event: CalendarEvent) => handlers.current.editEvent(event), []);
  const onResizeStart = useCallback((pointerEvent: ReactPointerEvent<HTMLButtonElement>, event: CalendarEvent, day: Date, edge: EventResizeEdge) => handlers.current.startResize(pointerEvent, event, day, edge), []);
  const onResizeMove = useCallback((pointerEvent: ReactPointerEvent<HTMLButtonElement>) => handlers.current.updateResize(pointerEvent), []);
  const onResizeEnd = useCallback((pointerEvent: ReactPointerEvent<HTMLButtonElement>) => handlers.current.finishResize(pointerEvent), []);
  const onResizeCancel = useCallback(() => handlers.current.cancelResize(), []);
  const onEventDragStart = useCallback((dragEvent: DragEvent<HTMLButtonElement>, event: CalendarEvent) => {
    dragOffsetPixels.current = dragEvent.clientY - dragEvent.currentTarget.getBoundingClientRect().top;
    dragEvent.dataTransfer.setData("text/plain", event.id);
    dragEvent.dataTransfer.effectAllowed = "move";
    setDraggedEvent(event);
  }, []);
  const onEventDragEnd = useCallback(() => { setDraggedEvent(null); setDragPreview(null); }, []);
  const busy = pendingAction !== null;
  const activeEventId = draggedEvent?.id ?? resizingEvent?.id ?? null;

  return (
    <div className={clsx("flex h-full min-h-0 flex-col bg-canvas pl-3 max-md:pl-0 lg:flex-row lg:pt-3 lg:pb-3 lg:pr-3 transition-[gap] duration-200 ease-in-out motion-reduce:transition-none", minimal ? "gap-0" : "gap-3")}>
      <Toaster position="bottom-left" />
      <h1 className="sr-only">{t("account.calendar")}</h1>
      {loading && <RouteLoadingBarPortal />}
      {headerTarget && createPortal(
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <div className="flex shrink-0 items-center gap-2">
          <div ref={monthPickerRef} className="relative shrink-0">
            <Button type="button" variant="ghost" size="sm" onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setMonthPickerPos({ top: rect.bottom + 12, left: Math.max(12, Math.min(rect.left, window.innerWidth - 460)) });
              setPickerMonth(startOfMonth(visibleDate));
              setMonthPickerOpen((open) => !open);
            }} className="gap-2 whitespace-nowrap px-2 text-sm font-medium text-fg" aria-haspopup="dialog" aria-expanded={monthPickerOpen}>
              {formatUserDate(visibleDate, { month: "long", year: "numeric" })}
              <ChevronDown className="h-4 w-4 text-fg-muted" />
            </Button>
            {monthPickerOpen && monthPickerPos && createPortal(
              <div ref={monthPickerPopupRef} role="dialog" aria-label={t("calendar.chooseDate")} style={monthPickerPos} className={clsx(zLayer.menu, "fixed w-[448px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface p-5 shadow-floating")}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold tracking-tight text-fg">
                    {formatUserDate(pickerMonth, { month: "long", year: "numeric" })}
                  </h2>
                  <div className="flex items-center gap-1">
                    <IconButton aria-label={t("calendar.previousMonth")} onClick={() => setPickerMonth(addMonths(pickerMonth, -1))}>
                      <ChevronLeft className="h-4 w-4" />
                    </IconButton>
                    <IconButton aria-label={t("calendar.nextMonth")} onClick={() => setPickerMonth(addMonths(pickerMonth, 1))}>
                      <ChevronRight className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>
                <div className="grid grid-cols-7">
                  {([0, 1, 2, 3, 4, 5, 6] as const).map((weekday) => (
                    <span key={weekday} aria-label={t(`weekday.${weekday}`)} className="flex h-10 items-center justify-center text-xs font-medium text-fg-muted">{t(`weekday.${weekday}`).charAt(0).toUpperCase()}</span>
                  ))}
                  {pickerDates.map((day) => {
                    const selected = dateKey(day) === dateKey(visibleDate);
                    const isToday = dateKey(day) === dateKey(today);
                    const outsideMonth = dateKey(day).slice(0, 7) !== dateKey(pickerMonth).slice(0, 7);
                    return (
                      <Button key={dateKey(day)} type="button" variant={selected ? "default" : isToday ? "secondary" : "ghost"} size="icon" aria-label={formatUserDate(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} aria-pressed={selected}
                        onClick={() => { setVisibleDate(day); setMonthPickerOpen(false); }}
                        className={clsx("mx-auto my-0.5 flex h-10 w-10 items-center justify-center rounded-full p-0 text-sm font-medium",
                          selected ? "bg-primary text-on-fill hover:bg-primary-hover" : isToday ? "bg-surface-muted font-semibold text-fg ring-1 ring-line-strong" : outsideMonth ? "text-fg-subtle" : "text-fg")}>
                        {formatUserDate(day, { day: "numeric" })}
                      </Button>
                    );
                  })}
                </div>
              </div>,
              document.body,
            )}
          </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button type="button" variant="outline" size="icon" aria-label={t(`calendar.previousView.${view}`)} onClick={() => setVisibleDate(view === "month" ? addMonths(visibleDate, -1) : addDays(visibleDate, view === "week" ? -7 : -1))} className="h-9 w-9 p-0"><ChevronLeft className="h-4 w-4" /></Button>
            <Button type="button" variant="outline" size="icon" aria-label={t(`calendar.nextView.${view}`)} onClick={() => setVisibleDate(view === "month" ? addMonths(visibleDate, 1) : addDays(visibleDate, view === "week" ? 7 : 1))} className="h-9 w-9 p-0"><ChevronRight className="h-4 w-4" /></Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setVisibleDate(new Date())} className="h-9 px-3 max-md:hidden">{t("calendar.today")}</Button>
            <div className="ml-1 flex items-center max-md:ml-0">
              <Button disabled={pendingAction !== null} onClick={() => openNewEvent()} size="sm" className="h-9 rounded-r-none px-3"><Plus className="h-4 w-4" />{t("calendar.newEvent")}</Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" size="icon" aria-label={t("calendar.options")} className="h-9 w-8 rounded-l-none border-l border-on-fill/20 p-0"><ChevronDown className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" variant="raised">
                  <DropdownMenuItem onSelect={() => setVisibleDate(new Date())} className="md:hidden">{t("calendar.today")}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSubscribeOpen(true)}>{t("calendar.subscribe")}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>{t("calendar.view")}</DropdownMenuLabel>
                  {(["month", "week", "day"] as const).map((option) => <DropdownMenuItem key={option} onSelect={() => chooseView(option)}><span className="flex h-4 w-4 shrink-0 items-center justify-center">{view === option && <Check className="h-4 w-4 text-accent" />}</span>{t(`calendar.${option}`)}</DropdownMenuItem>)}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>,
        headerTarget,
      )}
      <UpcomingSidebar events={events} onSelect={editEvent} />

      <section aria-busy={loading} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-xl lg:rounded-xl border border-line bg-surface">
        <div className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain">
          {view === "month" ? (
            <MonthGrid month={visibleDate} today={today} events={events} currentTime={currentTime}
              onSelectDay={(day) => openNewEvent(day)} onOpenDay={(day) => { setVisibleDate(day); setView("day"); }} onEdit={onEditEvent} />
          ) : (
          <div className={clsx("w-full", view === "week" ? "min-w-190" : "min-w-90")}>
            <div className="sticky top-0 z-30 grid h-14 border-b border-line bg-surface" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}>
              <div />
              {days.map((day) => {
                const isToday = dateKey(day) === dateKey(today);
                return (
                  <div key={dateKey(day)} className={clsx("border-l border-line px-3 py-2 text-xs", isToday ? "font-medium text-accent" : "text-fg-muted")}>
                    <span className="flex items-center gap-1.5">
                      {formatUserDate(day, { weekday: "short" })}
                      {isToday && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                    </span>
                    <span className={clsx("block text-xl font-semibold tracking-tight", isToday ? "text-fg" : "text-fg")}>
                      {formatUserDate(day, { day: "numeric" })}
                    </span>
                  </div>
                );
              })}
            </div>
          <div className="grid" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))`, height: (CALENDAR_END_HOUR - CALENDAR_START_HOUR) * CALENDAR_HOUR_HEIGHT }}>
            <div className="relative">
              {Array.from({ length: CALENDAR_END_HOUR - CALENDAR_START_HOUR }, (_, index) => (
                <span key={index} className={`absolute right-3 text-xs text-fg-muted ${index === 0 ? "" : "-translate-y-1/2"}`} style={{ top: index * CALENDAR_HOUR_HEIGHT }}>{index % 2 == 0 ? null : formatHour(CALENDAR_START_HOUR + index)}</span>
              ))}
            </div>
            {days.map((day) => (
              <div key={dateKey(day)} className="relative border-l border-line"
                onDragOver={(event) => {
                  if (!draggedEvent) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  const start = dropStartForPosition(day, event.clientY - event.currentTarget.getBoundingClientRect().top - dragOffsetPixels.current);
                  const end = new Date(start.getTime() + new Date(draggedEvent.endsAt).getTime() - new Date(draggedEvent.startsAt).getTime());
                  setDragPreview((current) => current?.eventId === draggedEvent.id && dateKey(current.day) === dateKey(day) && current.startsAt.getTime() === start.getTime()
                    ? current : { eventId: draggedEvent.id, day, startsAt: start, endsAt: end });
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (draggedEvent) void moveEvent(draggedEvent, day, event.clientY - event.currentTarget.getBoundingClientRect().top - dragOffsetPixels.current);
                }}
                style={{ backgroundImage: "linear-gradient(to bottom, transparent calc(100% - 1px), var(--ds-line-subtle) calc(100% - 1px))", backgroundSize: `100% ${CALENDAR_HOUR_HEIGHT}px` }}>
                <Button type="button" variant="ghost" size="icon" aria-label={t("calendar.addEventOn", { date: formatUserDate(day, { dateStyle: "short" }) })} onClick={(event) => openNewEvent(day, dropStartForPosition(day, event.nativeEvent.offsetY))} className="absolute inset-0 z-0 h-auto w-auto cursor-crosshair rounded-none hover:bg-transparent" />
                <DayEvents day={day} events={events} currentTime={currentTime} busy={busy} activeEventId={activeEventId}
                  onEdit={onEditEvent} onDragStart={onEventDragStart} onDragEnd={onEventDragEnd}
                  onResizeStart={onResizeStart} onResizeMove={onResizeMove} onResizeEnd={onResizeEnd} onResizeCancel={onResizeCancel} />
                {dragPreview && previewEvent && previewPosition && dateKey(dragPreview.day) === dateKey(day) && (
                  <div className="pointer-events-none absolute left-1 right-1 z-20 rounded-lg border-2 border-dashed border-surface"
                    style={{ top: previewPosition.top, height: previewPosition.height, ...eventColorStyle(normalizeCalendarColor(previewEvent.color), new Date(previewEvent.endsAt).getTime() <= currentTime) }}>
                    <span className="absolute left-1 top-0 z-10 whitespace-nowrap rounded bg-primary px-1.5 py-0.5 text-xs font-medium text-on-fill">
                      {formatEventRange(previewEvent)}
                    </span>
                    {previewPosition.height >= 50 && <span className="block truncate px-2 pt-6 text-xs font-semibold">{previewEvent.title}</span>}
                  </div>
                )}
                {dateKey(day) === dateKey(now) && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-30" style={{ top: currentTimePosition(now) }}>
                    <div className="h-0.5 w-full bg-accent" />
                    <div className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-accent" />
                  </div>
                )}
              </div>
            ))}
          </div>
          </div>
          )}
        </div>
      </section>

      <CalendarSubscribeDialog open={subscribeOpen} onOpenChange={setSubscribeOpen} />
      <InviteResponseDialog event={pendingInvite} onClose={() => setPendingInvite(null)} onAnswered={() => setEventsVersion((version) => version + 1)} />

      {adding && createPortal(
        <div className={clsx(zLayer.menuRaised, "dialog-overlay fixed inset-0 flex items-center justify-center bg-black/35 p-4 dark:bg-black/55", closingEventEditor && "pointer-events-none")} data-state={closingEventEditor ? "closed" : "open"}>
          <DialogFrame label={editing ? t("calendar.editEvent") : t("calendar.createEvent")} onClose={() => { if (pendingAction !== "save") setClosingEventEditor(true); }} className="dialog-content max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-fg shadow-floating sm:p-6" data-state={closingEventEditor ? "closed" : "open"}
            onAnimationEnd={(event) => {
              if (!closingEventEditor || event.target !== event.currentTarget) return;
              setAdding(false);
              setEditing(null);
              setClosingEventEditor(false);
            }}>
            <div className="flex items-start gap-3">
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t("calendar.addTitle")} aria-label={t("calendar.eventName")}
                className="h-auto min-w-0 flex-1 border-transparent bg-transparent px-2 py-1 text-2xl font-semibold tracking-tight text-fg shadow-none placeholder:text-fg-muted hover:bg-surface-subtle focus-visible:border-line-strong focus-visible:bg-surface" />
              <IconButton aria-label={t("calendar.closeEditor")} disabled={pendingAction === "save"} onClick={() => setClosingEventEditor(true)} className="shrink-0 disabled:opacity-50"><X className="h-5 w-5" /></IconButton>
            </div>
            <div className="mt-4 space-y-2">
              <div className="grid grid-cols-[24px_minmax(0,1fr)] items-start gap-3">
                <Clock3 aria-hidden="true" className="mt-2 h-5 w-5 text-fg-muted" />
                <div className="min-w-0" onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setDurationOptionsOpen(false);
                }}>
                  <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] sm:gap-2">
                    <label className="relative block min-w-0 text-sm">
                      <span className="pointer-events-none absolute left-2 top-1/2 z-10 -translate-y-1/2 font-medium text-fg-muted">{t("calendar.from")}</span>
                      <Input type="datetime-local" value={startsAt} onFocus={() => setDurationOptionsOpen(true)} onChange={(event) => setStartsAt(event.target.value)} aria-label={t("calendar.fromLabel")} className={`${eventFieldClass} pl-14`} />
                    </label>
                    <div aria-hidden="true" className="h-px w-full self-center bg-line sm:h-6 sm:w-px" />
                    <label className="relative block min-w-0 text-sm">
                      <span className="pointer-events-none absolute left-2 top-1/2 z-10 -translate-y-1/2 font-medium text-fg-muted">{t("calendar.to")}</span>
                      <Input type="datetime-local" value={endsAt} onFocus={() => setDurationOptionsOpen(true)} onChange={(event) => setEndsAt(event.target.value)} aria-label={t("calendar.toLabel")} className={`${eventFieldClass} pl-14`} />
                    </label>
                  </div>
                  {durationOptionsOpen && <div className="flex flex-wrap gap-1 pt-1" aria-label={t("calendar.setDuration")}>
                    {([15, 30, 60, 1440] as const).map((minutes) => ({ minutes, label: t(`calendar.dur.${minutes}`) })).map((preset) => (
                      <Button key={preset.minutes} type="button" variant="outline" size="sm" disabled={!parseUserDateTimeLocal(startsAt)} onClick={() => { setEndsAt(eventEndAfterMinutes(startsAt, preset.minutes)); setDurationOptionsOpen(false); }} className="h-7 px-2.5 text-xs">
                        {preset.label}
                      </Button>
                    ))}
                  </div>}
                </div>
              </div>
              <div className="grid grid-cols-[24px_minmax(0,1fr)] items-start gap-3">
                <Bell aria-hidden="true" className="mt-2 h-5 w-5 text-fg-muted" />
                <div className="relative min-w-0">
                  <Select value={reminderMinutes ?? ""} containerClassName="border-transparent bg-transparent hover:bg-surface-subtle" onChange={(event) => setReminderMinutes(event.target.value === "" ? null : Number(event.target.value))} aria-label={t("calendar.reminder")}
                    className="h-9 text-sm text-fg-body">
                    <option value="">{t("calendar.reminder.none")}</option>
                    {REMINDER_MINUTE_OPTIONS.map((minutes) => (
                      <option key={minutes} value={minutes}>{t(`calendar.reminder.m${minutes}` as TranslationKey)}</option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-[24px_minmax(0,1fr)] items-start gap-3">
                <Repeat2 aria-hidden="true" className="mt-2 h-5 w-5 text-fg-muted" />
                <div className="min-w-0">
                  <div className="relative">
                    <Select value={repeat} onChange={(event) => setRepeat(event.target.value as CalendarRepeat)} aria-label={t("calendar.repeat")} containerClassName="border-transparent bg-transparent hover:bg-surface-subtle"
                    className="h-9 text-sm text-fg-body">
                    <option value="none">{t("calendar.repeat.none")}</option>
                    <option value="daily">{t("calendar.repeat.daily")}</option>
                    <option value="weekly">{t("calendar.repeat.weekly")}</option>
                    <option value="monthly">{t("calendar.repeat.monthly")}</option>
                    <option value="yearly">{t("calendar.repeat.yearly")}</option>
                    <option value="weekdays">{t("calendar.repeat.weekdays")}</option>
                    </Select>
                  </div>
                  {repeat !== "none" && (
                    <label className="flex items-center gap-2 px-2 pt-1 text-xs text-fg-body">
                      <span>{t("calendar.repeatInterval")}</span>
                      <Input type="number" min={1} max={999} value={repeatInterval} onChange={(event) => {
                        const next = Number(event.target.value);
                        setRepeatInterval(Number.isInteger(next) ? Math.min(999, Math.max(1, next)) : 1);
                      }} aria-label={t("calendar.repeatInterval")} className="h-7 w-20 px-2 text-xs" />
                      <span>{t(`calendar.intervalUnit.${repeat}` as TranslationKey)}</span>
                    </label>
                  )}
                  {repeat === "monthly" && (
                    <div role="group" aria-label={t("calendar.repeat")} className="flex flex-wrap gap-1.5 px-2 pt-1">
                      <Button type="button" variant={monthlyMode === "day" ? "default" : "secondary"} size="sm" aria-pressed={monthlyMode === "day"} onClick={() => setMonthlyMode("day")} className="h-7 px-2.5 text-xs">
                        {t("calendar.monthlyMode.day")}
                      </Button>
                      <Button type="button" variant={monthlyMode === "weekday" ? "default" : "secondary"} size="sm" aria-pressed={monthlyMode === "weekday"} onClick={() => {
                        setMonthlyMode("weekday");
                        if (repeatWeekday == null) {
                          const anchor = parseUserDateTimeLocal(startsAt);
                          setRepeatWeekday(anchor ? anchor.getDay() : 1);
                        }
                        if (repeatWeek == null) setRepeatWeek(1);
                      }} className="h-7 px-2.5 text-xs">
                        {t("calendar.monthlyMode.weekday")}
                      </Button>
                    </div>
                  )}
                  {repeat === "monthly" && monthlyMode === "weekday" && (
                    <div className="flex flex-wrap items-center gap-2 px-2 pt-1">
                      <label className="flex items-center text-xs text-fg-body">
                        <span className="mr-1.5">{t("calendar.repeatWeek")}</span>
                        <Select value={repeatWeek ?? ""} onChange={(event) => setRepeatWeek(event.target.value === "" ? null : Number(event.target.value))} aria-label={t("calendar.repeatWeek")}
                          className="h-7 text-xs">
                          <option value={1}>{t("calendar.repeatWeek.1")}</option>
                          <option value={2}>{t("calendar.repeatWeek.2")}</option>
                          <option value={3}>{t("calendar.repeatWeek.3")}</option>
                          <option value={4}>{t("calendar.repeatWeek.4")}</option>
                          <option value={5}>{t("calendar.repeatWeek.5")}</option>
                          <option value={-1}>{t("calendar.repeatWeek.last")}</option>
                        </Select>
                      </label>
                      <label className="flex items-center text-xs text-fg-body">
                        <span className="mr-1.5">{t("calendar.repeatWeekday")}</span>
                        <Select value={repeatWeekday ?? ""} onChange={(event) => setRepeatWeekday(event.target.value === "" ? null : Number(event.target.value))} aria-label={t("calendar.repeatWeekday")}
                          className="h-7 text-xs">
                          {WEEKDAY_OPTIONS.map((day) => (
                            <option key={day.value} value={day.value}>{t(`weekday.${day.value}` as TranslationKey)}</option>
                          ))}
                        </Select>
                      </label>
                    </div>
                  )}
                  {repeat === "weekdays" && (
                    <div role="group" aria-label={t("calendar.repeatOnWeekdays")} className="flex flex-wrap gap-1.5 px-2 pt-1">
                      {WEEKDAY_OPTIONS.map((day) => (
                        <Button key={day.value} type="button" variant={repeatDays.includes(day.value) ? "default" : "secondary"} size="sm" aria-label={t("calendar.repeatOn", { day: t(`weekday.${day.value}` as TranslationKey) })} aria-pressed={repeatDays.includes(day.value)}
                          onClick={() => setRepeatDays((selected) => selected.includes(day.value) ? selected.filter((value) => value !== day.value) : [...selected, day.value].sort((a, b) => a - b))}
                          className="h-7 px-2.5 text-xs">
                          {t(`calendar.weekdayShort.${day.value}` as TranslationKey)}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-3">
                <UsersRound aria-hidden="true" className="h-5 w-5 text-fg-muted" />
                <Input value={guests} onChange={(event) => setGuests(event.target.value)} placeholder={t("calendar.addGuests")} aria-label={t("calendar.guestsLabel")} className={eventFieldClass} />
                {guestReplies && <p className="col-start-2 mt-1 px-2 text-xs text-fg-muted">{t("calendar.guestResponses", { list: guestReplies })}</p>}
                {occurrenceReplies && <p className="col-start-2 mt-1 px-2 text-xs text-fg-muted">{t("calendar.occurrenceResponses", { list: occurrenceReplies })}</p>}
              </div>
              <div className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-3">
                <MapPin aria-hidden="true" className="h-5 w-5 text-fg-muted" />
                <Input value={location} onChange={(event) => setLocation(event.target.value)} placeholder={t("calendar.addLocation")} aria-label={t("calendar.location")} className={eventFieldClass} />
              </div>
              <div className="grid grid-cols-[24px_minmax(0,1fr)] items-start gap-3">
                <AlignLeft aria-hidden="true" className="mt-2 h-5 w-5 text-fg-muted" />
                <Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder={t("calendar.addDescription")} aria-label={t("calendar.description")} rows={Math.max(1, description.split("\n").length)} className={clsx("min-h-9 border-transparent bg-transparent px-2 py-2 shadow-none hover:bg-surface-subtle focus:min-h-24 focus:resize-y focus:border-line-strong focus:bg-surface focus-visible:ring-0", description ? "min-h-24 resize-y" : "resize-none")} />
              </div>
              <div className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-3">
                <Palette aria-hidden="true" className="h-5 w-5 text-fg-muted" />
                <div role="radiogroup" aria-label={t("calendar.eventColor")} className="flex flex-wrap items-center gap-1.5 px-2">
                  {FOLDER_COLOR_OPTIONS.map((option) => (
                    <Button key={option.value} type="button" variant="ghost" size="icon" role="radio" aria-label={t(folderColorKeys[option.value])} title={t(folderColorKeys[option.value])} aria-checked={color === option.value} onClick={() => setColor(option.value)}
                      className={`h-7 w-7 rounded-full border-2 p-0 transition-transform hover:scale-110 ${color === option.value ? "border-fg ring-2 ring-line-strong ring-offset-2 ring-offset-surface" : "border-transparent"}`}
                      style={{ backgroundColor: option.value }} />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-[24px_minmax(0,1fr)] gap-3 pt-6">
                <div />
                <div className="flex justify-between gap-2">
                  <div>{editing && <Button variant="ghost" size="sm" disabled={pendingAction !== null} onClick={() => void deleteEvent(editing.id)} className="px-2 text-danger-text hover:bg-danger-tint"><Trash2 className="h-4 w-4" />{t("common.delete")}</Button>}</div>
                  <Button size="sm" onClick={() => void addEvent()} disabled={!title.trim() || !parseUserDateTimeLocal(startsAt) || !parseUserDateTimeLocal(endsAt) || parseUserDateTimeLocal(endsAt)! <= parseUserDateTimeLocal(startsAt)! || (repeat === "weekdays" && repeatDays.length === 0) || (repeat === "monthly" && monthlyMode === "weekday" && (repeatWeekday == null || repeatWeek == null)) || pendingAction === "save"} className="px-5">
                    {pendingAction === "save" ? t("common.saving") : t("settings.autoReply.save")}
                  </Button>
                </div>
              </div>
            </div>
          </DialogFrame>
        </div>,
        document.body,
      )}
    </div>
  );
}
