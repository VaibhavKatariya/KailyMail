"use client";

import { useState } from "react";
import { ChevronLeft, Wrench } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import type { AgentDraftAction, AgentEmailReference, AgentMessage, AgentTurnProps } from "./types";
import { agentActionProposal, agentToolLabel, draftFromToolContent, isAgentChangeAction, parseAgentToolContent } from "./utils";
import { AgentEmailLink } from "./email-link";

function emailReferences(value: Record<string, unknown>): AgentEmailReference[] {
	if (Array.isArray(value.emails)) return value.emails.filter((item): item is AgentEmailReference => !!item && typeof item === "object" && typeof item.id === "string");
	if (typeof value.id === "string" && typeof value.subject === "string") return [value as AgentEmailReference];
	return [];
}

export function AgentToolActivity({ item, forceOpen }: { item: AgentMessage; forceOpen: boolean }) {
	const { t } = useLanguage();
	const [open, setOpen] = useState(forceOpen);
	const [prevForceOpen, setPrevForceOpen] = useState(forceOpen);
	if (forceOpen !== prevForceOpen) {
		setPrevForceOpen(forceOpen);
		setOpen(forceOpen);
	}
	const display = agentToolLabel(item.toolName, item.toolState, item.content, t, item.detail);
	const result = parseAgentToolContent(item.content);
	const emails = result ? emailReferences(result) : [];
	return <details className="group/tool text-xs text-fg-secondary" open={forceOpen || open} onToggle={(event) => { if (!forceOpen) setOpen(event.currentTarget.open); }}>
		<summary className="flex w-full max-w-full cursor-pointer list-none items-center gap-1.5 text-sm text-fg-muted [&::-webkit-details-marker]:hidden">
			<Wrench size={13} className="shrink-0 text-fg-subtle" aria-hidden="true" />
			<span className="truncate flex-1 min-w-0">{display.label}</span>
			<ChevronLeft size={13} className="shrink-0 text-fg-subtle transition-transform group-open/tool:-rotate-90" aria-hidden="true" />
		</summary>
		<div className="mt-1.5 space-y-2 pl-5 text-fg-secondary">
			<p>{display.description}</p>
			{emails.length > 0 && <ul className="space-y-1.5">{emails.map((email) => <li key={email.id} className="break-words"><AgentEmailLink email={email} className="font-medium text-accent hover:text-accent-strong hover:underline" />{email.from && <span className="text-fg-muted"> · {email.from}</span>}{email.snippet && <p className="line-clamp-2 text-fg-muted">{email.snippet}</p>}</li>)}</ul>}
			{result && Object.entries(result).filter(([key, value]) => !["emails", "text", "attachments", "result", "id", "subject", "from", "snippet", "url", "reviewUrl", "action", "status", "serverId", "serverUrl", "saved", "note", "body", "threadTruncated", "contentTrust"].includes(key) && value !== null && typeof value !== "object").map(([key, value]) => <p key={key} className="break-words"><span className="text-fg-muted">{key.replace(/([A-Z])/g, " $1")}: </span>{String(value)}</p>)}
			{Array.isArray(result?.templates) && result.templates.length > 0 && <p className="break-words">{result.templates.join(", ")}</p>}
			{typeof result?.body === "string" && <p className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words">{result.body}</p>}
			{typeof result?.text === "string" && <p className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words">{result.text}</p>}
			{Array.isArray(result?.attachments) && result.attachments.length > 0 && <p>{t("agent.activity.attachments", { list: result.attachments.map((file: { filename?: string }) => file.filename || t("agent.activity.attachment")).join(", ") })}</p>}
			{!result && item.content && <p className="whitespace-pre-wrap break-words">{item.content}</p>}
		</div>
	</details>;
}

export function AgentDraftActions({ action, onOpenDraft, onApproveDraft, approvingId }: { action: AgentDraftAction } & Pick<AgentTurnProps, "onOpenDraft" | "onApproveDraft" | "approvingId">) {
	const { t } = useLanguage();
	return <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
		<Button type="button" variant="outline" size="sm" onClick={() => onOpenDraft(action.draftId)}>{t("agent.activity.editDraft")}</Button>
		<Button type="button" size="sm" disabled={approvingId === action.draftId} onClick={() => onApproveDraft(action.draftId, action.revision)}>{action.scheduledAt ? t("agent.activity.schedule") : t("agent.activity.approveSend")}</Button>
	</div>;
}

export function AgentPendingActions({ item, onApproveAction, approvingId }: Pick<AgentTurnProps, "onApproveAction" | "approvingId"> & { item: AgentMessage }) {
	const { t } = useLanguage();
	const proposal = agentActionProposal(item.content);
	if (proposal?.link && /^https?:\/\//i.test(proposal.link)) return <p className="text-xs"><a href={proposal.link} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-accent underline">{t("agent.action.finishUnsubscribe")}</a></p>;
	if (proposal?.status !== "pending_approval" || draftFromToolContent(item.content)) return null;
	if (isAgentChangeAction(proposal.action)) return <div className="space-y-2 text-xs">
		<p className="font-medium text-fg">{t(`agent.action.${proposal.action}`)}</p>
		{proposal.emails && <ul className="space-y-1">{proposal.emails.map((email) => <li key={email.id}><AgentEmailLink email={email} className="font-medium text-accent underline" /></li>)}</ul>}
		<pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-surface-subtle p-3 font-mono text-fg-body">{JSON.stringify(proposal.changes, null, 2)}</pre>
		<div className="flex justify-end"><Button type="button" size="sm" disabled={!item.recordId || approvingId === item.id} onClick={() => onApproveAction(item)}>{approvingId === item.id ? t("agent.activity.approving") : t("agent.action.approve")}</Button></div>
	</div>;
	if (proposal.action === "mcp_call_tool") return <div className="space-y-2 text-xs">
		<p className="break-words font-medium text-fg">{t("agent.mcp.approvalTitle", { server: proposal.server ?? "", tool: proposal.tool ?? "" })}</p>
		<pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-surface-subtle p-3 font-mono text-fg-body">{JSON.stringify(proposal.changes, null, 2)}</pre>
		<div className="flex flex-wrap items-center justify-end gap-3">
			<Button type="button" variant="ghost" size="sm" disabled={!item.recordId || approvingId === item.id} onClick={() => onApproveAction(item, "deny")}>{t("agent.mcp.deny")}</Button>
			{proposal.saved && <Button type="button" variant="outline" size="sm" disabled={!item.recordId || approvingId === item.id} onClick={() => onApproveAction(item, "always")}>{t("agent.mcp.alwaysAllow")}</Button>}
			<Button type="button" size="sm" disabled={!item.recordId || approvingId === item.id} onClick={() => onApproveAction(item)}>{approvingId === item.id ? t("agent.activity.approving") : t("agent.mcp.run")}</Button>
		</div>
	</div>;
	return <div className="space-y-2 text-xs">
		{proposal.emails && <ul className="space-y-1">{proposal.emails.map((email) => <li key={email.id}><AgentEmailLink email={email} className="font-medium text-accent hover:text-accent-strong hover:underline" /></li>)}</ul>}
		{proposal.changes && <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-surface-subtle p-3 font-mono text-fg-body">{JSON.stringify(proposal.changes, null, 2)}</pre>}
		<div className="flex flex-wrap items-center justify-end gap-3">
			<Button type="button" size="sm" disabled={!item.recordId || approvingId === item.id} onClick={() => onApproveAction(item)}>{approvingId === item.id ? t("agent.activity.approving") : proposal.action === "edit_draft" ? t("agent.calendarReview.confirmUpdate") : proposal.action === "discard_draft" ? t("agent.activity.approveDiscard") : proposal.action === "mark_email_read" ? t("agent.activity.approveStatus") : t("agent.activity.approveMove", { destination: proposal.destination })}</Button>
		</div>
	</div>;
}
