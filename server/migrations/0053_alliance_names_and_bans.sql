-- Exploit audit 2026-12-20, social lane (EXP-05, EXP-20). Additive.
--
-- EXP-20: an Alliance's name key (server/core/groves.ts: the name skeleton of src/backend/net/names.ts), so a new
-- Alliance cannot copy the name of one that has members. Not unique: Alliances named before this have no key and may
-- share a name; the server checks a new name under a lock (key match, or a case-insensitive match with a keyless row).
alter table groves add column if not exists name_key text;
create index if not exists groves_name_key_idx on groves (name_key);
create index if not exists groves_legacy_name_idx on groves (lower(name)) where name_key is null;

-- EXP-05: a member the Alliance's leader removed may not join that Alliance again until `until` (ms). One row per
-- Alliance and player; account deletion removes the player's rows (players.ts deletePlayer).
create table if not exists grove_bans (
  grove_id text not null,
  player_id text not null,
  until bigint not null,
  primary key (grove_id, player_id)
);
create index if not exists grove_bans_player_idx on grove_bans (player_id);
