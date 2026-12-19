"use client";
import { alertDialog, Button, confirmDestructive, IconButton, Skeleton, Tooltip, zLayer } from "@/design-system";
import { cn } from "@/lib/utils";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, LogOut, ShieldCheck, UserPlus, UserRound, UsersRound } from "@/components/icons";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useDismissible } from "@/components/use-dismissible";
import { AppsMenu } from "@/components/apps-menu";
import { useLanguage } from "@/components/language-provider";
import { useSelectedMailbox } from "@/components/mailbox-provider";
import { ProgressiveAvatarImage } from "@/components/progressive-avatar-image";
import { isIdentityMailbox } from "@/components/mailbox-provider-utils";
import { useMessageCounts } from "@/hooks/use-message-counts";
import { clearCurrentUserCache, fetchCurrentUser } from "@/hooks/use-current-user";
import { getAvatarColorStyle } from "@/lib/avatar-colors";
import { logoutClientSession } from "@/lib/auth/logout";
import { fetchBrowserAccounts, switchBrowserAccount, signOutBrowserAccount, type BrowserAccount } from "@/lib/auth/accounts-client";
import {
	PROFILE_AVATAR_CHANGED_EVENT,
	getProfileAvatarUrl,
} from "@/lib/profile/avatar-client";
import { PROFILE_NAME_CHANGED_EVENT } from "@/lib/profile/name-client";
import type { ProfileAvatarChangedDetail, ProfileNameChangedDetail } from "@/lib/profile/types";
import { MAILBOX_AVATAR_CHANGED_EVENT } from "@/lib/mailboxes/avatar-client";
import type { MailboxAvatarChangedDetail } from "@/lib/mailboxes/avatar-client-types";
import type {
	AccountAvatarProps,
	MailboxAccountRowProps,
	MailboxSelectorUser,
	MailboxSelectorProps,
} from "./mailbox-selector-types";
import {
	getAccountInitial,
	getMailboxAddress,
	getMailboxName,
	isAdminPath,
} from "./mailbox-selector-utils";

// A server-rendered trigger has no click handler until hydration. Keep it a
// real link for that window so the first click is never lost.
const subscribeNothing = () => () => {};
const hydratedOnClient = () => true;
const hydratedOnServer = () => false;

function AccountAvatar({
	name,
	colorSeed = name,
	hasAvatar = false,
	avatarUrl = "/api/profile/avatar",
	size = "small",
	placeholder = false,
	onAvatarError,
}: AccountAvatarProps) {
	const { t } = useLanguage();
	const sizeClass = size === "large" ? "h-16 w-16 text-xl" : "h-10 w-10 text-sm";
	const iconClass = size === "large" ? "h-7 w-7" : "h-5 w-5";
	const [imageFailed, setImageFailed] = useState(false);
	const [prevImage, setPrevImage] = useState({ avatarUrl, hasAvatar });
	if (avatarUrl !== prevImage.avatarUrl || hasAvatar !== prevImage.hasAvatar) {
		setPrevImage({ avatarUrl, hasAvatar });
		setImageFailed(false);
	}

	if (hasAvatar && !imageFailed) {
		return (
			<ProgressiveAvatarImage
				src={avatarUrl}
				alt={t("account.profilePicture", { name })}
				className={`${sizeClass} shrink-0 rounded-full border border-line object-cover`}
				skipPreview={size === "small"}
				onError={() => {
					setImageFailed(true);
					onAvatarError?.();
				}}
			/>
		);
	}

	// The account name is not the mailbox identity; showing its initial first
	// makes the chip flip (D -> S). Until the mailbox loads, use a neutral icon.
	if (placeholder) {
		return (
			<div
				className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-surface-muted text-fg-muted`}
				aria-hidden="true"
			>
				<UserRound className={iconClass} />
			</div>
		);
	}

	return (
		<div
			className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-on-fill`}
			style={getAvatarColorStyle(colorSeed)}
			aria-hidden="true"
		>
			{getAccountInitial(name)}
		</div>
	);
}

