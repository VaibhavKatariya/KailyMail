"use client";

import { cn } from "@/lib/utils";
import { useSettingsHeaderClass } from "@/components/settings/settings-heading";
import { mobilePrimaryActionClass } from "@/components/page-header-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { useSettingsModal } from "@/components/settings/settings-modal-context";
import {
	Alert,
	Badge,
	Button,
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
	Panel,
	Select,
} from "@/design-system";
import { SectionRowSkeleton } from "@/components/page-skeletons";
import { clearMailboxesCache } from "@/components/mailbox-provider-utils";
import { ProgressiveAvatarImage } from "@/components/progressive-avatar-image";
import { authFetch } from "@/lib/auth/client";
import type { CurrentAccountResponse, Domain, MailboxOwner, MailboxesResponse } from "./types";
import { formatAccountDateTime } from "../accounts/utils";
import { getMailboxAddress, getMailboxesBase, getMailboxName } from "./utils";

const COLUMNS = "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]";
const STATUS_STYLES = {
	active: "border-success-line bg-success-tint text-success",
	disabled: "border-line bg-surface-muted text-fg-muted",
	pendingDeletion: "border-danger-line bg-danger-tint text-danger-text",
};

export default function MailboxesPage() {
	const headerClass = useSettingsHeaderClass();
	const { t } = useLanguage();
	const qc = useQueryClient();
	const router = useRouter();
	const settingsModal = useSettingsModal();
	const routeBase = getMailboxesBase(usePathname());
	const base = settingsModal?.mailboxesBase ?? routeBase;
	const [displayName, setDisplayName] = useState("");
	const [localPart, setLocalPart] = useState("");
	const [domainId, setDomainId] = useState("");
	const [ownerUserId, setOwnerUserId] = useState("");
	const [mailboxType, setMailboxType] = useState<"personal" | "shared">("personal");
	const [createOpen, setCreateOpen] = useState(false);

	const account = useQuery({
		queryKey: ["auth", "me"],
		queryFn: async () => {
			const res = await authFetch("/api/auth/me", { redirectOnUnauthorized: false });
			return (await res.json()) as CurrentAccountResponse;
		},
	});

	// Prefill empty create fields with the signed-in account when the dialog opens or the account loads.
	const accountUserId = account.data?.user?.id;
	const accountUserName = account.data?.user?.name;
	const [prefilledFor, setPrefilledFor] = useState({ accountUserId, accountUserName, createOpen });
	if (prefilledFor.accountUserId !== accountUserId || prefilledFor.accountUserName !== accountUserName || prefilledFor.createOpen !== createOpen) {
		setPrefilledFor({ accountUserId, accountUserName, createOpen });
		if (createOpen) {
			setDisplayName(displayName || accountUserName?.trim() || "");
			setOwnerUserId(ownerUserId || accountUserId || "");
		}
	}

	const accounts = useQuery({
		queryKey: ["accounts", "mailbox-owners"],
		queryFn: async () => {
			const res = await authFetch("/api/accounts");
			if (!res.ok) return { accounts: [] as MailboxOwner[] };
			return (await res.json()) as { accounts: MailboxOwner[] };
		},
		enabled: createOpen,
	});

	const domains = useQuery({
		queryKey: ["domains"],
		queryFn: async () => {
			const res = await authFetch("/api/domains");
			return (await res.json()) as { domains: Domain[] };
		},
	});

	const mailboxes = useQuery({
		queryKey: ["mailboxes"],
		queryFn: async () => {
			const res = await authFetch("/api/mailboxes");
			return (await res.json()) as MailboxesResponse;
		},
	});

	// The domain list puts the primary domain first, so it is the preselected one.
	const selectedDomainId = domainId || (domains.data?.domains?.[0]?.id ?? "");

	const create = useMutation({
		mutationFn: async () => {
			const res = await authFetch("/api/mailboxes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					domainId: selectedDomainId,
					...(mailboxType === "personal" ? { ownerUserId } : {}),
					localPart,
					displayName: displayName.trim(),
					type: mailboxType,
				}),
			});
			const json = (await res.json()) as { id?: string; error?: string };
			if (!res.ok) throw new Error(json.error ?? t("mailboxes.failed"));
			setDisplayName("");
			setLocalPart("");
			setDomainId("");
			setOwnerUserId("");
			return json.id;
		},
		onSuccess: (mailboxId) => {
			clearMailboxesCache();
			setCreateOpen(false);
			qc.invalidateQueries({ queryKey: ["mailboxes"] });
			if (mailboxType === "shared" && mailboxId) router.push(`${base}/${mailboxId}`);
			setMailboxType("personal");
		},
	});

	const domainMap = new Map(
		(domains.data?.domains ?? []).map((d) => [d.id, d.hostname]),
	);
	const mailboxOwners = [...(accounts.data?.accounts ?? [])];
	if (account.data?.user?.id && !mailboxOwners.some((owner) => owner.id === account.data?.user?.id)) {
		mailboxOwners.unshift({
			id: account.data.user.id,
			email: account.data.user.email ?? "",
			name: account.data.user.name ?? account.data.user.email ?? t("mailboxes.currentAccount"),
			role: "admin",
		});
	}

	return (
		<div className="space-y-6">
			<div className={cn("flex items-center justify-end gap-4", headerClass)}>
				<h1 className={settingsModal ? "mr-auto text-xl font-semibold tracking-tight text-fg" : "mr-auto text-2xl font-semibold tracking-tight text-fg md:text-3xl"}>{t("mailboxes.title")}</h1>
				<Dialog open={createOpen} onOpenChange={setCreateOpen}>
					<DialogTrigger asChild>
						<Button className={mobilePrimaryActionClass}>
							<Plus className="h-4 w-4" />
							{t("mailboxes.new")}
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{t("mailboxes.createTitle")}</DialogTitle>
							<DialogDescription>{t("mailboxes.createDescription")}</DialogDescription>
						</DialogHeader>
						<div className="space-y-4">
							{mailboxes.data?.canCreateShared && (
								<div className="flex flex-col gap-2">
									<Label htmlFor="mailbox-type">{t("mailboxes.type")}</Label>
									<Select
										id="mailbox-type"
										className="py-2"
										value={mailboxType}
										onChange={(event) => setMailboxType(event.target.value as "personal" | "shared")}
									>
										<option value="personal">{t("mailboxes.personalInbox")}</option>
										<option value="shared">{t("mailboxes.sharedInbox")}</option>
									</Select>
								</div>
							)}
							{mailboxType === "personal" ? (
							<div className="flex flex-col gap-2">
								<Label htmlFor="mailbox-owner">{t("mailboxes.account")}</Label>
								<Select
									id="mailbox-owner"
									className="py-2"
									value={ownerUserId}
									onChange={(event) => {
										const owner = mailboxOwners.find((item) => item.id === event.target.value);
										setOwnerUserId(event.target.value);
										if (owner) setDisplayName(owner.name);
									}}
								>
									{mailboxOwners.map((owner) => (
										<option key={owner.id} value={owner.id}>
											{owner.name} ({owner.email})
										</option>
									))}
								</Select>
							</div>
							) : (
								<p className="rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-fg-body">
									{t("mailboxes.sharedHint")}
								</p>
							)}
							<div className="flex flex-col gap-2">
								<Label htmlFor="mailbox-name">{t("common.name")}</Label>
								<Input
									id="mailbox-name"
									value={displayName}
									onChange={(event) => setDisplayName(event.target.value)}
									placeholder={t("mailboxes.namePlaceholder")}
								/>
							</div>
							<div className="flex flex-col gap-2">
								<Label htmlFor="mailbox-username">{t("mailboxes.emailAddress")}</Label>
								<div className="flex h-10 overflow-hidden rounded-md border border-line bg-surface focus-within:border-line-strong focus-within:ring-2 focus-within:ring-focus/20">
									<Input
										id="mailbox-username"
										value={localPart}
										onChange={(event) => setLocalPart(event.target.value)}
										placeholder={t("mailboxes.localPlaceholder")}
										className="min-w-0 flex-1 rounded-none border-0 font-mono shadow-none focus-visible:border-0 focus-visible:ring-0"
									/>
									<span className="flex items-center text-sm text-fg-muted">@</span>
									<Select
										aria-label={t("accounts.domain")}
										containerClassName="max-w-[55%] rounded-none border-0 bg-transparent p-0 focus-within:ring-0"
										className="h-full rounded-none border-0 bg-transparent px-3 font-mono text-sm text-fg shadow-none"
										value={selectedDomainId}
										onChange={(event) => setDomainId(event.target.value)}
									>
										<option value="">{t("accounts.selectDomain")}</option>
										{(domains.data?.domains ?? []).map((domain) => (
											<option key={domain.id} value={domain.id}>
												{domain.hostname}
											</option>
										))}
									</Select>
								</div>
							</div>
							{create.isError && (
								<Alert tone="danger" role="alert">{(create.error as Error).message}</Alert>
							)}
							<Button
								onClick={() => create.mutate()}
								disabled={(mailboxType === "personal" && !ownerUserId) || !displayName.trim() || !selectedDomainId || !localPart || create.isPending}
							>
								{create.isPending ? t("accounts.creating") : t("mailboxes.createButton")}
							</Button>
						</div>
					</DialogContent>
				</Dialog>
			</div>
			<section className="space-y-3">
				{mailboxes.isLoading && (
					<SectionRowSkeleton />
				)}
				{!mailboxes.isLoading && (mailboxes.data?.mailboxes ?? []).length === 0 && (
					<Panel padding="md">
						<EmptyState className="py-2 text-left text-sm">
							{t("mailboxes.none")}
						</EmptyState>
					</Panel>
				)}
				<List>
					<div className={`${COLUMNS} bg-surface px-5 py-3 text-xs font-medium uppercase tracking-wide text-fg-muted`}>
						<span className="w-10" />
						<span>{t("common.name")}</span>
						<span className="hidden md:block">{t("mailboxes.type")}</span>
						<span className="hidden md:block">{t("accounts.colStatus")}</span>
						<span className="hidden md:block">{t("accounts.colLastSignIn")}</span>
					</div>
					{(mailboxes.data?.mailboxes ?? []).map((mailbox) => {
						const mailboxWithHostname = {
							...mailbox,
							hostname: mailbox.hostname ?? domainMap.get(mailbox.domainId) ?? "?",
						};

						return (
							<ListRow key={mailbox.id} asChild className={`${COLUMNS} px-5 py-4`}>
								<Link
									href={`${base}/${mailbox.id}`}
									className="group transition-colors hover:bg-canvas-hover"
								>
									<span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-subtle text-sm font-semibold text-fg">
										{getMailboxName(mailboxWithHostname).trim().charAt(0).toUpperCase() || "?"}
										{mailbox.hasAvatar && (
											<ProgressiveAvatarImage
												src={`/api/mailboxes/${mailbox.id}/avatar`}
												alt={t("mailboxes.profileAlt", { name: getMailboxName(mailboxWithHostname) })}
												className="absolute inset-0 h-full w-full object-cover"
											/>
										)}
									</span>
									<span className="min-w-0">
										<span className="flex min-w-0 items-center gap-2">
											<span className="block truncate text-sm font-semibold text-fg">
												{getMailboxName(mailboxWithHostname)}
											</span>
										</span>
										<span className="block truncate font-mono text-xs text-fg-muted">
											{getMailboxAddress(mailboxWithHostname)}
										</span>
									</span>
									<span className="hidden md:block">
										<Badge variant={mailbox.type === "shared" ? "secondary" : "outline"}>
											{mailbox.type === "shared" ? t("mailboxes.sharedInbox") : t("mailboxes.personalInbox")}
										</Badge>
									</span>
									<span className="hidden md:block">
										<Badge variant="outline" className={STATUS_STYLES[mailbox.status ?? "active"]}>
											{t(`accounts.status.${mailbox.status ?? "active"}`, { date: "" })}
										</Badge>
									</span>
									<span className="hidden text-sm text-fg-muted md:block">
										{mailbox.type === "shared" ? "—" : mailbox.lastSignInAt ? formatAccountDateTime(mailbox.lastSignInAt) : t("accounts.neverSignedIn")}
									</span>
								</Link>
							</ListRow>
						);
					})}
				</List>
			</section>
		</div>
	);
}
