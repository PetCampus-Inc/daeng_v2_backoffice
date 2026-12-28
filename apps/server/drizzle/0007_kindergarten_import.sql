CREATE TABLE `kindergarten_import_item` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`import_id` bigint NOT NULL,
	`place_id` varchar(64),
	`result` enum('IMPORTED','OVERWRITTEN','SKIPPED') NOT NULL,
	`warning_codes` json NOT NULL,
	`data` json NOT NULL,
	CONSTRAINT `kindergarten_import_item_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `kindergarten_import` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`file_name` varchar(255) NOT NULL,
	`duplicate_policy` enum('SKIP','OVERWRITE') NOT NULL,
	`status` enum('PENDING','SUCCEEDED','FAILED') NOT NULL DEFAULT 'PENDING',
	`actor_member_id` int NOT NULL,
	`actor_email` varchar(320) NOT NULL,
	`requested_count` int NOT NULL,
	`imported_count` int NOT NULL,
	`overwritten_count` int NOT NULL,
	`skipped_count` int NOT NULL,
	`warning_count` int NOT NULL,
	`failure_reason` varchar(255),
	`created_at` datetime(3) NOT NULL,
	`completed_at` datetime(3),
	CONSTRAINT `kindergarten_import_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `kindergarten_import_item` ADD CONSTRAINT `kindergarten_import_item_import_id_kindergarten_import_id_fk` FOREIGN KEY (`import_id`) REFERENCES `kindergarten_import`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_kindergarten_import_item_import` ON `kindergarten_import_item` (`import_id`);--> statement-breakpoint
CREATE INDEX `idx_kindergarten_import_item_place` ON `kindergarten_import_item` (`place_id`);--> statement-breakpoint
CREATE INDEX `idx_kindergarten_import_created_at` ON `kindergarten_import` (`created_at`);