"use client";

import "./style.scss"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, HelpCircle, ListChecks, LoaderCircle, Maximize2, Minimize2, Paperclip, Pause, PauseCircle, PenLine, Plus, Send, Server, Settings2, Sparkles, Square, Trash2, X } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { authFetch } from "@/lib/auth/client";
import { getUserTimeZone } from "@/lib/time/utils";
import { useSelectedMailbox } from "@/components/mailbox-provider";
import { useCompose } from "@/components/compose/compose-context";
import { Alert, Button, IconButton, Input, Label, Panel, Select, Switch, Textarea } from "@/design-system";
import { ChatFileChips } from "./chat-file-chips";
import { addChatFiles, CHAT_FILE_ACCEPT } from "./chat-files";
import type { AgentChatFile } from "@/lib/agent/types";
import { AgentTurnView } from "./agent-turn";
import { ConversationSkeleton } from "./conversation-skeleton";
import { QueuedAgentMessages } from "./queued-messages";
import { SendReview } from "./send-review";
import type { ReviewSnapshot } from "./send-review-types";
import { approveAgentAction, requestDraftReview, requestUnsubscribe } from "./client-actions";
import { offerToSaveMcpServers } from "./mcp-offer";
import { McpPendingServers } from "./mcp-pending-servers";
import { saveMcpServer } from "@/components/settings/mcp-credentials-utils";
import { writeAlwaysSaveMcp } from "@/components/settings/mcp-preferences-utils";
import { hasMcpRequest, hideSecrets, looksLikeSecret, parseMcpText } from "@/lib/agent/mcp/parse-utils";
import type { McpTemporaryServer } from "@/lib/agent/mcp/types";
import type { McpApprovalChoice, AgentConversation, AgentConversationsResponse, AgentErrorResponse, AgentEvent, AgentHistoryResponse, AgentJob, AgentJobsResponse, AgentMessage, AgentPanelProps, AgentPanelView, AgentSettings, AgentSettingsResponse, QueuedAgentMessage } from "./types";
import { activeAgentTool, activeAgentToolLabel, agentActionProposal, appendAgentReasoning, consumeAgentStream, editQueuedAgentMessage, enqueueAgentMessage, groupAgentMessages, isAgentScrollAtBottom, markAgentDraftSent, normalizeAgentHistory, readAgentConversationId, removeQueuedAgentMessage, resizeAgentInput, saveAgentConversationId, shouldSubmitAgentInput, steerQueuedAgentMessage, uniqueAgentDraftActions } from "./utils";

