import { inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarEvents } from "@/db/schema";
import { newId } from "@/lib/ids";
import type { BookingEventRecord } from "./types";

const COLUMNS = [
	"id", "user_id", "mailbox_id", "title", "description", "location", "attendees", "color", "repeat", "repeat_days",
	"excluded_occurrences", "time_zone", "starts_at", "ends_at", "created_at", "updated_at",
];

/**
 * Inserts one calendar event per host, but only when none of the hosts is busy, in a single statement so two
 * guests cannot take the same slot. Unanswered invitations (response_status needs-action) do not block, matching
 * availableBookingSlots, so every offered slot can be booked. Returns whether every host was booked.
 *
 * Verifies the inserted IDs instead of comparing `meta.changes === hostIds.length`, because Cloudflare D1's
 * `meta.changes` includes rows written by triggers (such as `dav_changes_calendar_events_ai`).
 */
export async function createBookedCalendarEvents(env: CloudflareEnv, event: BookingEventRecord, guestName: string, guestEmail: string, startsAt: string, endsAt: string, guestEmails: string[] = [], notes = ""): Promise<boolean> {
	const hostIds = event.hostIds;
	const startSeconds = Math.floor(new Date(startsAt).getTime() / 1000);
	const endSeconds = Math.floor(new Date(endsAt).getTime() / 1000);
	const nowSeconds = Math.floor(Date.now() / 1000);
	const requestedHosts = hostIds.map((hostId) => ({ hostId, eventId: newId("evt") }));
	const requested = sql.join(requestedHosts.map(({ hostId, eventId }) => sql`select ${hostId} as host_id, ${eventId} as event_id`), sql` union all `);
	const hostList = sql.join(hostIds.map((id) => sql`${id}`), sql`, `);
	const columns = sql.join(COLUMNS.map((name) => sql.identifier(name)), sql`, `);
	const description = [`Booked by ${guestName} (${guestEmail})`, notes].filter(Boolean).join("\n\n");
	const db = getDb(env);
	const result = await db.run(sql`insert into ${calendarEvents} (${columns})
		select requested_hosts.event_id, requested_hosts.host_id, null, ${`${event.name} with ${guestName}`}, ${description}, ${event.location},
			${JSON.stringify([guestEmail, ...guestEmails])}, ${event.color}, 'none', '[]', '[]', ${event.timeZone}, ${startSeconds}, ${endSeconds}, ${nowSeconds}, ${nowSeconds}
		from (${requested}) requested_hosts
		where (select count(*) from ${calendarEvents} busy where busy.${sql.identifier("user_id")} in (${hostList}) and busy.${sql.identifier("repeat")} = 'none'
			and (busy.${sql.identifier("response_status")} is null or busy.${sql.identifier("response_status")} <> 'needs-action')
			and busy.${sql.identifier("starts_at")} < ${endSeconds} and busy.${sql.identifier("ends_at")} > ${startSeconds}) = 0`);
	const changes = (result as unknown as { meta: { changes: number } }).meta.changes;
	if (changes <= 0) return false;
	const inserted = await db
		.select({ id: calendarEvents.id })
		.from(calendarEvents)
		.where(inArray(calendarEvents.id, requestedHosts.map((host) => host.eventId)));
	return inserted.length === hostIds.length;
}
