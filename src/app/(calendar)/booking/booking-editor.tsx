"use client";

import { useRef, useState } from "react";
import { CalendarDays, ChevronDown, Clock3, Mail, MapPin, MoreHorizontal, Plus, Trash2, UserRound } from "@/components/icons";
import { BOOKING_TEMPLATE_PLACEHOLDERS, CONFIRMATION_BODY_MAX, CONFIRMATION_SUBJECT_MAX, DEFAULT_CONFIRMATION_BODY, DEFAULT_CONFIRMATION_SUBJECT } from "@/lib/booking/confirmation-utils";
import clsx from "clsx";
import { useLanguage } from "@/components/language-provider";
import { folderColorKeys } from "@/lib/folders/color-keys";
import type { TranslationKey } from "@/lib/i18n/types";
import {
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
	IconButton,
	Input,
	Select,
	Textarea,
} from "@/design-system";
import { FOLDER_COLOR_OPTIONS } from "@/lib/folders/colors";
import { slugifyBookingName } from "@/lib/booking/utils";
import type { BookingEditorProps } from "./editor-types";
import type { BookingEditorSection } from "./types";
import { bookingFormWithName, durationLabel, formAvailabilityLabel, matchBookingHost, nextBookingTimeRange, WEEKDAYS } from "./utils";
import { BookingHostAvatar } from "./booking-host-avatar";

