"use client";

import { Plus, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, Checkbox, IconButton, InfoRow, Input, Select } from "@/design-system";
import type { AccountAliasesProps } from "./types";

export function AccountAliases({ domains, domainId, username, useAllDomains, onUseAllDomainsChange, aliases, onAliasesChange }: AccountAliasesProps) {
	const { t } = useLanguage();
	const availableDomains = domains.filter((domain) => domain.status === "active");
	return (
		<div className="space-y-4 border-t border-line-subtle pt-4">
			<InfoRow asChild>
				<label className="cursor-pointer">
					<Checkbox checked={useAllDomains} onChange={(event) => onUseAllDomainsChange(event.target.checked)} />
					<span>
						<span className="block text-sm font-medium text-fg">{t("aliases.useAll")}</span>
						<span className="mt-1 block text-sm text-fg-muted">
							{t("aliases.useAllHint")}
						</span>
					</span>
				</label>
			</InfoRow>
			<div className="space-y-3">
				<div>
					<p className="text-sm font-medium text-fg">{t("aliases.additional")} <span className="font-normal text-fg-muted">{t("aliases.optional")}</span></p>
					<p className="mt-1 text-sm text-fg-muted">{t("aliases.hint")}</p>
				</div>
				{aliases.map((alias, index) => (
					<div key={alias.id} className="flex items-center gap-2">
						<div className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-line bg-surface focus-within:border-line-strong focus-within:ring-2 focus-within:ring-focus/20">
							<Input
								aria-label={t("aliases.usernameLabel", { n: index + 1 })}
								value={alias.localPart}
								onChange={(event) => onAliasesChange(aliases.map((item) => item.id === alias.id ? { ...item, localPart: event.target.value } : item))}
								placeholder={t("accounts.username")}
								className="min-w-0 flex-1 rounded-none border-0 font-mono shadow-none focus-visible:ring-0"
								pattern="[a-zA-Z0-9._%+\-]+"
								maxLength={64}
								required
							/>
							<span className="text-sm text-fg-muted">@</span>
							<Select
								aria-label={t("aliases.domainLabel", { n: index + 1 })}
								value={alias.domainId}
								onChange={(event) => onAliasesChange(aliases.map((item) => item.id === alias.id ? { ...item, domainId: event.target.value } : item))}
								containerClassName="min-w-0 flex-1 self-stretch rounded-none border-0 bg-transparent px-0 focus-within:ring-0"
								className="min-w-0 rounded-none border-0 bg-transparent px-2 font-mono text-sm shadow-none"
								required
							>
								{availableDomains.map((domain) => <option key={domain.id} value={domain.id}>{domain.hostname}</option>)}
							</Select>
						</div>
						<IconButton type="button" aria-label={t("aliases.remove", { n: index + 1 })} onClick={() => onAliasesChange(aliases.filter((item) => item.id !== alias.id))}>
							<Trash2 className="h-4 w-4" />
						</IconButton>
					</div>
				))}
				<Button type="button" variant="outline" disabled={!availableDomains.length} onClick={() => onAliasesChange([
					...aliases,
					{ id: crypto.randomUUID(), localPart: username.trim(), domainId: (availableDomains.find((domain) => domain.id !== domainId) ?? availableDomains[0]).id },
				])}>
					<Plus className="h-4 w-4" /> {t("aliases.add")}
				</Button>
			</div>
		</div>
	);
}
