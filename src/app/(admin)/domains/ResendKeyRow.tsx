"use client";

import ProviderApiKeyRow, { type ProviderKeyRowProps } from "./ProviderApiKeyRow";

/** The shared Resend API key, used by both the sending and receiving setup. */
export default function ResendKeyRow(props: ProviderKeyRowProps) {
	return (
		<ProviderApiKeyRow
			{...props}
			endpoint="/api/admin/resend-key"
			envName="RESEND_API_KEY"
			placeholder="re_..."
			snapshotKey="resendKey"
			labelKey="resend.key"
			removeKey="resend.remove"
			removeConfirmKey="resend.removeConfirm"
			instructionsKey="resend.keyInstructions"
		/>
	);
}
