CREATE TABLE `foama_device_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `foama_device_limits_expires_idx` ON `foama_device_limits` (`expires`);--> statement-breakpoint
CREATE TABLE `foama_device_pairs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_hash` text NOT NULL,
	`guest_hash` text,
	`invite_hash` text,
	`version` integer NOT NULL,
	`envelope` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `foama_device_pairs_expires_idx` ON `foama_device_pairs` (`expires`);