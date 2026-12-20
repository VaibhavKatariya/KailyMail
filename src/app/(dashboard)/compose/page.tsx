"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { ComposeForm } from "@/components/compose/compose-form";
import { PageHeader } from "@/design-system";
import { parseMailtoUri } from "@/lib/compose/mailto";

function ComposeFromSearchParams() {
	const searchParams = useSearchParams();
	const rawMailto = searchParams.get("mailto");
	const parsedMailto = useMemo(() => parseMailtoUri(rawMailto), [rawMailto]);

	return <ComposeForm mode="page" initialMailto={parsedMailto} mailtoKey={rawMailto} />;
}

export default function ComposePage() {
	const { t } = useLanguage();
	return (
		<div className="h-full overflow-auto p-8">
			<PageHeader title={t("compose.pageTitle")} description={t("compose.pageDescription")} className="mb-6" />
			<Suspense fallback={<ComposeForm mode="page" />}>
				<ComposeFromSearchParams />
			</Suspense>
		</div>
	);
}
