import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth/client";
import type { DnsStatusSummary, Domain, DomainPlatform } from "./types";

export function useDomainList() {
	return useQuery({
		queryKey: ["domains"],
		queryFn: async () => {
			const res = await authFetch("/api/domains?includeDns=true");
			return (await res.json()) as {
				domains: Domain[];
				dns: Record<string, DnsStatusSummary>;
				canSetPrimary?: boolean;
				platform?: DomainPlatform;
			};
		},
	});
}
