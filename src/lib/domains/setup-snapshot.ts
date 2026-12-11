import { AWS_IAM_POLICY } from "@/lib/aws/validate";
import { getAwsConfigStatus } from "@/lib/aws/config";
import { readSavedProviderStates } from "@/lib/domains/provider-state";
import type { DomainSetupSnapshot } from "@/lib/domains/setup-snapshot-types";
import type { DomainRow } from "@/lib/domains/types";
import { getBrevoKeyStatus, getResendKeyStatus } from "@/lib/email/outbound-provider";

/** Read from the database and environment only. The key sources and AWS details are for the primary administrator. */
export async function getDomainSetupSnapshot(env: CloudflareEnv, domain: DomainRow, primaryAdmin: boolean): Promise<DomainSetupSnapshot> {
	const [states, resendKey, brevoKey, aws] = await Promise.all([
		readSavedProviderStates(env, domain),
		getResendKeyStatus(env),
		getBrevoKeyStatus(env),
		primaryAdmin ? getAwsConfigStatus(env) : null,
	]);
	if (!primaryAdmin) delete states["aws-report"];
	return {
		states,
		resendKey: { configured: resendKey.configured, source: primaryAdmin ? resendKey.source : null },
		brevoKey: { configured: brevoKey.configured, source: primaryAdmin ? brevoKey.source : null },
		aws: aws ? { status: aws, policy: AWS_IAM_POLICY } : null,
	};
}
