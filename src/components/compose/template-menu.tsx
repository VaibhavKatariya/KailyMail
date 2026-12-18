"use client";

import { useEffect, useState } from "react";
import { FileText, Plus, Trash2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { textToHtml } from "./rich-text-utils";
import type { ComposeTemplate, TemplateMenuProps } from "./template-types";

export function TemplateMenu({ onApply, onNew }: TemplateMenuProps) {
	const { t } = useLanguage();
	const [templates, setTemplates] = useState<ComposeTemplate[]>([]);

	useEffect(() => {
		void authFetch("/api/templates", { cache: "no-store" })
			.then(async (response) => {
				if (response.ok) setTemplates(((await response.json()) as { templates: ComposeTemplate[] }).templates);
			})
			.catch(() => {});
	}, []);
	async function remove(id: string) {
		const response = await authFetch(`/api/templates/${id}`, { method: "DELETE" });
		if (response.ok) setTemplates((current) => current.filter((template) => template.id !== id));
	}

	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger icon={<FileText className="h-4 w-4" />}>
				{t("template.menu")}
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent sideOffset={4} className="flex max-h-80 w-64 flex-col p-1">
				<div className="min-h-0 flex-1 overflow-y-auto">
					{templates.length === 0 && <p className="px-3 py-2 text-xs text-fg-muted">{t("template.none")}</p>}
					{templates.map((template) => (
						<DropdownMenuItem
							key={template.id}
							onSelect={() => onApply({ title: template.subject ?? "", html: template.htmlBody ?? textToHtml(template.textBody ?? "") })}
							className="group justify-between gap-2"
						>
							<span className="whitespace-normal break-words">{template.subject || t("template.untitled")}</span>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={t("template.delete")}
								onPointerDown={(event) => event.stopPropagation()}
								onClick={(event) => { event.stopPropagation(); void remove(template.id); }}
								className="h-6 w-6 shrink-0 rounded-md p-1 text-fg-subtle opacity-0 hover:bg-danger-tint hover:text-danger-text group-hover:opacity-100 group-focus:opacity-100"
							>
								<Trash2 className="h-3.5 w-3.5" />
							</Button>
						</DropdownMenuItem>
					))}
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem icon={<Plus className="h-4 w-4" />} onSelect={onNew} className="text-accent data-[highlighted]:text-accent-strong">
					{t("template.new")}
				</DropdownMenuItem>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}
