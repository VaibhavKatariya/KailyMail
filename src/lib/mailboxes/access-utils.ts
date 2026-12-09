import type { AppDatabase } from "@/db";
import { getFeatureConfig } from "@/lib/features/config";

/** Returns whether shared mailboxes are enabled in the KailyMail feature configuration. */
export async function isTeamMailboxSharingEnabled(_db?: AppDatabase): Promise<boolean> {
	return getFeatureConfig().sharedMailboxes;
}
