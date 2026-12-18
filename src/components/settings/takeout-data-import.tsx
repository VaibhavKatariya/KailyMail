"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Alert, Field, Input } from "@/design-system";
import { useCurrentUser } from "@/hooks/use-current-user";
import { scanTakeoutData } from "@/lib/import/takeout-data-utils";
import type { TakeoutScan } from "@/lib/import/takeout-data-types";
import { isZipSupported } from "@/lib/import/zip-utils";
import { TakeoutCalendarCard } from "./takeout-calendar-card";
import { TakeoutContactsCard } from "./takeout-contacts-card";
import { TakeoutDriveCard } from "./takeout-drive-card";

/** Import Google Calendar, Contacts and Drive from a Takeout export. The files are read in the browser; only parsed events and contacts, and the Drive files themselves, are uploaded. */
export function TakeoutDataImport() {
	const { t } = useLanguage();
	// The server answers 403 when an admin switched Calendar off; say so up front instead of after a scan.
	const user = useCurrentUser();
	const calendarOff = user?.calendarEnabled === false;
	const driveOff = user?.driveEnabled === false;
	const hasDrive = (scan: TakeoutScan) => scan.drive.files.length > 0;
	const [scan, setScan] = useState<TakeoutScan | null>(null);
	const [scanning, setScanning] = useState(false);
	const [scanId, setScanId] = useState(0);
	const [error, setError] = useState<string | null>(null);

	async function onFiles(files: File[]) {
		setScan(null);
		setError(null);
		if (files.length === 0) return;
		if (!isZipSupported() && files.some((file) => /\.zip$/i.test(file.name))) {
			setError(t("importPage.takeoutDataUnsupported"));
			return;
		}
		setScanning(true);
		try {
			setScan(await scanTakeoutData(files));
			setScanId((id) => id + 1);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setScanning(false);
		}
	}

	const notice = (key: Parameters<typeof t>[0], files: string[]) => files.length > 0 && (
		<Alert tone="warning">{t(key, { files: files.join(", ") })}</Alert>
	);

	return (
		<div className="space-y-4">
			<Field label={t("importPage.takeoutFiles")} htmlFor="takeout-data-files" spacing="md" hint={t("importPage.takeoutDataHint")}>
				<Input
					id="takeout-data-files"
					type="file"
					accept=".zip,.ics,.vcf,.csv,application/zip,text/calendar,text/vcard,text/csv"
					multiple
					onChange={(event) => void onFiles(Array.from(event.target.files ?? []))}
					className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-surface-muted file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-fg"
				/>
			</Field>
			{calendarOff && (!scan || scan.calendars.length > 0) && <Alert tone="warning" role="status">{t("importPage.takeoutDataCalendarOff")}</Alert>}
			{driveOff && (!scan || hasDrive(scan)) && <Alert tone="warning" role="status">{t("importPage.takeoutDriveOff")}</Alert>}
			{scanning && <p className="text-xs text-fg-muted" aria-live="polite">{t("importPage.preparing")}</p>}
			{scan && (
				<>
					{notice("importPage.takeoutDataTooLarge", scan.tooLarge)}
					{notice("importPage.takeoutDataUnreadable", scan.unreadable)}
					{notice("importPage.takeoutDataIgnored", scan.ignored)}
					{scan.calendars.length > 0 && !calendarOff && <TakeoutCalendarCard key={`calendar-${scanId}`} sources={scan.calendars} />}
					{scan.contacts.length > 0 && <TakeoutContactsCard key={`contacts-${scanId}`} sources={scan.contacts} />}
					{hasDrive(scan) && !driveOff && <TakeoutDriveCard key={`drive-${scanId}`} drive={scan.drive} />}
					{scan.calendars.length === 0 && scan.contacts.length === 0 && !hasDrive(scan) && <p className="rounded-lg border border-line bg-surface-subtle px-4 py-3 text-sm text-fg-secondary">{t("importPage.takeoutDataNothing")}</p>}
				</>
			)}
			{error && <Alert tone="danger" role="alert">{error}</Alert>}
		</div>
	);
}
