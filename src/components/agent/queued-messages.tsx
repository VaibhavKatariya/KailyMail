"use client";

import { useState } from "react";
import { CornerDownRight, Pencil, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, IconButton, Textarea } from "@/design-system";
import type { QueuedAgentMessagesProps } from "./types";

export function QueuedAgentMessages({ messages, running, onRemove, onEdit, onSteer }: QueuedAgentMessagesProps) {
	const { t } = useLanguage();
	const [editingId, setEditingId] = useState<string | null>(null);
	const [editText, setEditText] = useState("");
	if (!messages.length) return null;
	return (
		<div className="mx-auto w-full max-w-3xl px-3" aria-label={t("agent.queue.label")}>
			<div className="max-h-48 overflow-y-auto rounded-t-xl border border-b-0 border-line bg-surface-subtle px-2 py-1 shadow-whisper">
				{messages.map((item) => (
					<div key={item.id} className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-sm text-fg-body hover:bg-canvas-hover">
						<CornerDownRight size={15} className="shrink-0 text-fg-muted" aria-hidden="true" />
						{editingId === item.id ? (
							<form
								className="flex min-w-0 flex-1 items-center gap-2"
								onSubmit={(event) => {
									event.preventDefault();
									if (!editText.trim()) return;
									onEdit(item.id, editText);
									setEditingId(null);
								}}
							>
								<Textarea
									autoFocus
									rows={2}
									className="min-h-0 min-w-0 flex-1 resize-y px-2 py-1"
									value={editText}
									onChange={(event) => setEditText(event.target.value)}
									aria-label={t("agent.queue.edit")}
								/>
								<Button type="submit" size="sm" disabled={!editText.trim()}>
									{t("settings.autoReply.save")}
								</Button>
								<Button type="button" variant="ghost" size="sm" onClick={() => setEditingId(null)}>
									{t("common.cancel")}
								</Button>
							</form>
						) : (
							<>
								<span className="min-w-0 flex-1 truncate" title={item.text}>{item.text}</span>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									onClick={() => onSteer(item.id)}
									title={running ? t("agent.queue.steerTitle") : t("agent.queue.sendNowTitle")}
								>
									{running ? t("agent.queue.steer") : t("agent.queue.sendNow")}
								</Button>
								<IconButton
									className="rounded-md p-1.5"
									aria-label={t("agent.queue.edit")}
									title={t("agent.queue.edit")}
									onClick={() => {
										setEditingId(item.id);
										setEditText(item.text);
									}}
								>
									<Pencil size={15} />
								</IconButton>
								<IconButton
									className="rounded-md p-1.5 hover:bg-danger-tint hover:text-danger-text"
									aria-label={t("agent.queue.remove")}
									title={t("agent.queue.remove")}
									onClick={() => onRemove(item.id)}
								>
									<Trash2 size={15} />
								</IconButton>
							</>
						)}
					</div>
				))}
			</div>
		</div>
	);
}
