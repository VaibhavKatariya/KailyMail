"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { Upload } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { useSelectedMailbox } from "@/components/mailbox-provider";
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input } from "@/design-system";
import type { ImportMessagesProps, ImportMessagesResult } from "./import-messages-types";
import { importMessageFiles } from "./import-messages-utils";

export function ImportMessages({ destination, sourceLabel }: ImportMessagesProps) {
	const { t } = useLanguage();
	const { selectedMailbox } = useSelectedMailbox();
	const [files, setFiles] = useState<File[]>([]);
	const [loading, setLoading] = useState(false);
	const [result, setResult] = useState<ImportMessagesResult | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!selectedMailbox?.id || files.length === 0) return;

		setLoading(true);
		setError(null);
		setResult(null);
		try {
			const nextResult = await importMessageFiles(selectedMailbox.id, files, destination);
			setResult(nextResult);
		} catch (err) {
			setError(err instanceof Error ? err.message : t("import.failed"));
		} finally {
			setLoading(false);
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<Upload className="h-4 w-4" />
					{t("import.title")}
				</CardTitle>
				<CardDescription>
					{t("import.description", { source: sourceLabel })}
				</CardDescription>
			</CardHeader>
			<CardContent>
				<form onSubmit={onSubmit} className="space-y-4">
					<Field label={t("import.filesLabel")} htmlFor="mail-import" spacing="md" hint={t("import.limits")}>
						<Input
							id="mail-import"
							type="file"
							accept=".eml,.mbox,.mbx,message/rfc822,application/mbox"
							multiple
							onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
							className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-surface-muted file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-fg"
						/>
					</Field>

					<Button type="submit" disabled={!selectedMailbox || files.length === 0 || loading}>
						{loading ? t("import.importing") : t("import.submit")}
					</Button>

					{result?.job && (
						<Alert tone="success" role="status">
							{t("importJobs.started")}
						</Alert>
					)}

					{error && (
						<Alert tone="danger" role="alert">
							{error}
						</Alert>
					)}
				</form>
			</CardContent>
		</Card>
	);
}
