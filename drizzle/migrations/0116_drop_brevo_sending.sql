UPDATE `domains` SET `sending_provider` = 'none' WHERE `sending_provider` = 'brevo';--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_app_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`app_name` text DEFAULT 'KailyMail' NOT NULL,
	`drive_storage_limit_bytes` integer,
	`resend_api_key` text,
	`aws_config` text,
	`ses_receiving` text,
	`resend_webhook_id` text,
	`resend_webhook_secret` text,
	`icon_key` text,
	`agent_enabled` integer DEFAULT 1 NOT NULL,
	`agent_provider` text,
	`agent_preset` text,
	`agent_base_url` text,
	`agent_api_key` text,
	`agent_model` text,
	`agent_model_rates` text,
	`spamhaus_dqs_key` text,
	`abusech_auth_key` text,
	`spam_domain_age_check` integer DEFAULT true NOT NULL,
	`spam_brands` text,
	`auto_update` integer DEFAULT 0 NOT NULL,
	`auto_update_channel` text DEFAULT 'release' NOT NULL,
	`auto_update_dispatched_version` text,
	`dav_enabled` integer DEFAULT 0 NOT NULL,
	`send_as_enabled` integer DEFAULT false NOT NULL,
	`suppression_mode` text DEFAULT 'off' NOT NULL,
	`resend_events_webhook_id` text,
	`resend_events_webhook_secret` text,
	`ses_feedback` text,
	`updated_at` integer NOT NULL
);--> statement-breakpoint
INSERT INTO `__new_app_settings`("id", "app_name", "drive_storage_limit_bytes", "resend_api_key", "aws_config", "ses_receiving", "resend_webhook_id", "resend_webhook_secret", "icon_key", "agent_enabled", "agent_provider", "agent_preset", "agent_base_url", "agent_api_key", "agent_model", "agent_model_rates", "spamhaus_dqs_key", "abusech_auth_key", "spam_domain_age_check", "spam_brands", "auto_update", "auto_update_channel", "auto_update_dispatched_version", "dav_enabled", "send_as_enabled", "suppression_mode", "resend_events_webhook_id", "resend_events_webhook_secret", "ses_feedback", "updated_at") SELECT "id", "app_name", "drive_storage_limit_bytes", "resend_api_key", "aws_config", "ses_receiving", "resend_webhook_id", "resend_webhook_secret", "icon_key", "agent_enabled", "agent_provider", "agent_preset", "agent_base_url", "agent_api_key", "agent_model", "agent_model_rates", "spamhaus_dqs_key", "abusech_auth_key", "spam_domain_age_check", "spam_brands", "auto_update", "auto_update_channel", "auto_update_dispatched_version", "dav_enabled", "send_as_enabled", "suppression_mode", "resend_events_webhook_id", "resend_events_webhook_secret", "ses_feedback", "updated_at" FROM `app_settings`;--> statement-breakpoint
PRAGMA legacy_alter_table=ON;--> statement-breakpoint
DROP TABLE `app_settings`;--> statement-breakpoint
ALTER TABLE `__new_app_settings` RENAME TO `app_settings`;--> statement-breakpoint
PRAGMA legacy_alter_table=OFF;--> statement-breakpoint
PRAGMA foreign_keys=ON;
