-- Blueprint audit 2026-11-27 (API-1). Additive.
--
-- When a player last left an Alliance: joining or founding another waits ALLIANCE_REJOIN_MINUTES
-- (server/core/groves.ts), so one account cannot churn join/leave lines into any Alliance's chat.
alter table players add column if not exists grove_left_at bigint not null default 0;
