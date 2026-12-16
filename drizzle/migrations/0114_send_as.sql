ALTER TABLE `app_settings` ADD `send_as_enabled` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `domains` ADD `send_as` integer DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE TABLE `send_as_addresses` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`address` text NOT NULL,
	`name` text,
	`reply_to` text,
	`method` text DEFAULT 'none' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`code_hash` text,
	`code_expires_at` integer,
	`code_attempts` integer DEFAULT 0 NOT NULL,
	`smtp_host` text,
	`smtp_port` integer,
	`smtp_security` text,
	`smtp_username` text,
	`smtp_password` text,
	`domain_id` text,
	`verified_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`domain_id`) REFERENCES `domains`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `send_as_addresses_user_address_idx` ON `send_as_addresses` (`user_id`,`address`);
--> statement-breakpoint
CREATE INDEX `send_as_addresses_domain_idx` ON `send_as_addresses` (`domain_id`);
