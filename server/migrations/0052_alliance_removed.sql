-- Blueprint audit 2026-11-27 (API-1, the leader's remove-member action). Additive.
--
-- The Alliance a leader last removed this player from, and until when they may not join it again
-- (ALLIANCE_REMOVED_DAYS in server/core/groves.ts). One per player: it lives on the player's own row,
-- so deleting the account deletes it too.
alter table players add column if not exists grove_removed_from text;
alter table players add column if not exists grove_removed_until bigint not null default 0;
