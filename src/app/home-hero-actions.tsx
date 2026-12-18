"use client";

import Link from "next/link";
import { ArrowRight } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import { useHomeAuth } from "./home-auth";

export function HomeHeroActions() {
	const { t } = useLanguage();
	const hasUser = !!useHomeAuth();

	return (
		<div className="mt-8 flex flex-col gap-3 sm:flex-row">
			<Button variant="pill" size="lg" asChild>
				<Link href={hasUser ? "/inbox" : "/setup"}>
					{hasUser ? t("home.openDashboard") : t("home.createAccount")}
					<ArrowRight className="h-4 w-4" />
				</Link>
			</Button>
			<Button variant="pillOutline" size="lg" asChild>
				<Link href={hasUser ? "/inbox" : "/login"}>
					{hasUser ? t("home.viewInbox") : t("home.logIn")}
				</Link>
			</Button>
		</div>
	);
}
