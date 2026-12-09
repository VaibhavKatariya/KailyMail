ALTER TABLE `app_settings` ALTER COLUMN `app_name` SET DEFAULT ('KailyMail');--> statement-breakpoint
UPDATE `app_settings` SET `app_name` = 'KailyMail' WHERE `id` = 'default' AND `app_name` = 'kailymail';
