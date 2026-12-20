CREATE TABLE `notifications` (
	`id` varchar(191) NOT NULL,
	`user_id` varchar(191) NOT NULL,
	`category` varchar(64) NOT NULL,
	`type` longtext NOT NULL,
	`title` longtext NOT NULL,
	`body` longtext NOT NULL,
	`url` longtext NOT NULL,
	`tag` longtext NOT NULL,
	`urgency` longtext NOT NULL DEFAULT ('normal'),
	`dedupe_key` varchar(191),
	`metadata` longtext,
	`read_at` bigint,
	`created_at` bigint NOT NULL,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`),
	CONSTRAINT `notifications_user_dedupe_idx` UNIQUE(`user_id`,`dedupe_key`),
	KEY `notifications_user_created_idx` (`user_id`,`created_at`),
	KEY `notifications_user_read_idx` (`user_id`,`read_at`),
	CONSTRAINT `notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade
);--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`id` varchar(191) NOT NULL,
	`user_id` varchar(191) NOT NULL,
	`category` varchar(64) NOT NULL,
	`in_app_enabled` boolean NOT NULL DEFAULT true,
	`push_enabled` boolean NOT NULL DEFAULT true,
	`updated_at` bigint NOT NULL,
	CONSTRAINT `notification_preferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `notification_preferences_user_category_idx` UNIQUE(`user_id`,`category`),
	CONSTRAINT `notification_preferences_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade
);