export function AgentPanel({ open, fullSize, onClose, onToggleFullSize }: AgentPanelProps) {
	const { t } = useLanguage();
	const { selectedMailbox } = useSelectedMailbox();
	const pathname = usePathname();
	const { openDraftComposer } = useCompose();
	const [view, setView] = useState<AgentPanelView>("chat");
	const [settings, setSettings] = useState<AgentSettings | null>(null);
	const [availableModels, setAvailableModels] = useState<string[]>([]);
	const [reviewers, setReviewers] = useState<{ id: string; name: string; email: string }[]>([]);
	const [canManage, setCanManage] = useState(false);
	const [providerConfigured, setProviderConfigured] = useState(false);
	const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
	const [conversationId, setConversationId] = useState<string | null>(null);
	const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
	const [conversations, setConversations] = useState<AgentConversation[]>([]);
	const [messages, setMessages] = useState<AgentMessage[]>([]);
	const [loadingConversation, setLoadingConversation] = useState(false);
	const [jobs, setJobs] = useState<AgentJob[]>([]);
	const [input, setInput] = useState("");
	const [queuedMessages, setQueuedMessages] = useState<QueuedAgentMessage[]>([]);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [approvingId, setApprovingId] = useState<string | null>(null);
	const [draftReview, setDraftReview] = useState<{ approvalId: string; snapshot: ReviewSnapshot; draftId: string } | null>(null);
	const abort = useRef<AbortController | null>(null);
	const queuedMessagesRef = useRef<QueuedAgentMessage[]>([]);
	const runningRef = useRef(false);
	const queueGenerationRef = useRef(0);
	const menuRef = useRef<HTMLDetailsElement | null>(null);
	const inputRef = useRef<HTMLTextAreaElement | null>(null);
	const chatScrollRef = useRef<HTMLDivElement | null>(null);
	const stickToBottomRef = useRef(true);
	const selectedConversationRef = useRef<string | null>(null);
	// MCP servers pasted into this chat and not saved. They live in memory only and go with each request.
	const temporaryMcpRef = useRef<McpTemporaryServer[]>([]);
	const [temporaryMcp, setTemporaryMcpState] = useState<McpTemporaryServer[]>([]);
	const setTemporaryMcp = useCallback((servers: McpTemporaryServer[]) => { temporaryMcpRef.current = servers; setTemporaryMcpState(servers); }, []);
	const [savingMcp, setSavingMcp] = useState(false);
	// Attached files live in memory only and go with each request, like unsaved MCP servers.
	const filesRef = useRef<AgentChatFile[]>([]);
	const [files, setFilesState] = useState<AgentChatFile[]>([]);
	const setFiles = useCallback((next: AgentChatFile[]) => { filesRef.current = next; setFilesState(next); }, []);
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	// An approval answered while a reply is still streaming resumes once it ends.
	const resumeRef = useRef(false);
	const mailboxId = selectedMailbox?.id;
	const selectedMessageId = pathname.match(/^\/(?:inbox|sent|archived|spam|trash|starred|snoozed|folders\/[^/]+)\/([^/]+)/)?.[1] ?? null;
	const openEmailIdRef = useRef<string | null>(null);
	const welcomePrompts = [
		...(selectedMessageId ? [
			{ label: t("agent.welcome.reply"), detail: t("agent.welcome.replyDetail"), prompt: `Read the thread containing email ${selectedMessageId} and draft a reply.`, icon: PenLine },
			{ label: t("agent.welcome.actionsThis"), detail: t("agent.welcome.actionsThisDetail"), prompt: `Read the thread containing email ${selectedMessageId} and list the action items.`, icon: ListChecks },
		] : [
			{ label: t("agent.welcome.reply"), detail: t("agent.welcome.replyDetail"), prompt: "Read my latest email and draft a reply.", icon: PenLine },
			{ label: t("agent.welcome.actions"), detail: t("agent.welcome.actionsDetail"), prompt: "Find action items in my recent email.", icon: ListChecks },
		]),
		{ label: t("agent.welcome.mcp"), detail: t("agent.welcome.mcpDetail"), prompt: "List my MCP servers and what their tools can do. If none are connected, explain how to add one.", icon: Server },
		{ label: t("agent.welcome.howTo"), detail: t("agent.welcome.howToDetail"), prompt: "How do I add a passkey in KailyMail?", icon: HelpCircle },
	];

	const viewRef = useRef(view);
	useEffect(() => { viewRef.current = view; }, [view]);
	// Background refreshes must not overwrite unsaved edits while the settings form is open.
	const refresh = useCallback(async (replaceSettings = false) => {
		if (!mailboxId) return;
		const [settingsResponse, conversationsResponse, jobsResponse] = await Promise.all([
			authFetch(`/api/agent/settings?mailboxId=${encodeURIComponent(mailboxId)}`),
			authFetch(`/api/agent/conversations?mailboxId=${encodeURIComponent(mailboxId)}`),
			authFetch(`/api/agent/jobs?mailboxId=${encodeURIComponent(mailboxId)}`),
		]);
		if (!settingsResponse.ok) {
			const data = await settingsResponse.json().catch(() => ({})) as AgentErrorResponse;
			setError(data.error || t("agent.panel.settingsLoadFailed"));
			return;
		}
		if (settingsResponse.ok) {
			const data = await settingsResponse.json() as AgentSettingsResponse;
			if (replaceSettings || viewRef.current !== "settings") setSettings(data.settings);
			setAvailableModels(data.models ?? []);
			setCanManage(data.canManage);
			setProviderConfigured(data.providerConfigured);
			setAutoReplyEnabled(data.autoReplyEnabled);
			setReviewers(data.reviewers ?? []);
		}
		if (conversationsResponse.ok) setConversations(((await conversationsResponse.json()) as AgentConversationsResponse).conversations ?? []);
		if (jobsResponse.ok) setJobs(((await jobsResponse.json()) as AgentJobsResponse).jobs ?? []);
	}, [mailboxId, t]);

	// Queued messages send later, so they read the email that is open at that moment.
	useEffect(() => { openEmailIdRef.current = selectedMessageId; }, [selectedMessageId]);

	useEffect(() => {
		abort.current?.abort();
		abort.current = null;
		runningRef.current = false;
		queueGenerationRef.current += 1;
		queuedMessagesRef.current = [];
		resumeRef.current = false;
		// eslint-disable-next-line react-hooks/set-state-in-effect -- clears chat state in step with aborting the running stream and loading the new session
		setTemporaryMcp([]); setFiles([]);
		setQueuedMessages([]);
		setBusy(false);
		if (!open || !mailboxId) return;
		let cancelled = false;
		stickToBottomRef.current = true;
		setConversationId(null);
		setMessages([]);
		setSettings(null);
		setView("chat");
		if (menuRef.current) menuRef.current.open = false;
		setError(null);
		void refresh(true).catch(() => { if (!cancelled) setError(t("agent.panel.settingsLoadFailed")); });
		const savedId = readAgentConversationId(mailboxId);
		selectedConversationRef.current = savedId;
		setLoadingConversation(Boolean(savedId));
		if (savedId) void authFetch(`/api/agent/conversations/${encodeURIComponent(savedId)}?mailboxId=${encodeURIComponent(mailboxId)}`).then(async (response) => {
			if (cancelled || selectedConversationRef.current !== savedId) return;
			if (!response.ok) { saveAgentConversationId(mailboxId, null); selectedConversationRef.current = null; setLoadingConversation(false); return; }
			const history = await response.json() as AgentHistoryResponse;
			if (cancelled || selectedConversationRef.current !== savedId) return;
			setConversationId(savedId);
			setMessages(normalizeAgentHistory(history.messages ?? []));
		}).catch(() => undefined).finally(() => {
			if (!cancelled && selectedConversationRef.current === savedId) setLoadingConversation(false);
		});
		return () => { cancelled = true; abort.current?.abort(); };
	}, [mailboxId, open, refresh, setTemporaryMcp, setFiles]);

	useEffect(() => {
		const closeMenu = (event: PointerEvent) => {
			if (menuRef.current && !menuRef.current.contains(event.target as Node)) menuRef.current.open = false;
		};
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape" && menuRef.current?.open) menuRef.current.open = false;
		};
		document.addEventListener("pointerdown", closeMenu);
		document.addEventListener("keydown", closeOnEscape);
		return () => {
			document.removeEventListener("pointerdown", closeMenu);
			document.removeEventListener("keydown", closeOnEscape);
		};
	}, []);

	useLayoutEffect(() => { resizeAgentInput(inputRef.current); }, [input, view]);
	useLayoutEffect(() => {
		const container = chatScrollRef.current;
		if (container && stickToBottomRef.current) container.scrollTop = container.scrollHeight;
	}, [messages, busy, loadingConversation, view, fullSize]);

	useEffect(() => {
		function onDraft(event: Event) {
			const data = (event as CustomEvent<{ mailboxId: string }>).detail;
			if (open && data.mailboxId === mailboxId) void refresh();
		}
		window.addEventListener("kailymail:agent-draft", onDraft);
		return () => window.removeEventListener("kailymail:agent-draft", onDraft);
	}, [mailboxId, open, refresh]);

	useEffect(() => {
		if (!open) return;
		// A hidden tab does not poll; it catches up as soon as it is looked at again.
		const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30_000);
		const onVisibilityChange = () => { if (!document.hidden) void refresh(); };
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [open, refresh]);

	async function selectConversation(id: string) {
		if (!mailboxId) return;
		abort.current?.abort();
		abort.current = null;
		runningRef.current = false;
		queueGenerationRef.current += 1;
		queuedMessagesRef.current = [];
		setQueuedMessages([]);
		setBusy(false);
		selectedConversationRef.current = id;
		setTemporaryMcp([]); setFiles([]);
		resumeRef.current = false;
		stickToBottomRef.current = true;
		saveAgentConversationId(mailboxId, id);
		setConversationId(id);
		setMessages([]);
		setLoadingConversation(true);
		setView("chat");
		if (menuRef.current) menuRef.current.open = false;
		try {
			const response = await authFetch(`/api/agent/conversations/${id}?mailboxId=${encodeURIComponent(mailboxId)}`);
			if (!response.ok) throw new Error(t("agent.panel.conversationLoadFailed"));
			const history = await response.json() as AgentHistoryResponse;
			if (selectedConversationRef.current === id) setMessages(normalizeAgentHistory(history.messages ?? []));
		} catch (cause) {
			if (selectedConversationRef.current === id) setError(cause instanceof Error ? cause.message : t("agent.panel.conversationLoadFailed"));
		} finally {
			if (selectedConversationRef.current === id) setLoadingConversation(false);
		}
	}

	async function deleteConversation(id: string) {
		if (deletingConversationId) return;
		setDeletingConversationId(id);
		try {
			const response = await authFetch(`/api/agent/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
			if (!response.ok) throw new Error(t("agent.panel.conversationDeleteFailed"));
			setConversations((current) => current.filter((item) => item.id !== id));
			if (selectedConversationRef.current === id || conversationId === id) {
				abort.current?.abort();
				abort.current = null;
				runningRef.current = false;
				queueGenerationRef.current += 1;
				queuedMessagesRef.current = [];
				setQueuedMessages([]);
				setBusy(false);
				selectedConversationRef.current = null;
				setTemporaryMcp([]); setFiles([]);
				resumeRef.current = false;
				if (mailboxId) saveAgentConversationId(mailboxId, null);
				setConversationId(null);
				setMessages([]);
				setLoadingConversation(false);
			}
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t("agent.panel.conversationDeleteFailed"));
		} finally {
			setDeletingConversationId(null);
		}
	}

	async function send(text: string, queued?: QueuedAgentMessage, resume = false) {
		if (!mailboxId || (!resume && !text.trim()) || runningRef.current || loadingConversation) return;
		if (resume && !selectedConversationRef.current) return;
		const controller = new AbortController();
		const generation = queueGenerationRef.current;
		const userMessageId = crypto.randomUUID();
		const assistantMessageId = crypto.randomUUID();
		// eslint-disable-next-line react-hooks/purity -- send() only runs from event handlers; the compiler flags it through the onClick closures built in render-time .map() calls
		const startedAt = Date.now();
		let accepted = false;
		let streamErrored = false;
		abort.current = controller;
		runningRef.current = true;
		setBusy(true);
		setError(null);
		setMessages((current) => [...current, ...(resume ? [] : [{ id: userMessageId, role: "user" as const, content: text, createdAt: new Date(startedAt).toISOString() }]), { id: assistantMessageId, role: "assistant", content: "", pending: true }]);
		try {
			const response = await authFetch("/api/agent/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mailboxId, ...(selectedConversationRef.current ? { conversationId: selectedConversationRef.current } : {}), ...(openEmailIdRef.current ? { currentMessageId: openEmailIdRef.current } : {}), ...(resume ? { resume: true } : { text }), timeZone: getUserTimeZone(), ...(temporaryMcpRef.current.length ? { mcpServers: temporaryMcpRef.current } : {}), ...(filesRef.current.length ? { files: filesRef.current } : {}) }), signal: controller.signal });
			if (!response.ok) throw new Error(((await response.json()) as AgentErrorResponse).error || t("agent.panel.unavailable"));
			accepted = true;
			const responseConversationId = response.headers.get("X-Conversation-Id");
			if (responseConversationId && generation === queueGenerationRef.current) { selectedConversationRef.current = responseConversationId; saveAgentConversationId(mailboxId, responseConversationId); setConversationId(responseConversationId); }
			await consumeAgentStream(response, (event: AgentEvent) => {
				if (generation !== queueGenerationRef.current) return;
				if (event.type === "conversation") { selectedConversationRef.current = event.conversationId; saveAgentConversationId(mailboxId, event.conversationId); setConversationId(event.conversationId); }
				if (event.type === "text") setMessages((current) => current.map((item) => item.id === assistantMessageId ? { ...item, content: item.content + event.text } : item));
				if (event.type === "reasoning") setMessages((current) => appendAgentReasoning(current, assistantMessageId, event.text));
				if (event.type === "reclassify") setMessages((current) => appendAgentReasoning(current, assistantMessageId, event.text, true));
				if (event.type === "tool") {
					const toolId = `${assistantMessageId}:tool:${event.id}`;
					const content = event.state === "running" ? "" : typeof event.result === "string" ? event.result : JSON.stringify(event.result) ?? "";
					const toolState = event.state === "running" ? "running" : event.state === "failed" ? "failed" : "used";
					setMessages((current) => current.some((item) => item.id === toolId) ? current.map((item) => item.id === toolId ? { ...item, toolState, content, recordId: event.recordId } : item) : [...current, { id: toolId, role: "tool", toolName: event.name, toolState, content, recordId: event.recordId, detail: event.detail }]);
				}
				if (event.type === "error") { streamErrored = true; setError(event.message); }
			});
			if (generation === queueGenerationRef.current) {
				setMessages((current) => current.map((item) => item.id === assistantMessageId ? { ...item, pending: false, durationMs: Date.now() - startedAt, createdAt: new Date().toISOString() } : item));
				void refresh();
			}
		} catch (cause) {
			if (generation !== queueGenerationRef.current) return;
			if (!accepted) {
				setMessages((current) => current.filter((item) => item.id !== userMessageId && item.id !== assistantMessageId));
				if (!controller.signal.aborted && generation === queueGenerationRef.current) {
					if (queued) { queuedMessagesRef.current = [queued, ...queuedMessagesRef.current]; setQueuedMessages(queuedMessagesRef.current); }
					else if (!resume) setInput((current) => current || text);
				}
			} else setMessages((current) => current.map((item) => item.id === assistantMessageId ? { ...item, pending: false, durationMs: Date.now() - startedAt, createdAt: new Date().toISOString() } : item));
			if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : t("agent.panel.failed"));
			streamErrored = !controller.signal.aborted;
		} finally {
			if (abort.current !== controller) return;
			abort.current = null;
			runningRef.current = false;
			setBusy(false);
			if (generation === queueGenerationRef.current && !streamErrored && queuedMessagesRef.current.length) {
				const [next, ...remaining] = queuedMessagesRef.current;
				queuedMessagesRef.current = remaining;
				setQueuedMessages(remaining);
				// The queued message carries the approval's outcome with it.
				resumeRef.current = false;
				void send(next.text, next);
			} else if (generation === queueGenerationRef.current && !streamErrored && resumeRef.current) {
				resumeRef.current = false;
				void send("", undefined, true);
			}
		}
	}

	async function submitMessage(raw: string) {
		if (!mailboxId || !settings || !providerConfigured || loadingConversation) return;
		// Files alone are a message too.
		if (!raw.trim()) {
			if (!filesRef.current.length) return;
			raw = t("agent.files.look");
		}
		let text = raw;
		const pasted = parseMcpText(raw);
		if (pasted.servers.length) {
			// The token is taken out of the message before anything is sent.
			setInput("");
			text = hideSecrets(pasted.redacted);
			const generation = queueGenerationRef.current;
			const offered = await offerToSaveMcpServers(pasted.servers, t);
			if (generation !== queueGenerationRef.current) return;
			if (offered.error) setError(offered.error);
			const replaced = new Set(pasted.servers.map((server) => server.url));
			setTemporaryMcp([...temporaryMcpRef.current.filter((server) => !replaced.has(server.url)), ...offered.temporary].slice(-5));
			const added = [...offered.saved, ...offered.temporary];
			// Details with no request are answered here, without the AI provider.
			if (!offered.known.length && !hasMcpRequest(pasted.rest)) {
				if (!added.length) return;
				const reply = t(offered.temporary.length ? "agent.mcp.added" : "agent.mcp.addedSaved", { servers: added.map((server) => server.name).join(", ") });
				stickToBottomRef.current = true;
				setMessages((current) => [...current, { id: crypto.randomUUID(), role: "user", content: text, createdAt: new Date().toISOString() }, { id: crypto.randomUUID(), role: "assistant", content: reply, createdAt: new Date().toISOString() }]);
				return;
			}
		} else if (looksLikeSecret(raw)) {
			// A token with no address to go with it is neither saved nor sent.
			setError(t("agent.mcp.unreadable"));
			return;
		}
		setInput("");
		if (runningRef.current || queuedMessagesRef.current.length) {
			queuedMessagesRef.current = enqueueAgentMessage(queuedMessagesRef.current, text);
			setQueuedMessages(queuedMessagesRef.current);
			if (!runningRef.current) {
				const [next, ...remaining] = queuedMessagesRef.current;
				queuedMessagesRef.current = remaining;
				setQueuedMessages(remaining);
				void send(next.text, next);
			}
			return;
		}
		void send(text.trim());
	}

	async function attachFiles(picked: File[]) {
		const generation = queueGenerationRef.current;
		const added = await addChatFiles(filesRef.current, picked, t);
		if (generation !== queueGenerationRef.current) return;
		setFiles(added.files);
		setError(added.error);
	}

	async function saveSettings() {
		if (!settings) return;
		setBusy(true);
		setError(null);
		try {
			const response = await authFetch("/api/agent/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
			if (!response.ok) throw new Error(((await response.json()) as AgentErrorResponse).error || t("agent.panel.saveFailed"));
			await refresh(true);
		} catch (cause) { setError(cause instanceof Error ? cause.message : t("agent.panel.saveFailed")); }
		finally { setBusy(false); }
	}

	async function retryJob(id: string) {
		const response = await authFetch(`/api/agent/jobs/${id}/retry`, { method: "POST" });
		if (response.ok) await refresh();
		else setError(((await response.json()) as AgentErrorResponse).error || t("agent.panel.retryFailed"));
	}

	async function discardJobDraft(draftId: string) {
		const response = await authFetch(`/api/drafts/${encodeURIComponent(draftId)}`, { method: "DELETE" });
		if (response.ok) await refresh();
		else setError(((await response.json()) as AgentErrorResponse).error || t("agent.panel.discardFailed"));
	}

	async function startDraftReview(draftId: string, revision: number) {
		setApprovingId(draftId);
		setError(null);
		try { setDraftReview({ ...await requestDraftReview(draftId, revision), draftId }); }
		catch (cause) { setError(cause instanceof Error ? cause.message : t("agent.panel.reviewFailed")); }
		finally { setApprovingId(null); }
	}

	async function confirmAction(item: AgentMessage, choice?: McpApprovalChoice) {
		if (!item.recordId) return;
		setApprovingId(item.id);
		setError(null);
		const generation = queueGenerationRef.current;
		try {
			const isMcp = item.toolName === "mcp_call_tool";
			const proposal = agentActionProposal(item.content);
			const unsubscribed = proposal?.action === "unsubscribe_sender" ? await requestUnsubscribe(String(proposal.input?.emailId ?? "")) : {};
			const result = await approveAgentAction(item.recordId, isMcp ? { always: choice === "always", deny: choice === "deny", ...(temporaryMcpRef.current.length ? { mcpServers: temporaryMcpRef.current } : {}) } : unsubscribed);
			if (generation !== queueGenerationRef.current) return;
			setMessages((current) => current.map((message) => message.id === item.id ? { ...message, content: JSON.stringify(result) } : message));
			if (!isMcp) { window.dispatchEvent(new Event("kailymail:messages-changed")); return; }
			// Carry on with the reply once every call it asked about has an answer.
			if (messages.some((message) => message.id !== item.id && message.toolName === "mcp_call_tool" && agentActionProposal(message.content)?.status === "pending_approval")) return;
			if (runningRef.current) resumeRef.current = true;
			else void send("", undefined, true);
		} catch (cause) { setError(cause instanceof Error ? cause.message : t("agent.panel.approveFailed")); }
		finally { setApprovingId(null); }
	}

	async function saveTemporaryMcp(server: McpTemporaryServer, always: boolean) {
		setSavingMcp(true);
		setError(null);
		if (always) writeAlwaysSaveMcp(true);
		try {
			const { id: _id, ...details } = server;
			if (await saveMcpServer(details, t)) setTemporaryMcp(temporaryMcpRef.current.filter((item) => item.id !== server.id));
		} catch (cause) { setError(cause instanceof Error ? cause.message : t("mcp.saveFailed")); }
		finally { setSavingMcp(false); }
	}

	const draftActions = uniqueAgentDraftActions(messages);
	const activeTool = busy ? activeAgentTool(messages) : null;
	return (
		<section id="email-assistant-panel" className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-surface text-fg" aria-label={t("agent.panel.label")}>
			<header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line pl-4 pr-2">
				<div className="flex min-w-0 items-center gap-2.5">
					{view === "settings" ? (
						<IconButton
							className="-ml-2"
							onClick={() => setView("chat")}
							aria-label={t("agent.panel.backToAssistant")}
							title={t("agent.panel.backToAssistant")}
						>
							<ArrowLeft size={18} />
						</IconButton>
					) : (
						<Sparkles className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />
					)}
					<div className="min-w-0">
						<strong className="block truncate text-sm font-semibold text-fg">
							{view === "settings" ? t("agent.panel.settings") : t("agent.panel.assistant")}
						</strong>
					</div>
				</div>
				<div className="flex shrink-0 items-center gap-0.5">
					<details ref={menuRef} className="relative">
						<summary
							className={`list-none cursor-pointer rounded-full p-2 transition-colors hover:bg-surface-muted [&::-webkit-details-marker]:hidden ${view === "settings" ? "text-fg" : "text-fg-secondary hover:text-fg"}`}
							aria-label={t("agent.panel.menuLabel")}
						>
							<Settings2 size={18} />
						</summary>
						<div className="absolute -right-16 top-full z-30 mt-2 flex w-72 flex-col overflow-hidden rounded-xl border border-line bg-surface py-2 text-sm shadow-floating">
							<Button
								type="button"
								variant="ghost"
								className="justify-start rounded-none px-4 py-2 font-normal text-fg"
								onClick={() => {
									abort.current?.abort();
									abort.current = null;
									runningRef.current = false;
									queueGenerationRef.current += 1;
									queuedMessagesRef.current = [];
									setQueuedMessages([]);
									setBusy(false);
									selectedConversationRef.current = null;
									setTemporaryMcp([]);
									setFiles([]);
									resumeRef.current = false;
									stickToBottomRef.current = true;
									if (mailboxId) saveAgentConversationId(mailboxId, null);
									setConversationId(null);
									setMessages([]);
									setLoadingConversation(false);
									setInput("");
									setView("chat");
									menuRef.current!.open = false;
								}}
							>
								<Plus size={16} />
								{t("agent.panel.newChat")}
							</Button>
							<div className="mx-3 my-2 border-t border-line-subtle" />
							{conversations.length ? (
								<>
									<p className="px-4 pb-1 text-xs font-medium text-fg-muted">{t("agent.panel.previousChats")}</p>
									<div className="max-h-64 overflow-y-auto">
										{conversations.map((item) => (
											<div
												key={item.id}
												className={`group flex items-center hover:bg-canvas-hover ${conversationId === item.id ? "bg-surface-muted font-medium text-fg" : "text-fg-body"}`}
											>
												<Button
													type="button"
													variant="ghost"
													className="h-auto min-w-0 flex-1 justify-start rounded-none py-2 pl-4 pr-2 text-left font-normal hover:bg-transparent"
													onClick={() => void selectConversation(item.id)}
												>
													<span className="truncate">{item.title}</span>
												</Button>
												<Button
													type="button"
													variant="ghost"
													size="icon"
													className="mr-2 h-8 w-8 shrink-0 rounded-md text-fg-muted opacity-0 transition-opacity hover:bg-danger-tint hover:text-danger-text focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
													aria-label={t("agent.panel.deleteChatLabel", { title: item.title })}
													title={t("agent.panel.deleteChat")}
													disabled={deletingConversationId !== null}
													onClick={() => void deleteConversation(item.id)}
												>
													<Trash2 size={15} />
												</Button>
											</div>
										))}
									</div>
								</>
							) : (
								<p className="px-4 py-3 text-fg-muted">{t("agent.panel.noChats")}</p>
							)}
							<div className="mx-3 my-2 border-t border-line-subtle" />
							<Button
								type="button"
								variant="ghost"
								className="justify-start rounded-none px-4 py-2 font-normal text-fg"
								onClick={() => {
									setView((current) => current === "settings" ? "chat" : "settings");
									menuRef.current!.open = false;
								}}
							>
								<Settings2 size={16} />
								{view === "settings" ? t("agent.panel.backToChat") : t("agent.panel.settings")}
							</Button>
						</div>
					</details>
					<IconButton
						onClick={onToggleFullSize}
						aria-label={fullSize ? t("agent.panel.exitFull") : t("agent.panel.expandFull")}
						aria-pressed={fullSize}
						title={fullSize ? t("agent.panel.exitFullTitle") : t("agent.panel.fullTitle")}
					>
						{fullSize ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
					</IconButton>
					<IconButton onClick={onClose} aria-label={t("agent.panel.close")}>
						<X size={18} />
					</IconButton>
				</div>
			</header>
			{error && <Alert tone="danger" role="alert" className="mx-4 mt-3 break-words">{error}</Alert>}
			{view === "chat" && (
				<>
					<div
						ref={chatScrollRef}
						onScroll={(event) => { stickToBottomRef.current = isAgentScrollAtBottom(event.currentTarget); }}
						className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 text-sm sm:px-5"
					>
						<div className="mx-auto max-w-3xl space-y-5">
							{settings && !providerConfigured && (
								<Alert tone="warning">{t("agent.panel.configureProvider")}</Alert>
							)}
							{loadingConversation && <ConversationSkeleton />}
							{!loadingConversation && messages.length === 0 && settings && (
								<div className="pt-3">
									<p className="agent-welcome-heading mt-1 font-medium leading-tight text-fg">{t("agent.panel.welcome")}</p>
									<div className="mt-6 space-y-2">
										{welcomePrompts.map((item) => {
											const Icon = item.icon;
											return (
												<Button
													key={item.label}
													type="button"
													variant="ghost"
													className="agent-welcome-prompt flex h-auto w-full items-center justify-start gap-3 rounded-xl border border-line bg-surface-subtle px-3 py-3 text-left whitespace-normal transition-colors hover:border-line-strong hover:bg-canvas-hover"
													disabled={!providerConfigured || busy}
													onClick={() => void submitMessage(item.prompt)}
												>
													<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-fg">
														<Icon size={18} />
													</span>
													<span className="min-w-0">
														<span className="block font-medium text-fg">{item.label}</span>
														<span className="block text-xs font-normal text-fg-muted">{item.detail}</span>
													</span>
												</Button>
											);
										})}
									</div>
								</div>
							)}
							{groupAgentMessages(messages).map((turn) => (
								<AgentTurnView
									key={turn.id}
									turn={turn}
									draftActions={draftActions}
									onOpenDraft={openDraftComposer}
									onApproveDraft={(draftId, revision) => void startDraftReview(draftId, revision)}
									onApproveAction={(item, choice) => void confirmAction(item, choice)}
									onUpdateItem={(id, content) => setMessages((current) => current.map((message) => message.id === id ? { ...message, content } : message))}
									approvingId={approvingId}
								/>
							))}
							{jobs.filter((job) => job.status === "completed" && job.draftId).slice(0, 5).map((job) => (
								<Panel key={job.id} padding="md" className="p-3">
									<p className="text-fg">{t("agent.panel.autoDraftReady")}</p>
									<div className="mt-2 flex gap-2">
										<Button type="button" variant="ghost" size="sm" className="h-auto px-1.5 py-0.5 text-accent hover:text-accent-strong" onClick={() => openDraftComposer(job.draftId!)}>
											{t("agent.panel.openDraft")}
										</Button>
										<Button type="button" variant="ghost" size="sm" className="h-auto px-1.5 py-0.5 text-accent hover:text-accent-strong" disabled={busy} onClick={() => void submitMessage(`Read the thread containing email ${job.sourceMessageId} and draft another reply. Preserve the existing draft.`)}>
											{t("agent.panel.regenerate")}
										</Button>
										<Button type="button" variant="ghost" size="sm" className="h-auto px-1.5 py-0.5 text-danger-text hover:text-danger-strong" onClick={() => void discardJobDraft(job.draftId!)}>
											{t("agent.panel.discard")}
										</Button>
									</div>
								</Panel>
							))}
						</div>
					</div>
					<QueuedAgentMessages
						messages={queuedMessages}
						running={busy}
						onRemove={(id) => {
							queuedMessagesRef.current = removeQueuedAgentMessage(queuedMessagesRef.current, id);
							setQueuedMessages(queuedMessagesRef.current);
						}}
						onEdit={(id, text) => {
							queuedMessagesRef.current = editQueuedAgentMessage(queuedMessagesRef.current, id, text);
							setQueuedMessages(queuedMessagesRef.current);
						}}
						onSteer={(id) => {
							queuedMessagesRef.current = steerQueuedAgentMessage(queuedMessagesRef.current, id);
							setQueuedMessages(queuedMessagesRef.current);
							if (runningRef.current) abort.current?.abort();
							else {
								const [next, ...remaining] = queuedMessagesRef.current;
								if (next) {
									queuedMessagesRef.current = remaining;
									setQueuedMessages(remaining);
									void send(next.text, next);
								}
							}
						}}
					/>
					{busy && (
						<div role="status" aria-live="polite" className="mx-auto w-full max-w-3xl space-y-1 px-5 py-2 text-sm text-fg-muted">
							{activeTool && (
								<div className="flex items-center gap-2">
									<LoaderCircle size={14} className="shrink-0 animate-spin" aria-hidden="true" />
									<span>{activeAgentToolLabel(activeTool.toolName, t)}{activeTool.detail ? ` — ${activeTool.detail}` : ""}</span>
								</div>
							)}
							<div className="flex items-center gap-2">
								<LoaderCircle size={14} className="shrink-0 animate-spin" aria-hidden="true" />
								<span>{t("agent.panel.working")}</span>
							</div>
						</div>
					)}
					<McpPendingServers
						servers={temporaryMcp}
						busy={savingMcp || busy}
						onSave={(server, always) => void saveTemporaryMcp(server, always)}
						onRemove={(server) => setTemporaryMcp(temporaryMcpRef.current.filter((item) => item.id !== server.id))}
					/>
					<ChatFileChips files={files} onRemove={(name) => setFiles(filesRef.current.filter((file) => file.name !== name))} />
					<form
						className="relative mx-auto w-full max-w-3xl px-3 pb-3 pt-1"
						onSubmit={(event) => {
							event.preventDefault();
							void submitMessage(input);
						}}
					>
						<Textarea
							ref={inputRef}
							rows={1}
							className="min-h-0 w-full resize-none rounded-xl border border-line bg-surface-subtle px-3.5 py-3 pr-24 text-sm leading-5 text-fg placeholder:text-fg-muted focus-visible:border-line-strong focus-visible:bg-surface"
							value={input}
							onChange={(event) => setInput(event.target.value)}
							onKeyDown={(event) => {
								if (!shouldSubmitAgentInput(event)) return;
								event.preventDefault();
								if ((input.trim() || files.length) && settings && providerConfigured && !loadingConversation) {
									event.currentTarget.form?.requestSubmit();
								}
							}}
							placeholder={t("agent.panel.promptPlaceholder")}
							name="message"
							disabled={!settings || !providerConfigured || loadingConversation}
						/>
						<div className="absolute bottom-5 right-5 flex items-center justify-end gap-1.5">
							<Input
								ref={fileInputRef}
								type="file"
								multiple
								accept={CHAT_FILE_ACCEPT}
								className="hidden"
								onChange={(event) => {
									const picked = Array.from(event.target.files ?? []);
									event.target.value = "";
									if (picked.length) void attachFiles(picked);
								}}
							/>
							<IconButton
								className="p-1.5"
								aria-label={t("agent.files.attach")}
								title={t("agent.files.attach")}
								disabled={!settings || !providerConfigured || loadingConversation}
								onClick={() => fileInputRef.current?.click()}
							>
								<Paperclip size={16} />
							</IconButton>
							{busy ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => abort.current?.abort()}
									className="h-8 w-8 rounded-md p-0"
									aria-label={t("agent.panel.stop")}
									title={t("agent.panel.stop")}
								>
									<Pause size={15} />
								</Button>
							) : (
								<Button
									type="submit"
									size="sm"
									className="h-8 w-8 rounded-md p-0"
									disabled={(!input.trim() && !files.length) || !settings || !providerConfigured || loadingConversation}
									aria-label={t("agent.panel.send")}
									title={t("agent.panel.send")}
								>
									<Send size={15} />
								</Button>
							)}
						</div>
					</form>
				</>
			)}
			{view === "settings" && (
				<div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 text-sm">
					{!canManage && <p className="text-fg-body">{t("agent.panel.needPermission")}</p>}
					{settings && (
						<>
							<div className="space-y-2">
								<Label htmlFor="agent-panel-reviewer">{t("agent.panel.reviewer")}</Label>
								<Select
									id="agent-panel-reviewer"
									containerClassName="flex w-full"
									className="p-2"
									value={settings.reviewerUserId ?? ""}
									disabled={!canManage}
									onChange={(event) => setSettings({ ...settings, reviewerUserId: event.target.value })}
								>
									{reviewers.map((reviewer) => (
										<option key={reviewer.id} value={reviewer.id}>{reviewer.name} ({reviewer.email})</option>
									))}
								</Select>
							</div>
							<div className="space-y-2">
								<Label htmlFor="agent-panel-model">{t("agent.panel.model")}</Label>
								<Select
									id="agent-panel-model"
									containerClassName="flex w-full"
									className="p-2"
									value={settings.modelId ?? ""}
									disabled={!canManage || !availableModels.length}
									onChange={(event) => setSettings({ ...settings, modelId: event.target.value })}
								>
									{!availableModels.length && <option value="">{t("agent.panel.noModels")}</option>}
									{availableModels.map((model) => (
										<option key={model} value={model}>{model}</option>
									))}
								</Select>
							</div>
							<div className="flex items-center justify-between gap-3">
								<span className="text-fg-body">{t("agent.panel.autoDraft")}</span>
								<Switch
									checked={settings.autoDraftEnabled}
									disabled={!canManage || autoReplyEnabled}
									onCheckedChange={(checked) => setSettings({ ...settings, autoDraftEnabled: checked })}
									aria-label={t("agent.panel.autoDraft")}
								/>
							</div>
							{autoReplyEnabled && <p className="text-warning">{t("agent.panel.disableOoo")}</p>}
							<div className="space-y-2">
								<Label htmlFor="agent-panel-instructions">{t("agent.panel.instructions")}</Label>
								<Textarea
									id="agent-panel-instructions"
									className="min-h-32"
									value={settings.instructions}
									disabled={!canManage}
									onChange={(event) => setSettings({ ...settings, instructions: event.target.value })}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="agent-panel-daily-limit">{t("agent.panel.dailyLimit")}</Label>
								<Input
									id="agent-panel-daily-limit"
									type="number"
									min="1"
									max="100"
									value={settings.dailyLimit}
									disabled={!canManage}
									onChange={(event) => setSettings({ ...settings, dailyLimit: Number(event.target.value) })}
								/>
							</div>
							<Button type="button" size="sm" disabled={!canManage || busy} onClick={() => void saveSettings()}>
								{t("agent.panel.save")}
							</Button>
						</>
					)}
					<p className="text-xs text-fg-muted">{t("agent.panel.privacy")}</p>
					{jobs.filter((job) => job.status === "failed" || job.status === "skipped").slice(0, 5).map((job) => (
						<p key={job.id} className="text-xs text-fg-body">
							{job.status}: {job.reason}
							{job.status === "failed" && (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="ml-2 h-auto px-1 py-0 text-xs text-accent underline hover:bg-transparent hover:text-accent-strong"
									onClick={() => void retryJob(job.id)}
								>
									{t("agent.panel.retry")}
								</Button>
							)}
						</p>
					))}
				</div>
			)}
			{draftReview && (
				<SendReview
					approvalId={draftReview.approvalId}
					snapshot={draftReview.snapshot}
					onClose={() => setDraftReview(null)}
					onSent={() => {
						setMessages((current) => markAgentDraftSent(current, draftReview.draftId));
						setDraftReview(null);
						void refresh();
					}}
				/>
			)}
		</section>
	);
}