function MailboxAccountRow({ mailbox, unread, avatarUrl, onSelect }: MailboxAccountRowProps) {
	const { t } = useLanguage();
	const name = getMailboxName(mailbox);

	return (
		<Button
			type="button"
			variant="ghost"
			onClick={onSelect}
			className="flex h-auto w-full items-center justify-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-surface-muted active:bg-surface-muted"
		>
			<AccountAvatar
				name={name}
				colorSeed={getMailboxAddress(mailbox)}
				hasAvatar={!!mailbox.hasAvatar || !!avatarUrl}
				avatarUrl={avatarUrl ?? `/api/mailboxes/${mailbox.id}/avatar`}
			/>
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-1.5">
					<p className="truncate text-sm font-semibold text-fg">{name}</p>
					{mailbox.type === "shared" && (
						<Tooltip label={t("account.sharedInbox")}>
							<span title={t("account.sharedInbox")} aria-label={t("account.sharedInbox")} className="shrink-0 text-accent">
								<UsersRound className="h-3.5 w-3.5" />
							</span>
						</Tooltip>
					)}
				</div>
				<p className="truncate text-xs text-fg-muted">{getMailboxAddress(mailbox)}</p>
			</div>
			{unread > 0 && (
				<span className="rounded-md border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-xs font-medium text-fg-secondary">
					{unread > 99 ? "99+" : unread}
				</span>
			)}
		</Button>
	);
}

