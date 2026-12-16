ALTER TABLE `app_settings` ADD `send_as_enabled` boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE `domains` ADD `send_as` boolean NOT NULL DEFAULT false;--> statement-breakpoint
CREATE TABLE `send_as_addresses` (
	`id` varchar(191) NOT NULL,
	`user_id` varchar(191) NOT NULL,
	`address` varchar(191) NOT NULL,
	`name` longtext,
	`reply_to` longtext,
	`method` varchar(64) NOT NULL DEFAULT 'none',
	`status` varchar(64) NOT NULL DEFAULT 'pending',
	`code_hash` longtext,
	`code_expires_at` bigint,
	`code_attempts` bigint NOT NULL DEFAULT 0,
	`smtp_host` longtext,
	`smtp_port` bigint,
	`smtp_security` varchar(64),
	`smtp_username` longtext,
	`smtp_password` longtext,
	`domain_id` varchar(191),
	`verified_at` bigint,
	`created_at` bigint NOT NULL,
	CONSTRAINT `send_as_addresses_id` PRIMARY KEY(`id`),
	CONSTRAINT `send_as_addresses_user_address_idx` UNIQUE(`user_id`,`address`),
	KEY `send_as_addresses_domain_idx` (`domain_id`),
	CONSTRAINT `send_as_addresses_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade,
	CONSTRAINT `send_as_addresses_domain_id_fk` FOREIGN KEY (`domain_id`) REFERENCES `domains`(`id`) ON DELETE set null
);
