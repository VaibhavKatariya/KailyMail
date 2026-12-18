"use client";

import { useEffect, useState } from "react";
import packageMetadata from "../../package.json";
import { CheckCircle2, CircleX, Database } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Alert, Badge, Button, Panel, Skeleton } from "@/design-system";
import { applyDatabaseMigrations, getMigrationStatus } from "./admin-update-card-utils";
import type { MigrationStatusResponse } from "./admin-update-card-types";

export function AdminUpdateCard() {
	const { t } = useLanguage();
	const [migrationError, setMigrationError] = useState("");
	const [migrationStatus, setMigrationStatus] = useState<MigrationStatusResponse>();
	const [isCheckingMigrations, setIsCheckingMigrations] = useState(true);
	const [isMigrating, setIsMigrating] = useState(false);

	useEffect(() => {
		let isActive = true;

		getMigrationStatus()
			.then((databaseStatus) => {
				if (isActive) setMigrationStatus(databaseStatus);
			})
			.catch((statusError) => {
				if (isActive) {
					setMigrationError(statusError instanceof Error ? statusError.message : t("update.migrationCheckFailed"));
				}
			})
			.finally(() => {
				if (isActive) setIsCheckingMigrations(false);
			});

		return () => {
			isActive = false;
		};
	}, [t]);

	async function handleMigrate() {
		setMigrationError("");
		setIsMigrating(true);
		try {
			setMigrationStatus(await applyDatabaseMigrations());
		} catch (migrationFailure) {
			setMigrationError(
				migrationFailure instanceof Error ? migrationFailure.message : t("update.migrateFailed"),
			);
		} finally {
			setIsMigrating(false);
		}
	}

	return (
		<Panel className="space-y-5">
			<div className="flex items-center gap-4">
				<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle text-fg">
					<Database className="h-5 w-5" />
				</div>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="text-base font-semibold text-fg">{t("update.updateDatabase")}</h2>
						<Badge variant="outline">KailyMail v{packageMetadata.version}</Badge>
					</div>
					<p className="mt-1 text-sm text-fg-muted">
						{t("update.description")}
					</p>
				</div>
			</div>

			{(isCheckingMigrations || migrationStatus) && (
				<div className="divide-y divide-line-subtle overflow-hidden rounded-xl border border-line-subtle">
					{isCheckingMigrations && (
						<div className="flex items-center gap-3 px-4 py-4">
							<Skeleton className="h-4 w-4 rounded-full" />
							<Skeleton className="h-4 w-44" />
						</div>
					)}

					{!isCheckingMigrations && !!migrationStatus?.pending.length && !migrationStatus.unknown.length && (
						<div className="flex items-center gap-3 px-4 py-4">
							<Database className={`h-4 w-4 shrink-0 text-warning ${isMigrating ? "animate-pulse" : ""}`} />
							<p className="text-sm text-fg-body">
								{t("update.pendingMigrations", { count: migrationStatus.pending.length })}
							</p>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={handleMigrate}
								disabled={isMigrating}
								className="ml-auto shrink-0 text-accent hover:text-accent-strong"
							>
								{isMigrating ? t("update.updatingDatabase") : t("update.updateDatabase")}
							</Button>
						</div>
					)}

					{!isCheckingMigrations && !!migrationStatus?.unknown.length && (
						<div className="flex items-center gap-3 px-4 py-4 text-sm text-danger-text">
							<CircleX className="h-4 w-4 shrink-0" />
							{t("update.deployMatching")}
						</div>
					)}

					{!isCheckingMigrations && migrationStatus?.ready && (
						<div className="flex items-center gap-3 px-4 py-4">
							<CheckCircle2 className="h-4 w-4 shrink-0 text-success-accent" />
							<p className="text-sm text-fg-body">{t("update.databaseUpToDate")}</p>
						</div>
					)}
				</div>
			)}

			{migrationError && <Alert tone="danger" role="alert">{migrationError}</Alert>}
		</Panel>
	);
}