export function MailboxSelector({ initialUser }: MailboxSelectorProps = {}) {
	const { t } = useLanguage();
	const { selectedMailbox, setSelectedMailbox, mailboxes, isLoading } = useSelectedMailbox();
	const pathname = usePathname();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [user, setUser] = useState<MailboxSelectorUser | null>(initialUser ?? null);
	const [hasAvatar, setHasAvatar] = useState(!!initialUser?.hasAvatar);
	const [avatarUrl, setAvatarUrl] = useState("/api/profile/avatar");
	const [mailboxAvatarUrls, setMailboxAvatarUrls] = useState<Record<string, string>>({});
	const [inboxesOpen, setInboxesOpen] = useState(false);
	const [browserAccounts, setBrowserAccounts] = useState<BrowserAccount[]>([]);
	const hydrated = useSyncExternalStore(subscribeNothing, hydratedOnClient, hydratedOnServer);

	useEffect(() => {
		if (!open) return;
		let active = true;
		void fetchBrowserAccounts().then((accounts) => {
			if (active) setBrowserAccounts(accounts);
		});
		return () => {
			active = false;
		};
	}, [open]);
	const otherAccounts = browserAccounts.filter((account) => !account.active && account.userId !== user?.id);
	const ref = useRef<HTMLDivElement>(null);
	const { counts } = useMessageCounts(null, open);

	useDismissible(open, () => setOpen(false), ref);

	useEffect(() => {
		// The landing page passes the account the server already resolved; fetching
		// it again here would duplicate the same /api/auth/me request.
		if (initialUser) return;
		let active = true;
		void fetchCurrentUser()
			.then((user) => {
				if (!active) return;
				setUser(user);
				setHasAvatar(!!user?.hasAvatar);
			})
			.catch(() => { if (active) setUser(null); });
		return () => { active = false; };
	}, [initialUser]);

	useEffect(() => {
		function onAvatarChanged(event: Event) {
			clearCurrentUserCache();
			const detail = (event as CustomEvent<ProfileAvatarChangedDetail>).detail;
			if (detail?.url === null) {
				setHasAvatar(false);
				setMailboxAvatarUrls((current) => {
					const next = { ...current };
					for (const mailbox of mailboxes) {
						if (isIdentityMailbox(mailbox)) {
							delete next[mailbox.id];
						}
					}
					return next;
				});
				return;
			}
			setAvatarUrl(detail?.url ?? getProfileAvatarUrl());
			setHasAvatar(true);
			setMailboxAvatarUrls((current) => {
				const next = { ...current };
				const version = Date.now();
				for (const mailbox of mailboxes) {
					if (isIdentityMailbox(mailbox)) {
						next[mailbox.id] = `/api/mailboxes/${mailbox.id}/avatar?v=${version}`;
					}
				}
				return next;
			});
		}

		window.addEventListener(PROFILE_AVATAR_CHANGED_EVENT, onAvatarChanged);
		return () => window.removeEventListener(PROFILE_AVATAR_CHANGED_EVENT, onAvatarChanged);
	}, [mailboxes]);

	useEffect(() => {
		function onNameChanged(event: Event) {
			clearCurrentUserCache();
			const { name } = (event as CustomEvent<ProfileNameChangedDetail>).detail;
			setUser((current) => current ? { ...current, name } : current);
		}

		window.addEventListener(PROFILE_NAME_CHANGED_EVENT, onNameChanged);
		return () => window.removeEventListener(PROFILE_NAME_CHANGED_EVENT, onNameChanged);
	}, []);

	useEffect(() => {
		function onMailboxAvatarChanged(event: Event) {
			const detail = (event as CustomEvent<MailboxAvatarChangedDetail>).detail;
			if (!detail?.mailboxId) return;
			setMailboxAvatarUrls((current) => {
				if (detail.url === null) {
					const next = { ...current };
					delete next[detail.mailboxId];
					return next;
				}
				return {
					...current,
					[detail.mailboxId]: detail.url,
				};
			});
		}

		window.addEventListener(MAILBOX_AVATAR_CHANGED_EVENT, onMailboxAvatarChanged);
		return () => window.removeEventListener(MAILBOX_AVATAR_CHANGED_EVENT, onMailboxAvatarChanged);
	}, []);

	if (isLoading && !initialUser) {
		return <Skeleton className="h-10 w-10 rounded-full" />;
	}

	const selectedName = selectedMailbox ? getMailboxName(selectedMailbox) : user?.name ?? t("account.fallbackName");
	const selectedEmail = selectedMailbox ? getMailboxAddress(selectedMailbox) : user?.email ?? "";
	const selectedMailboxAvatarUrl = selectedMailbox
		? mailboxAvatarUrls[selectedMailbox.id]
		: undefined;
	const selectedHasAvatar = selectedMailbox
		? !!selectedMailbox.hasAvatar || !!selectedMailboxAvatarUrl
		: hasAvatar;
	const selectedAvatarUrl = selectedMailbox
		? selectedMailboxAvatarUrl ?? `/api/mailboxes/${selectedMailbox.id}/avatar`
		: avatarUrl;
	const identityPending = isLoading && !selectedMailbox;
	const otherMailboxes = mailboxes.filter((mailbox) => mailbox.id !== selectedMailbox?.id);
	const adminActive = isAdminPath(pathname);

	async function logout() {
		const switched = await logoutClientSession();
		setOpen(false);
		router.replace(switched ? "/inbox" : "/login");
		router.refresh();
	}

	async function signOutAccount(account: BrowserAccount) {
		if (!await confirmDestructive(t("account.signOutAccountConfirm", { name: account.name, email: account.email }))) return;
		const error = await signOutBrowserAccount(account.userId);
		if (error) {
			void alertDialog(error);
			return;
		}
		setBrowserAccounts((accounts) => accounts.filter((item) => item.userId !== account.userId));
	}

	async function switchAccount(userId: string) {
		const error = await switchBrowserAccount(userId);
		setOpen(false);
		if (error) {
			router.push("/login?add=1");
			return;
		}
		router.replace("/inbox");
		router.refresh();
	}

	const triggerAvatar = (
		<AccountAvatar
			name={selectedName}
			colorSeed={selectedEmail || selectedName}
			hasAvatar={selectedHasAvatar}
			avatarUrl={selectedAvatarUrl}
			placeholder={identityPending}
			onAvatarError={() => {
				if (!selectedMailbox) setHasAvatar(false);
			}}
		/>
	);

	return (
		<div className="flex items-center gap-1">
		<AppsMenu user={user} />
		<div ref={ref} className="relative">
			{hydrated ? (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					onClick={() => setOpen((value) => !value)}
					className="rounded-full p-1 transition-colors hover:bg-surface-muted"
					aria-label={t("account.openMenu")}
					aria-expanded={open}
				>
					{triggerAvatar}
				</Button>
			) : (
				<Link
					href="/inbox"
					className="inline-flex rounded-full p-1 transition-colors hover:bg-surface-muted"
					aria-label={t("navigation.inbox")}
				>
					{triggerAvatar}
				</Link>
			)}

			{open && (
				<div className={cn("absolute right-0 top-12 w-88 overflow-hidden rounded-xl border border-line bg-canvas p-2 shadow-floating max-h-[82vh] overflow-y-auto", zLayer.menuRaised)}>
					<div className="rounded-lg border border-line bg-surface p-1">
						<Link
							href="/inbox"
							onClick={() => setOpen(false)}
							className="flex items-center gap-3.5 rounded-md px-3 py-2.5 transition-colors hover:bg-surface-muted active:bg-surface-muted"
						>
							<AccountAvatar
								name={selectedName}
								colorSeed={selectedEmail || selectedName}
								hasAvatar={selectedHasAvatar}
								avatarUrl={selectedAvatarUrl}
								size="large"
								placeholder={identityPending}
								onAvatarError={() => {
									if (!selectedMailbox) setHasAvatar(false);
								}}
							/>
							<div className="min-w-0 flex-1">
								<div className="flex items-center gap-2">
									<p className="truncate text-lg font-semibold text-fg">{selectedName}</p>
									{selectedMailbox?.type === "shared" && (
										<Tooltip label={t("account.sharedInbox")}>
											<span title={t("account.sharedInbox")} aria-label={t("account.sharedInbox")} className="shrink-0 text-accent">
												<UsersRound className="h-4 w-4" />
											</span>
										</Tooltip>
									)}
								</div>
								<p className="truncate text-sm text-fg-muted">
									{selectedEmail}
								</p>
							</div>
							<Check className="h-5 w-5 shrink-0 text-accent" />
						</Link>
						{otherMailboxes.length > 0 && (
							<div className="mt-1.5 border-t border-line-subtle pt-1.5">
								<Button
									type="button"
									variant="ghost"
									onClick={() => setInboxesOpen((value) => !value)}
									aria-expanded={inboxesOpen}
									className="flex h-auto w-full items-center justify-between rounded-md px-3 py-1.5 text-eyebrow hover:bg-surface-muted"
								>
									{t("account.inboxes", { count: otherMailboxes.length })}
									<ChevronDown size={16} className={`transition-transform ${inboxesOpen ? "rotate-180" : ""}`} />
								</Button>
								{inboxesOpen && otherMailboxes.map((mailbox) => {
									const mailboxCount = counts.mailboxes.find((count) => count.mailboxId === mailbox.id);
									return (
										<MailboxAccountRow
											key={mailbox.id}
											mailbox={mailbox}
											unread={mailboxCount?.unread ?? 0}
											avatarUrl={mailboxAvatarUrls[mailbox.id]}
											onSelect={() => {
												setSelectedMailbox(mailbox);
												setOpen(false);
												router.push("/inbox");
											}}
										/>
									);
								})}
							</div>
						)}
					</div>

					<div className={cn("mt-2 rounded-lg border border-line bg-surface", otherAccounts.length > 0 && "p-1")}>
						{otherAccounts.length > 0 && (
							<p className="px-3 pb-1 pt-2 text-eyebrow">
								{t("account.otherAccounts")}
							</p>
						)}
						<div className="divide-y divide-line-subtle overflow-hidden rounded-md bg-surface">
							{otherAccounts.map((account) => (
								<div
									key={account.userId}
									className="group flex items-center rounded-md transition-colors hover:bg-surface-muted focus-within:bg-surface-muted"
								>
									<Button
										type="button"
										variant="ghost"
										onClick={() => void switchAccount(account.userId)}
										className="flex h-auto min-w-0 flex-1 items-center justify-start gap-3 rounded-md px-3 py-2.5 text-left hover:bg-transparent"
									>
										<AccountAvatar
											name={account.name}
											colorSeed={account.email}
											hasAvatar={account.hasAvatar}
											avatarUrl={`/api/auth/accounts/${account.userId}/avatar`}
										/>
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-semibold text-fg">{account.name}</p>
											<p className="truncate text-xs text-fg-muted">{account.email}</p>
										</div>
									</Button>
									<Tooltip label={t("account.signOut")}>
										<IconButton
											onClick={() => void signOutAccount(account)}
											className="mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-md p-0 text-fg-muted opacity-0 transition-opacity hover:bg-surface hover:text-fg focus-visible:opacity-100 group-hover:opacity-100"
											aria-label={t("account.signOut")}
										>
											<LogOut size={16} />
										</IconButton>
									</Tooltip>
								</div>
							))}
							<Link
								href="/login?add=1"
								onClick={() => setOpen(false)}
								className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-fg-body transition-colors hover:bg-surface-muted hover:text-fg"
							>
								<UserPlus size={16} className="text-fg-secondary" />
								{t("account.addAnother")}
							</Link>
						</div>
					</div>

					<div className="mt-2 divide-y divide-line-subtle overflow-hidden rounded-lg border border-line bg-surface">
						{user?.role === "admin" && (
							<Link
								href="/admin"
								onClick={() => setOpen(false)}
								className={`flex items-center gap-3 px-4 py-3 text-sm font-medium text-fg-body transition-colors hover:bg-surface-muted hover:text-fg ${adminActive ? "bg-surface-muted text-fg" : ""}`}
							>
								<ShieldCheck size={16} className="text-fg-secondary" />
								{t("account.admin")}
								{adminActive && <Check className="ml-auto h-4 w-4 text-accent" />}
							</Link>
						)}
						<Button
							type="button"
							variant="ghost"
							onClick={logout}
							className="flex h-auto w-full items-center justify-start gap-3 rounded-none px-4 py-3 text-left text-sm font-medium text-fg-body hover:bg-surface-muted hover:text-fg"
						>
							<LogOut size={16} className="text-fg-secondary" />
							{t("account.signOut")}
						</Button>
					</div>
				</div>
			)}
		</div>
		</div>
	);
}
