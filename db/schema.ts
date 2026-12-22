import {sql} from 'drizzle-orm';
import {sqliteTable,text,integer,index,uniqueIndex,primaryKey,check} from 'drizzle-orm/sqlite-core';
export const transfers=sqliteTable('foama_transfers',{
 id:text('id').primaryKey(),readHash:text('read_hash').notNull(),writeHash:text('write_hash').notNull(),
 expires:integer('expires').notNull(),state:text('state').notNull().default('waiting'),
 direction:text('direction').notNull(),payload:text('payload'),capabilities:text('capabilities')
},t=>[index('foama_transfers_expires_idx').on(t.expires)]);
export const pushSubscriptions=sqliteTable('foama_push_subscriptions',{
 id:text('id').primaryKey(),authHash:text('auth_hash').notNull(),endpointHash:text('endpoint_hash').notNull().unique(),
 sealed:text('sealed').notNull(),expires:integer('expires').notNull(),lastSent:integer('last_sent').notNull().default(0),
 lastTest:integer('last_test').notNull().default(0),day:text('day').notNull().default(''),dayCount:integer('day_count').notNull().default(0),
 retryAfter:integer('retry_after').notNull().default(0)
},t=>[index('foama_push_expires_idx').on(t.expires)]);
export const pushDeliveries=sqliteTable('foama_push_deliveries',{
 id:text('id').primaryKey(),subscriptionId:text('subscription_id').notNull().references(()=>pushSubscriptions.id,{onDelete:'cascade'}),created:integer('created').notNull()
},t=>[index('foama_push_delivery_sub_idx').on(t.subscriptionId)]);
// Encrypted event references, transport attempts and bounded display receipts.
export const pushOutbox=sqliteTable('foama_push_outbox',{
 id:text('id').primaryKey(),subscriptionId:text('subscription_id').notNull().references(()=>pushSubscriptions.id,{onDelete:'cascade'}),
 eventKey:text('event_key').notNull(),sealed:text('sealed').notNull(),kind:text('kind').notNull(),
 created:integer('created').notNull(),expires:integer('expires').notNull(),nextAttempt:integer('next_attempt').notNull(),
 attempts:integer('attempts').notNull().default(0),status:text('status').notNull().default('pending'),
 leaseUntil:integer('lease_until').notNull().default(0),leaseToken:text('lease_token').notNull().default(''),
 validUntil:integer('valid_until').notNull().default(0),sentAt:integer('sent_at').notNull().default(0),
 acceptedAt:integer('accepted_at').notNull().default(0),shownAt:integer('shown_at').notNull().default(0),
 clickedAt:integer('clicked_at').notNull().default(0),suppressedAt:integer('suppressed_at').notNull().default(0),reason:text('reason').notNull().default('')
},t=>[index('foama_push_outbox_due_idx').on(t.status,t.nextAttempt),index('foama_push_outbox_sub_idx').on(t.subscriptionId),uniqueIndex('foama_push_outbox_event_idx').on(t.subscriptionId,t.eventKey)]);
export const pushRuntime=sqliteTable('foama_push_runtime',{
 id:text('id').primaryKey(),lastCheck:integer('last_check').notNull().default(0),lastSuccess:integer('last_success').notNull().default(0),
 nextAllowed:integer('next_allowed').notNull().default(0),leaseUntil:integer('lease_until').notNull().default(0),leaseToken:text('lease_token').notNull().default(''),
 cursor:text('cursor').notNull().default(''),status:text('status').notNull().default('idle'),result:text('result').notNull().default('{}')
});
// Public operator facts only; never associate checks with devices, GPS or users.
export const stationLineConfirmations=sqliteTable('foama_station_lines',{
 id:text('id').primaryKey(),stationId:text('station_id').notNull(),route:text('route').notNull(),mode:text('mode').notNull(),
 firstSeen:integer('first_seen').notNull(),lastSeen:integer('last_seen').notNull()
},t=>[index('foama_station_lines_station_idx').on(t.stationId),index('foama_station_lines_seen_idx').on(t.lastSeen)]);
export const stationCheckDays=sqliteTable('foama_station_check_days',{
 id:text('id').primaryKey(),stationId:text('station_id').notNull(),day:text('day').notNull(),band:integer('band').notNull(),
 firstChecked:integer('first_checked').notNull(),lastChecked:integer('last_checked').notNull()
},t=>[index('foama_station_check_station_idx').on(t.stationId),index('foama_station_check_time_idx').on(t.lastChecked)]);
// Bounded aggregate service usage only; never store search inputs or identity.
export const journeyBudget=sqliteTable('foama_journey_budget',{
 id:text('id').primaryKey(),kind:text('kind').notNull(),hour:integer('hour').notNull(),count:integer('count').notNull()
});
export const deviceSyncLimits=sqliteTable('foama_device_limits',{
 id:text('id').primaryKey(),count:integer('count').notNull(),expires:integer('expires').notNull(),
},t=>[index('foama_device_limits_expires_idx').on(t.expires)]);
export const deviceSyncPairs=sqliteTable('foama_device_pairs',{
 id:text('id').primaryKey(),ownerHash:text('owner_hash').notNull(),guestHash:text('guest_hash'),inviteHash:text('invite_hash'),
 version:integer('version').notNull(),envelope:text('envelope').notNull(),expires:integer('expires').notNull(),
},t=>[index('foama_device_pairs_expires_idx').on(t.expires)]);

