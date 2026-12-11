"use client";

import ProviderApiKeyRow, { type ProviderKeyRowProps } from "./ProviderApiKeyRow";

/** The shared Brevo API key, overridden by BREVO_API_KEY when set in the environment. */
export default function BrevoKeyRow(props: ProviderKeyRowProps) {
	return (
		<ProviderApiKeyRow
			{...props}
			endpoint="/api/admin/brevo-key"
			envName="BREVO_API_KEY"
			placeholder="xkeysib-..."
			snapshotKey="brevoKey"
			labelKey="brevo.key"
			removeKey="resend.remove"
			removeConfirmKey="brevo.removeConfirm"
			instructionsKey="brevo.keyInstructions"
		/>
	);
}
