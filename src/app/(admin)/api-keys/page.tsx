"use client";

import { mobilePrimaryActionClass } from "@/components/page-header-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Copy, KeyRound, Plus, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import {
	Alert,
	Badge,
	Button,
	Checkbox,
	confirmDestructive,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
	EmptyState,
	Input,
	Label,
	List,
	ListRow,
	PageHeader,
	Panel,
} from "@/design-system";
import { SectionRowSkeleton } from "@/components/page-skeletons";
import { McpAgentInstructions } from "@/components/settings/mcp-agent-instructions";
import { authFetch } from "@/lib/auth/client";
import { requestError } from "@/lib/http/client-error";
import { useSecurityStatus } from "@/components/settings/security-status-store";
import { StepUpDialog } from "@/components/settings/step-up-dialog";
import type { AdminApiKeyScope } from "@/lib/api/scopes-types";
import type { ApiKey } from "./types";
import { ADMIN_KEY_PERMISSIONS, parseApiKeyScopes } from "./utils";

export default function ApiKeysPage() {
	const { t } = useLanguage();
	const qc = useQueryClient();
	const [name, setName] = useState("");
	const [scopes, setScopes] = useState<AdminApiKeyScope[]>(["domains"]);
	const [mcpAllowed, setMcpAllowed] = useState(false);
	const [createdMcpAllowed, setCreatedMcpAllowed] = useState(false);
	const [newKey, setNewKey] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);
	const [createOpen, setCreateOpen] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const { status } = useSecurityStatus();

	const { data, isLoading } = useQuery({
		queryKey: ["admin-api-keys"],
		queryFn: async () => {
			const res = await authFetch("/api/admin/api-keys");
			if (!res.ok) throw new Error(t("adminKeys.loadFailed"));
			return (await res.json()) as { apiKeys: ApiKey[] };
		},
	});

	const create = useMutation({
		mutationFn: async (stepUpToken: string) => {
			// A 401 here means the confirmation was refused, not that the session ended.
			const res = await authFetch("/api/admin/api-keys", {
				method: "POST",
				redirectOnUnauthorized: false,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ name: name.trim(), scopes, mcpAllowed, stepUpToken }),
			});
			const json = (await res.json()) as { key?: string; error?: unknown; code?: unknown };
			if (!res.ok || !json.key) throw requestError(json, t("apiKeys.createFailed"));
			setNewKey(json.key ?? null);
			setCreatedMcpAllowed(mcpAllowed);
			setCopied(false);
			setName("");
		},
		onSuccess: () => {
			setScopes(["domains"]);
			qc.invalidateQueries({ queryKey: ["admin-api-keys"] });
		},
	});
	const revoke = useMutation({
		mutationFn: async (id: string) => {
			const res = await authFetch(`/api/admin/api-keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
			if (!res.ok) throw new Error(t("adminKeys.revokeFailed"));
		},
		onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-api-keys"] }),
	});

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between gap-4">
				<PageHeader eyebrow="API Keys" title={t("admin.section.apiKeysTitle")} />
				<Dialog open={createOpen} onOpenChange={(open) => { if (create.isPending) return; setCreateOpen(open); if (!open) { setNewKey(null); setCopied(false); } }}>
					<DialogTrigger asChild>
						<Button className={mobilePrimaryActionClass}>
							<Plus className="h-4 w-4" />
							{t("apiKeys.new")}
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{newKey ? t("apiKeys.createdTitle") : t("apiKeys.createTitle")}</DialogTitle>
							<DialogDescription>{newKey ? t("apiKeys.copyNow") : t("apiKeys.nameAndAccess")}</DialogDescription>
						</DialogHeader>
						{!newKey && <div className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="admin-key-name">{t("apiKeys.keyName")}</Label>
							<Input id="admin-key-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder={t("adminKeys.namePlaceholder")} />
						</div>
						<label className="flex items-start gap-3 text-sm"><Checkbox checked={mcpAllowed} onChange={(event) => setMcpAllowed(event.target.checked)} /><span><strong className="text-fg">{t("apiKeys.allowMcp")}</strong><span className="mt-1 block text-fg-muted">{t("adminKeys.allowMcpHint")}</span></span></label>
						<fieldset className="space-y-2">
							<legend className="text-sm font-medium text-fg">{t("apiKeys.permissions")}</legend>
							<div className="space-y-2">
								{ADMIN_KEY_PERMISSIONS.map((scope) => (
									<label key={scope.value} className="flex items-start gap-3 text-sm">
										<Checkbox
											checked={scopes.includes(scope.value)}
											className="mt-1"
											onChange={(event) =>
												setScopes((current) =>
													event.target.checked
														? [...current, scope.value]
														: current.filter((item) => item !== scope.value),
												)
											}
										/>
										<span><strong className="text-fg">{t(scope.labelKey)}</strong><span className="block text-fg-muted">{t(scope.descriptionKey)}</span></span>
									</label>
								))}
							</div>
						</fieldset>
						{create.isError && (
							<Alert tone="danger" role="alert">{(create.error as Error).message}</Alert>
						)}
						<Button
							onClick={() => setConfirming(true)}
							disabled={!name.trim() || scopes.length === 0 || create.isPending}
						>
							{create.isPending ? t("accounts.creating") : t("adminKeys.createKey")}
						</Button>
						</div>}
						{newKey && <div className="space-y-3 rounded-xl border border-line bg-surface-subtle p-4"><code className="block break-all rounded-md border border-line bg-surface p-2 font-mono text-xs text-fg">{newKey}</code>{createdMcpAllowed && <McpAgentInstructions mode="admin" apiKey={newKey} />}<div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(newKey).then(() => setCopied(true))}><Copy className="h-4 w-4" />{copied ? t("common.copied") : t("apiKeys.copyKey")}</Button><Button type="button" size="sm" variant="ghost" onClick={() => { setCreateOpen(false); setNewKey(null); setCopied(false); }}>{t("common.done")}</Button></div></div>}
					</DialogContent>
				</Dialog>
				<StepUpDialog
					open={confirming}
					hasPassword={status?.passwordSet ?? false}
					hasPasskey={(status?.passkeys.length ?? 0) > 0}
					requireSecondFactor={status?.requireSecondFactor ?? false}
					totpEnabled={status?.totpEnabled ?? false}
					action="api_key.create"
					onOpenChange={setConfirming}
					onAuthorized={async (stepUpToken) => { await create.mutateAsync(stepUpToken); }}
				/>
			</div>
			<section className="space-y-3">
				{revoke.isError && <Alert tone="danger" role="alert">{revoke.error.message}</Alert>}
				{isLoading && (
					<SectionRowSkeleton />
				)}
				{!isLoading && (data?.apiKeys ?? []).length === 0 && (
					<Panel padding="md">
						<EmptyState className="py-2 text-left text-sm">
							{t("apiKeys.none")}
						</EmptyState>
					</Panel>
				)}
				<List>
					{(data?.apiKeys ?? []).map((key) => (
						<ListRow
							key={key.id}
							className="px-5 py-4"
						>
							<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle text-fg">
								<KeyRound className="h-5 w-5" />
							</span>
							<span className="min-w-0 flex-1 space-y-2">
								<span className="flex min-w-0 flex-wrap items-center gap-2"><strong className="truncate text-sm font-semibold text-fg">{key.name}</strong>{key.kind === "mcp" && <Badge variant="outline">MCP</Badge>}</span>
								<span className="block truncate font-mono text-xs text-fg-muted">{key.prefix}...</span>
								<span className="flex flex-wrap gap-1">
									{parseApiKeyScopes(key.scopes).map((scope) => (
										<Badge key={scope} variant="outline" className="font-mono">
											{scope}
										</Badge>
									))}
								</span>
							</span>
						<Button type="button" size="sm" variant="outline" disabled={revoke.isPending} onClick={async () => { if (await confirmDestructive(t("apiKeys.revokeConfirm", { name: key.name }))) revoke.mutate(key.id); }}><Trash2 className="h-4 w-4" />{t("common.revoke")}</Button>
						</ListRow>
					))}
				</List>
			</section>
		</div>
	);
}
