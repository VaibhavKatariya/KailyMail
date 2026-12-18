import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Button, Input, Label, Panel } from "@/design-system";
import { getBackupRecoverySecret } from "@/lib/backups/recovery";
import { getEnv } from "@/lib/cloudflare";
import type { BackupRecoveryPageProps } from "./types";

export const dynamic = "force-dynamic";

export default async function BackupRecoveryPage({ searchParams }: BackupRecoveryPageProps) {
	if (!getBackupRecoverySecret(getEnv())) notFound();
	const { result } = await searchParams;

	return (
		<div className="min-h-dvh bg-canvas px-4 py-12 text-fg">
			<main className="mx-auto max-w-md">
				<Panel radius="2xl" className="space-y-4 shadow-whisper">
					<h1 className="text-xl font-semibold tracking-tight text-fg">Recover a failed restore</h1>
					{result === "recovered" ? (
						<>
							<Alert tone="success" role="status">Recovery completed. Remove the recovery secret from your environment.</Alert>
							<Button asChild className="w-full"><Link href="/">Return to sign in</Link></Button>
						</>
					) : (
						<>
							<p className="text-sm text-fg-muted">Recover the safety copy made just before the failed restore.</p>
							{result === "unavailable" && <Alert tone="danger" role="alert">Recovery is unavailable or the secret is incorrect.</Alert>}
							{result === "failed" && <Alert tone="danger" role="alert">Recovery failed. Check the server logs before trying again.</Alert>}
							<form action="/api/backups/recover" method="post" className="space-y-4">
								<div className="space-y-2">
									<Label htmlFor="backup-recovery-secret">Recovery secret</Label>
									<Input id="backup-recovery-secret" name="secret" type="password" autoComplete="off" minLength={32} maxLength={256} required />
								</div>
								<Button type="submit" className="w-full">Restore safety copy</Button>
							</form>
						</>
					)}
				</Panel>
			</main>
		</div>
	);
}