// App usage: daily aggregate cells only, never events or user/device identifiers.
export const siteUsageDaily=sqliteTable('site_usage_daily',{
 day:text('day').notNull(),kind:text('kind').notNull(),source:text('source').notNull(),
 country:text('country').notNull(),n:integer('n').notNull().default(0)
},t=>[primaryKey({columns:[t.day,t.kind,t.source,t.country]}),
 check('site_usage_daily_kind_ck',sql`${t.kind} IN ('landing','pwa')`)]);
export const siteUsageAdmin=sqliteTable('site_usage_admin',{
 id:integer('id').primaryKey(),salt:text('salt').notNull(),passwordHash:text('password_hash').notNull(),
 attempts:integer('attempts').notNull().default(0),attemptWindow:integer('attempt_window').notNull().default(0)
},t=>[check('site_usage_admin_id_ck',sql`${t.id}=1`)]);
export const siteUsageSessions=sqliteTable('site_usage_sessions',{
 tokenHash:text('token_hash').primaryKey().notNull(),expires:integer('expires').notNull()
});
export const siteUsageAndroid=sqliteTable('site_usage_android',{
 day:text('day').primaryKey().notNull(),activeUsers:integer('active_users').notNull()
},t=>[check('site_usage_android_users_ck',sql`${t.activeUsers}>=0`)]);
export const siteUsageExchanges=sqliteTable('site_usage_exchanges',{
 day:text('day').notNull(),kind:text('kind').notNull(),n:integer('n').notNull().default(0)
},t=>[primaryKey({columns:[t.day,t.kind]}),
 check('site_usage_exchanges_kind_ck',sql`${t.kind} IN ('device-sync','contact-sync','online-turn','phone-transfer','live-share','referee-room')`)]);

export const siteUsageDeviceDaily=sqliteTable('site_usage_device_daily',{
 day:text('day').notNull(),kind:text('kind').notNull(),device:text('device').notNull(),
 n:integer('n').notNull().default(0)
},t=>[primaryKey({columns:[t.day,t.kind,t.device]}),
 check('site_usage_device_kind_ck',sql`${t.kind} IN ('landing','pwa')`),
 check('site_usage_device_type_ck',sql`${t.device} IN ('computer','phone','tablet','unknown')`)]);

export const siteUsageFeatureDaily=sqliteTable('site_usage_feature_daily',{
 day:text('day').notNull(),feature:text('feature').notNull(),n:integer('n').notNull().default(0)
},t=>[primaryKey({columns:[t.day,t.feature]})]);
