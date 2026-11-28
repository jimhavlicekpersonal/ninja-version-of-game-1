-- migrate: no-transaction
-- Migration 0050 (blueprint 2026-11-27, DB-1, DB-9, DB-10). Additive: indexes only, built concurrently (no write
-- lock during a release), so this file runs outside a transaction (server/migrate.ts).
--
-- DB-1: account deletion (server/stores/pg/players.ts deletePlayer) finds the player's rows by key instead of
-- scanning all-time history. The ticket indexes before this were partial ("where not used"), so the deletion and the
-- two foreign-key checks onto players scanned every ticket. tests/backend/server/deletion-indexes.test.ts EXPLAINs
-- every deletion statement and checks that each foreign key onto players has an index leading with its column.
create index concurrently if not exists tickets_attacker_idx on tickets (attacker_id);
create index concurrently if not exists tickets_defender_idx on tickets (defender_id);
create index concurrently if not exists donations_from_idx on donations (from_id);
create index concurrently if not exists donations_to_idx on donations (to_id);
create index concurrently if not exists raid_attacks_attacker_idx on raid_attacks (attacker_id);
create index concurrently if not exists raid_claims_player_idx on raid_claims (player_id);
create index concurrently if not exists squad_war_attacks_attacker_idx on squad_war_attacks (attacker_id);
create index concurrently if not exists squad_war_relays_last_by_idx on squad_war_relays (last_by);
create index concurrently if not exists squad_war_relays_holder_idx on squad_war_relays (holder);
create index concurrently if not exists squad_war_claims_player_idx on squad_war_claims (player_id);
create index concurrently if not exists name_holds_player_idx on name_holds (player_id);
create index concurrently if not exists squad_invites_from_idx on squad_invites (from_id);
create index concurrently if not exists reports_reporter_idx on reports (reporter_id);
-- War rosters are found by the player ids they hold (a small array per row), not by the whole roster with its bases.
create index concurrently if not exists raid_pairings_roster_ids_idx on raid_pairings using gin (jsonb_path_query_array(roster, '$[*].playerId'));
create index concurrently if not exists squad_wars_a_roster_ids_idx on squad_wars using gin (jsonb_path_query_array(record, '$.a.roster[*].playerId'));
create index concurrently if not exists squad_wars_b_roster_ids_idx on squad_wars using gin (jsonb_path_query_array(record, '$.b.roster[*].playerId'));
-- Chat lines naming the player: system notices by their text (exact or "<name> founded " prefix), gift lines by their
-- ending (" to <name>."), read reversed so the ending is a prefix.
create index concurrently if not exists grove_chat_system_text_idx on grove_chat (text text_pattern_ops) where kind = 'system' and player_id is null;
create index concurrently if not exists grove_chat_donation_tail_idx on grove_chat (reverse(text) text_pattern_ops) where kind = 'donation';
-- DB-9 and DB-10: retention of finished wars and expired name holds, and the Gang War reminder pass, by time.
create index concurrently if not exists squad_wars_ends_idx on squad_wars (ends_at);
create index concurrently if not exists name_holds_until_idx on name_holds (until);
