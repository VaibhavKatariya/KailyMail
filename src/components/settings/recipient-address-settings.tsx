"use client";

import { useState } from "react";
import { useShowFullRecipientAddresses } from "@/components/messages/use-show-full-recipient-addresses";
import { useLanguage } from "@/components/language-provider";
import { Alert, InfoRow, Skeleton, Switch } from "@/design-system";

export function RecipientAddressSettings() {
	const { t } = useLanguage();
	const { enabled, error, isLoading, setEnabled } = useShowFullRecipientAddresses();
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);

	return (
		<div>
			<InfoRow asChild>
				<label>
					<span className="flex-1">
						<span className="block text-sm font-medium text-fg">{t("settings.recipient.title")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("settings.recipient.description")}
						</span>
					</span>
					{isLoading ? <Skeleton className="h-6 w-11 rounded-full" /> : <Switch
						checked={enabled}
						disabled={isLoading || saving}
						onCheckedChange={(next) => {
							setSaving(true);
							setSaveError(null);
							void setEnabled(next)
								.catch((updateError) => setSaveError(updateError instanceof Error ? updateError.message : t("settings.recipient.failed")))
								.finally(() => setSaving(false));
						}}
						aria-label={t("settings.recipient.title")}
					/>}
				</label>
			</InfoRow>
			{(saveError || error) && <Alert tone="danger" role="alert" className="mt-2">{saveError || error}</Alert>}
		</div>
	);
}
