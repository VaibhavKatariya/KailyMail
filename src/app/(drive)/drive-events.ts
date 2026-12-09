export const DRIVE_UPLOAD_EVENT = "kailymail:drive-upload";
export const DRIVE_NEW_FOLDER_EVENT = "kailymail:drive-new-folder";
/** Detail: `DriveStorageDetail`. Sent by the page whenever a listing loads. */
export const DRIVE_STORAGE_EVENT = "kailymail:drive-storage";
/** Sent after a listing loads so the sidebar can refresh its folder list. */
export const DRIVE_FOLDERS_EVENT = "kailymail:drive-folders";

/** Asks the open listing to reload, e.g. after the sidebar created a folder. */
export const DRIVE_REFRESH_EVENT = "kailymail:drive-refresh";

export type DriveStorageDetail = { used: number; limit: number | null };
