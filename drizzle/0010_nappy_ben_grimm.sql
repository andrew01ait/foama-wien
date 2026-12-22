CREATE TABLE `site_usage_feature_daily` (
	`day` text NOT NULL,
	`feature` text NOT NULL,
	`n` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `feature`)
);
