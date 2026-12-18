"use client";

import { useLanguage } from "@/components/language-provider";
import { ComposeForm } from "@/components/compose/compose-form";
import { PageHeader } from "@/design-system";

export default function ComposePage() {
	const { t } = useLanguage();
	return (
		<div className="h-full overflow-auto p-8">
			<PageHeader title={t("compose.pageTitle")} description={t("compose.pageDescription")} className="mb-6" />
			<ComposeForm mode="page" />
		</div>
	);
}