export function BookingEditor({ form, open, editingId, username, hosts, canManageHosts, currentUserId, saving, onChange, onClose, onSave, onDelete, onToggleEnabled, onClosed }: BookingEditorProps) {
	const { t } = useLanguage();
	const [activeSection, setActiveSection] = useState<BookingEditorSection>(null);
	const [nameEditing, setNameEditing] = useState(false);
	const [hostQuery, setHostQuery] = useState("");
	const [hostError, setHostError] = useState("");
	// Opening the editor, or switching it to another booking, starts from a collapsed, clean panel.
	const [shownFor, setShownFor] = useState({ editingId, open });
	if (shownFor.editingId !== editingId || shownFor.open !== open) {
		setShownFor({ editingId, open });
		if (open) { setActiveSection(null); setNameEditing(false); setHostQuery(""); setHostError(""); }
	}
	const sectionClass = "border-b border-line px-5 py-5";
	const headingClass = "flex h-auto w-full items-center justify-between gap-3 rounded-md p-0 text-left text-base font-semibold text-fg hover:bg-transparent";
	const toggle = (section: BookingEditorSection) => setActiveSection((current) => current === section ? null : section);
	const confirmationBodyRef = useRef<HTMLTextAreaElement>(null);
	// Placeholder chips go where the cursor is in the message, or at its end.
	function insertPlaceholder(name: string) {
		const field = confirmationBodyRef.current;
		const token = `{${name}}`;
		const start = field?.selectionStart ?? form.confirmationBody.length;
		const end = field?.selectionEnd ?? start;
		onChange({ ...form, confirmationBody: form.confirmationBody.slice(0, start) + token + form.confirmationBody.slice(end) });
		requestAnimationFrame(() => { field?.focus(); field?.setSelectionRange(start + token.length, start + token.length); });
	}

	return <aside aria-label={t("booking.editor.details")} aria-hidden={!open} inert={!open} onTransitionEnd={(event) => { if (event.target === event.currentTarget && event.propertyName === "width" && !open) onClosed(); }} className={clsx("relative z-10 h-full shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out motion-reduce:transition-none", open ? "w-full sm:w-[392px]" : "w-0")}>
		<div className={clsx("flex h-full w-[min(392px,100vw)] flex-col overflow-hidden rounded-t-xl border border-line bg-surface shadow-floating transition-transform duration-300 ease-in-out motion-reduce:transition-none", open ? "translate-x-0" : "translate-x-full")}>
			<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-gutter-stable">
				<section className={sectionClass}>
					<div className="flex items-center gap-3">
						<Button type="button" variant="round" size="icon" onClick={() => setActiveSection("event")} aria-label={t("booking.editor.editColor")} className="h-6 w-6 shrink-0 rounded-full border border-line" style={{ backgroundColor: form.color }} />
						{nameEditing ? <Input autoFocus aria-label={t("booking.editor.meetingName")} value={form.name} onChange={(event) => onChange(bookingFormWithName(form, event.target.value))} onBlur={() => setNameEditing(false)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === "Escape") setNameEditing(false); }} placeholder={t("booking.editor.newMeeting")} maxLength={120} className="min-w-0 flex-1 cursor-text bg-surface-muted text-xl font-semibold" /> : <Button type="button" variant="ghost" size="icon" onClick={() => { setActiveSection("event"); setNameEditing(true); }} className={clsx("h-auto min-w-0 flex-1 justify-start whitespace-normal break-words text-left text-xl font-semibold text-fg", activeSection === "event" ? "cursor-text bg-surface-muted px-2 py-1" : "hover:bg-transparent hover:text-accent")}>{form.name || t("booking.editor.newMeeting")}</Button>}
						<IconButton onClick={() => toggle("event")} aria-label={t("booking.editor.toggleDetails")} aria-expanded={activeSection === "event"}><ChevronDown className={clsx("h-5 w-5 transition-transform", activeSection === "event" && "rotate-180")} /></IconButton>
					</div>
					{activeSection === "event" && <div className="mt-5 space-y-4"><label className="block text-sm font-medium text-fg-body">{t("booking.editor.slug")}<Input value={form.slug} onChange={(event) => onChange({ ...form, slug: slugifyBookingName(event.target.value) })} placeholder={t("booking.editor.slugPlaceholder")} maxLength={80} className="mt-2 font-mono text-sm" /><span className="mt-1 block break-all font-mono text-xs font-normal text-fg-muted">/c/{username || t("booking.editor.yourName")}/{form.slug || t("booking.editor.eventSlug")}</span></label><label className="block text-sm font-medium text-fg-body">{t("calendar.description")}<Textarea value={form.description} onChange={(event) => onChange({ ...form, description: event.target.value })} placeholder={t("booking.editor.descriptionPlaceholder")} maxLength={2000} rows={4} className="mt-2 resize-y" /></label><fieldset><legend className="text-sm font-medium text-fg-body">{t("booking.editor.color")}</legend><div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={t("calendar.eventColor")}>{FOLDER_COLOR_OPTIONS.map((option) => <Button key={option.value} type="button" variant="ghost" size="icon" role="radio" aria-label={t(folderColorKeys[option.value])} aria-checked={form.color === option.value} onClick={() => onChange({ ...form, color: option.value })} className={clsx("flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface ring-2", form.color === option.value ? "ring-primary" : "ring-transparent hover:ring-line-strong")} style={{ backgroundColor: option.value }}>{form.color === option.value && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: "#ffffff" }} />}</Button>)}</div></fieldset></div>}
				</section>
				<section className={sectionClass}><Button type="button" variant="ghost" size="icon" onClick={() => toggle("duration")} aria-expanded={activeSection === "duration"} className={headingClass}><span>{t("booking.editor.duration")}</span><ChevronDown className={clsx("h-5 w-5 text-fg-muted transition-transform", activeSection === "duration" && "rotate-180")} /></Button>{activeSection === "duration" ? <div className="mt-4"><Select aria-label={t("booking.editor.meetingLength")} containerClassName="w-full" value={[15, 30, 45, 60].includes(form.durationMinutes) ? form.durationMinutes : "custom"} onChange={(event) => onChange({ ...form, durationMinutes: event.target.value === "custom" ? 90 : Number(event.target.value) })} className="h-10 text-sm"><option value={15}>{t("booking.editor.minutes15")}</option><option value={30}>{t("booking.editor.minutes30")}</option><option value={45}>{t("booking.editor.minutes45")}</option><option value={60}>{t("booking.editor.hour1")}</option><option value="custom">{t("booking.editor.custom")}</option></Select>{![15, 30, 45, 60].includes(form.durationMinutes) && <Input aria-label={t("booking.editor.customMinutes")} type="number" min={5} max={480} step={5} value={form.durationMinutes} onChange={(event) => onChange({ ...form, durationMinutes: Number(event.target.value) })} className="mt-3" />}</div> : <Button type="button" variant="ghost" size="icon" onClick={() => toggle("duration")} className="mt-2 flex h-auto w-full items-center justify-start gap-2 whitespace-normal p-0 text-left text-sm font-normal text-fg-muted hover:bg-transparent hover:text-fg"><Clock3 className="h-4 w-4 shrink-0" />{durationLabel(form.durationMinutes, t)}</Button>}</section>
				<section className={sectionClass}><Button type="button" variant="ghost" size="icon" onClick={() => toggle("location")} aria-expanded={activeSection === "location"} className={headingClass}><span>{t("booking.editor.location")}</span><ChevronDown className={clsx("h-5 w-5 text-fg-muted transition-transform", activeSection === "location" && "rotate-180")} /></Button>{activeSection === "location" ? <Input aria-label={t("booking.editor.location")} value={form.location} onChange={(event) => onChange({ ...form, location: event.target.value })} placeholder={t("booking.editor.locationPlaceholder")} maxLength={240} className="mt-4" /> : <Button type="button" variant="ghost" size="icon" onClick={() => toggle("location")} className="mt-2 flex h-auto w-full items-center justify-start gap-2 whitespace-normal p-0 text-left text-sm font-normal text-fg-muted hover:bg-transparent hover:text-fg"><MapPin className="h-4 w-4 shrink-0" />{form.location || t("booking.noLocation")}</Button>}</section>
				<section className={sectionClass}><Button type="button" variant="ghost" size="icon" onClick={() => toggle("availability")} aria-expanded={activeSection === "availability"} className={headingClass}><span>{t("booking.editor.availability")}</span><ChevronDown className={clsx("h-5 w-5 text-fg-muted transition-transform", activeSection === "availability" && "rotate-180")} /></Button>{activeSection === "availability" ? <div className="mt-4 space-y-4"><fieldset aria-label={t("booking.editor.availableDays")}><div className="flex flex-wrap gap-1">{WEEKDAYS.map((day) => <Button key={day} type="button" variant={form.weekdays.includes(day) ? "default" : "secondary"} size="sm" aria-label={t(`weekday.${day}` as TranslationKey)} aria-pressed={form.weekdays.includes(day)} onClick={() => onChange({ ...form, weekdays: form.weekdays.includes(day) ? form.weekdays.filter((value) => value !== day) : [...form.weekdays, day].sort() })} className="h-8 px-3 text-xs">{t(`calendar.weekdayShort.${day}` as TranslationKey)}</Button>)}</div></fieldset><div className="mt-2 flex flex-row gap-6"><p className="mt-3 text-sm font-medium text-fg-body">{t("booking.editor.times")}</p>

					<div className="flex min-w-0 flex-1 flex-col items-start space-y-2">{form.timeRanges.map((range, index) => <div key={index} className="flex w-full items-end gap-2"><label className="min-w-0 flex-1 text-xs text-fg-muted">{t("calendar.from")}<Input type="time" step={900} value={range.startTime} onChange={(event) => onChange({ ...form, timeRanges: form.timeRanges.map((item, itemIndex) => itemIndex === index ? { ...item, startTime: event.target.value } : item) })} className="mt-1 min-w-0 flex-1" /></label><label className="min-w-0 flex-1 text-xs text-fg-muted">{t("calendar.to")}<Input type="time" step={900} value={range.endTime} onChange={(event) => onChange({ ...form, timeRanges: form.timeRanges.map((item, itemIndex) => itemIndex === index ? { ...item, endTime: event.target.value } : item) })} className="mt-1 min-w-0 flex-1" /></label><IconButton aria-label={t("booking.editor.removeTime", { n: index + 1 })} disabled={form.timeRanges.length === 1} onClick={() => onChange({ ...form, timeRanges: form.timeRanges.filter((_, itemIndex) => itemIndex !== index) })} className="mb-1 disabled:opacity-30"><Trash2 className="h-4 w-4" /></IconButton></div>)}

						<Button type="button" variant="ghost" size="sm" disabled={form.timeRanges.length >= 12} onClick={() => onChange({ ...form, timeRanges: [...form.timeRanges, nextBookingTimeRange(form.timeRanges, form.durationMinutes)] })} className="mt-2 px-2 text-accent hover:text-accent-strong"><Plus className="h-4 w-4" />{t("booking.editor.addTime")}</Button>
					</div></div>
					<p className="text-xs text-fg-muted">{t("booking.editor.timesUse", { zone: form.timeZone })}</p></div> : <Button type="button" variant="ghost" size="icon" onClick={() => toggle("availability")} className="mt-2 flex h-auto w-full items-center justify-start gap-2 whitespace-normal p-0 text-left text-sm font-normal text-fg-muted hover:bg-transparent hover:text-fg"><CalendarDays className="h-4 w-4 shrink-0" />{formAvailabilityLabel(form, t)}</Button>}</section>
				<section className={sectionClass}>
					<Button type="button" variant="ghost" size="icon" onClick={() => toggle("host")} aria-expanded={activeSection === "host"} className={headingClass}><span>{t("booking.editor.host")}</span><ChevronDown className={clsx("h-5 w-5 text-fg-muted transition-transform", activeSection === "host" && "rotate-180")} /></Button>
					{activeSection === "host" ? <div className="mt-4 space-y-4">
						<div className="space-y-2">{form.hostIds.map((id) => { const host = hosts.find((item) => item.id === id); const isCurrentUser = id === currentUserId; return <div key={id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-subtle px-3 py-2">{host ? <BookingHostAvatar host={host} currentUserId={currentUserId} /> : <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-fg-muted"><UserRound className="h-4 w-4" /></span>}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-fg">{host?.name || t("booking.editor.unavailableUser")}{isCurrentUser ? t("booking.editor.you") : ""}</span><span className="block truncate text-xs text-fg-muted">{host?.email}</span></span>{!isCurrentUser && <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...form, hostIds: form.hostIds.filter((hostId) => hostId !== id) })} className="h-7 px-2 text-xs text-fg-muted hover:text-danger-text">{t("resend.remove")}</Button>}</div>; })}</div>
						{canManageHosts && <form onSubmit={(event) => { event.preventDefault(); const match = matchBookingHost(hosts, hostQuery, t); if (!match.host) { setHostError(match.error); return; } if (form.hostIds.includes(match.host.id)) { setHostError(t("booking.editor.alreadyHost")); return; } if (form.hostIds.length >= 20) { setHostError(t("booking.editor.maxHosts")); return; } onChange({ ...form, hostIds: [...form.hostIds, match.host.id] }); setHostQuery(""); setHostError(""); }}><label htmlFor="booking-host-input" className="block text-sm font-medium text-fg-body">{t("booking.editor.addHost")}</label><div className="mt-2 flex gap-2"><Input id="booking-host-input" value={hostQuery} onChange={(event) => { setHostQuery(event.target.value); setHostError(""); }} placeholder={t("booking.editor.nameOrEmail")} autoComplete="off" aria-invalid={!!hostError} aria-describedby={hostError ? "booking-host-error" : undefined} className="min-w-0 flex-1" /><Button type="submit" variant="outline" className="shrink-0">{t("booking.editor.add")}</Button></div>{hostError && <p id="booking-host-error" role="alert" className="mt-2 text-xs text-danger-text">{hostError}</p>}</form>}
					</div> : <Button type="button" variant="ghost" size="icon" onClick={() => toggle("host")} className="mt-2 flex h-auto w-full items-center justify-start gap-2 whitespace-normal p-0 text-left text-sm font-normal text-fg-muted hover:bg-transparent hover:text-fg"><span className="flex shrink-0 -space-x-1">{form.hostIds.slice(0, 3).map((id) => { const host = hosts.find((item) => item.id === id); return host ? <BookingHostAvatar key={id} host={host} currentUserId={currentUserId} size="small" /> : <span key={id} className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-muted"><UserRound className="h-3 w-3" /></span>; })}</span><span className="truncate">{form.hostIds.map((id) => hosts.find((host) => host.id === id)?.name ?? t("booking.editor.userFallback")).join(", ")}</span></Button>}
				</section>
				<section className={sectionClass}>
					<Button type="button" variant="ghost" size="icon" onClick={() => toggle("confirmation")} aria-expanded={activeSection === "confirmation"} className={headingClass}><span>{t("booking.editor.confirmation")}</span><ChevronDown className={clsx("h-5 w-5 text-fg-muted transition-transform", activeSection === "confirmation" && "rotate-180")} /></Button>
					{activeSection === "confirmation" ? <div className="mt-4 space-y-4">
						<p className="text-xs text-fg-muted">{t("booking.editor.confirmationHint")}</p>
						<label className="block text-sm font-medium text-fg-body">{t("booking.editor.confirmationSubject")}<Input value={form.confirmationSubject} onChange={(event) => onChange({ ...form, confirmationSubject: event.target.value })} placeholder={DEFAULT_CONFIRMATION_SUBJECT} maxLength={CONFIRMATION_SUBJECT_MAX} className="mt-2" /></label>
						<label className="block text-sm font-medium text-fg-body">{t("booking.editor.confirmationBody")}<Textarea ref={confirmationBodyRef} value={form.confirmationBody} onChange={(event) => onChange({ ...form, confirmationBody: event.target.value })} placeholder={DEFAULT_CONFIRMATION_BODY} maxLength={CONFIRMATION_BODY_MAX} rows={10} className="mt-2 resize-y" /></label>
						{(!form.confirmationSubject || !form.confirmationBody) && <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...form, confirmationSubject: form.confirmationSubject || DEFAULT_CONFIRMATION_SUBJECT, confirmationBody: form.confirmationBody || DEFAULT_CONFIRMATION_BODY })}>{t("booking.editor.confirmationUseDefault")}</Button>}
						<div><p className="text-xs font-medium text-fg-body">{t("booking.editor.confirmationPlaceholders")}</p><div className="mt-2 flex flex-wrap gap-1.5">{BOOKING_TEMPLATE_PLACEHOLDERS.map((name) => <Button key={name} type="button" variant="secondary" size="sm" onClick={() => insertPlaceholder(name)} className="h-7 px-2.5 font-mono text-xs">{`{${name}}`}</Button>)}</div></div>
					</div> : <Button type="button" variant="ghost" size="icon" onClick={() => toggle("confirmation")} className="mt-2 flex h-auto w-full items-center justify-start gap-2 whitespace-normal p-0 text-left text-sm font-normal text-fg-muted hover:bg-transparent hover:text-fg"><Mail className="h-4 w-4 shrink-0" />{form.confirmationSubject || form.confirmationBody ? t("booking.editor.confirmationCustom") : t("booking.editor.confirmationDefault")}</Button>}
				</section>
			</div>
			<div className="relative flex shrink-0 items-center justify-end gap-2 border-t border-line bg-surface px-4 py-3">
				{editingId && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button type="button" variant="outline" size="sm"><MoreHorizontal className="h-4 w-4" />{t("booking.editor.more")}</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" side="top">
							<DropdownMenuItem onSelect={onToggleEnabled}>{form.enabled ? t("booking.turnOff") : t("booking.turnOn")}</DropdownMenuItem>
							<DropdownMenuItem destructive onSelect={onDelete}>{t("common.delete")}</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				)}
				<Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>{t("common.cancel")}</Button>
				<Button type="button" size="sm" disabled={saving} onClick={onSave}>{saving ? t("common.saving") : editingId ? t("settings.mailbox.saveChanges") : t("booking.editor.create")}</Button>
			</div>
		</div>
	</aside>;
}
