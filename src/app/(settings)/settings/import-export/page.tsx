"use client";

import SettingsExportPage from "@/app/(settings)/settings/export/page";
import SettingsImportPage from "@/app/(settings)/settings/import/page";
import { useLanguage } from "@/components/language-provider";
import { SettingsPageHeader } from "@/components/settings/settings-heading";
import { useIsSettingVisible } from "@/components/settings/settings-modal-context";

export default function SettingsImportExportPage() {
	const { t } = useLanguage();
	const showImport = useIsSettingVisible("import");
	const showExport = useIsSettingVisible("export");

	return (
		<div className="flex flex-1 flex-col pb-4">
			<SettingsPageHeader title={t("settings.nav.importExport")} />
			<div className="flex flex-col gap-8">
				{showImport && (
					<div id="import" className="scroll-mt-20">
						<SettingsImportPage />
					</div>
				)}
				{showExport && (
					<div id="export" className="scroll-mt-20">
						<SettingsExportPage />
					</div>
				)}
			</div>
		</div>
	);
}
