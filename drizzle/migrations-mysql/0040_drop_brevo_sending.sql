UPDATE `domains` SET `sending_provider` = 'none' WHERE `sending_provider` = 'brevo';--> statement-breakpoint
ALTER TABLE `app_settings` DROP COLUMN `brevo_api_key`;
