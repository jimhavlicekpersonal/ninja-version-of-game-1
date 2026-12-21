# Kagemura multiplayer protocol (version 11)

> Current numbers (protocol, battle rules, save format) are in `docs/STATUS.md`, generated from the code. Sections below are the history of each version, newest first.

> Internal names (`grove`, `acorns`, `toadstool-kingdoms` in `/v1/hello`) are stable IDs from the original project and are kept on purpose. Player-facing names are in `docs/rebuild/ID_MAP.md`.

**Version 11 (balance audit 2026-11-08, `docs/audit/BALANCE_AUDIT_2026-11-08.md`; all additions, servers still accept 10, and 7 except `GET /v1/match`):**
- **Tempering (feature `tempering`, battle rules 6):** a base's buildings may carry `temper` (`{ reach?, blast?, watch? }`, whole points, at most `battle.temper.steps` in total, only the axes `battle.temper.types` lists for the type). An uploaded base is refused with `400` for a temper its type cannot take, for two buildings of one type with different tempers (the game tempers by type), or for any temper below `temper.unlockKeep`; zero axes are dropped when stored. Rules 6 plays an untempered base exactly as rules 5, so servers listed `supportedRules: [6, 5, 4]` (battle rules 7, 2026-11-11, changed what a Watch base does with no protocol change: servers list `[7, 6, 5, 4]` with rules 6 from the archived engine in `server/rules/v6`); an older game is matched only with bases legal under its own rules, so it never meets a tempered base. Generated outposts (a fallback when nobody fits) carry their rival clan's temper, or with `offers.counterShare` one against the family of the attacker's recent raids (known for a village the server keeps).
- **Declared stakes (feature `stakes`):** `POST /v1/attacks/start` `{ ticket, stake? }`: `stake` is a star count from `raids.stakes.byStars` (2 or 3), kept with the ticket's first start only (anything else is ignored), and echoed as `AttackStartResponse.stake`. It is fixed before the battle seed is sent. The raid is settled with it: reaching it carries the loot × `byStars[stake]`; missing it carries nothing, and a real defender loses nothing (its `DefenseView.result.loot` is empty). `AttackResponse.stake` says what the raid was settled with; the game passes it to `settleOnlineAttack`.
- **What a raid carries** (no protocol change; `src/gameplay/sim/carry.ts`): the attacker banks `result.loot` × `diversityShare` (Gini-Simpson diversity of the warriors that fought, by role) × the stake's multiplier. The defender loses `result.loot` (the battle's own loot) as before.
- **Staked honor:** a lost defence costs the defender `defenseHonorLossShare` (0) of the attacker's gain, still capped by `defenderDailyHonorLossCap`; a held raid pays the defender as before. `winTrophies` falls by `attackWin.perTrophyBelow` (0.25) a point against a base with less honor, down to 0.
- **Exposure targeting and exhausted stores:** among the candidates of a trophy range, villages raided within `matchmaking.exposureHours` (12) come after every one that was not (longest ago first). A real defender's loot on the ticket is × `raids.exhaustion.factor` (0.5) for each raid it lost (1+ star) in the last `windowHours` (24). Raiding a higher Keep applies `lootPenaltyUpByHallDiff` (0.9 one Keep up).

**Version 10 (ledger audit, docs/audit/STATE_OF_THE_GAME.md section 5 step 1; servers accept 7, except `GET /v1/match`, which needs 10):**
- **The battle seed comes when the raid starts:** `GET /v1/match` no longer sends `seed`. `POST /v1/attacks/start` `{ ticket }` → `{ started: true, seed }` (feature `seed-at-start`; the same seed on a retry; `409` for a used ticket, `410` for an unstarted one past its hour). The game asks on Attack and does not begin the battle without the answer. `GET /v1/match` from a game older than 10 gets `426 version_mismatch`.
- **Unreported raids count sooner:** a started raid with no report `REPORT_GRACE_MS` (8 minutes) after Attack is settled as a 0-star loss (honor and Attack Rating) when its attacker next asks for a match; its late report then gets `410`. The game sends its waiting reports before it asks (`Connection.sendReportsBeforeMatch`). The hourly sweep still settles the rest 72 hours after the ticket's hour.
- **Rerolls cost Next for server-held villages:** a new opponent needs a new scout in the village (the free first look after a raid, or a paid Next, both replayed from the game's `scout` command). Asking again with the same scout gets the same open ticket back; with no scout at all, `409`.
- **Under-18 cap at redeem:** a receipt with no open intent of this player (none, an already used one, a pruned one) is credited only if the month leaves room under the cap; otherwise `403 purchase_refused`, nothing credited, and the store transaction stays unfinished.
- **Village import by account age:** above Keep 5, `POST /v1/village/import` needs an account at least half as old as the days the regular model player took to reach that Keep (Keep 6: 5.2 days … Keep 15: 60.6), else `403 cooldown` with the wait in the message (the game tries again a day later). Imports also have a per-IP limit (`villageImport`, 60 an hour).
- **Gang War chests:** `POST /v1/squad/war/claim` answers `generated: true` for a war against a generated Gang; its chest pays no Jade, and the game applies `claimGangChest` with `generated`.

**Version 9 (roadmap steps 57 and 62-70; servers still accept 7):**
- **Battle rules 3:** `BattleSetup.startDamage` (relay strikes). Rules 3 plays every rules 2 battle exactly, so servers list `supportedRules: [3, 2]` and keep serving rules 2 games; only relay strikes need 3 (`426` otherwise).
- **`503 busy`:** the server's battle-checking queue is full or a worker failed (step 57). The game retries it like any server error; queued reports stay in the outbox.
- **Friendly Duels** (feature `duels`): `POST /v1/duels/ticket` `{ friendId, layout?: live | duel, challengeId? }` → `{ ticket, seed, base (no loot), opponent, layout, expiresAt }` (friends only); `POST /v1/duels` (a `BattleSubmission`) → `{ duelId, result, rivalry, challenge? }`; `GET /v1/duels?since=` → `{ duels (both ways, with replays), rivalries }`; `PUT /v1/duels/layout` `{ base | null }`; `POST /v1/duels/challenges` `{ friendId }` and `GET /v1/duels/challenges` (each side attacks once within 24 h; more stars, then destruction, wins). Duels never change honor, loot, ratings, shields or the army.
- **Gangs** (feature `gangs`): `GET /v1/squad` → `{ squad, invites, canJoinAt }`; `POST /v1/squad` `{ name }`; `POST /v1/squad/invites` `{ friendId }` (leader; friends of the leader only); `POST /v1/squad/invites/:id` `{ accept }`; `POST /v1/squad/leave`; `POST /v1/squad/leader` `{ playerId }`; chat `GET|POST /v1/squad/chat` and troop requests `GET|POST /v1/squad/requests`, `POST /v1/squad/requests/:id/donate` (the same rules as the Alliance's; gifts arrive in `/v1/grove/inbox`; report Gang chat with `kind: 'chat'`). 2-4 members; 24 h before joining another Gang after leaving; rosters locked during a war.
- **Gang Wars** (feature `gang-wars`): `GET /v1/squad/war` → `{ war, queued, recent }`; `POST|DELETE /v1/squad/war/queue` (leader); `POST /v1/squad/war/base` (prep: copy my village in again); `POST /v1/squad/war/ticket` `{ target, relay? }` → `{ ticket, seed, base, startDamage?, expiresAt }` (`409 conflict` while a Gang mate holds that relay); `POST /v1/squad/war/attacks` (a `BattleSubmission`, re-simulated with `startDamage` for a relay); `POST /v1/squad/war/claim` `{ warId }` → `{ warId, outcome, alreadyClaimed }`. The game banks the chest with `claimGangChest` once per war.
- **Pushes** add the types `friends`, `gang` and `gangWar` (players switch each on or off).

**Version 8 (roadmap Phase 1.5 and steps 59-61; servers still accept 7):**
- **Game versions:** every request also carries `X-Data-Version` (`dataVersionOf` the balance data, `src/backend/net/dataVersion.ts`); battle reports carry `rules` and `dataVersion`. Each ticket records the rules and data version it was issued under, and the report is re-simulated with that engine (`server/rules/registry.ts`). A report with other rules than its ticket is refused (`bad_request`). `/v1/hello` adds `supportedRules` (newest first), `dataVersion` and, when set, `minClientBuild`; a game whose `SIM_RULES` is not listed, or whose build is older, must update (requests get `426 version_mismatch`; the game shows "Update Kagemura"). Feature `rules-versions`.
- **Balance bundles** (feature `balance-bundles`): `GET /v1/balance` (no token) → `{ bundle, cohorts? }`, a signed list of changes to existing non-combat numbers (`src/backend/net/balanceBundle.ts`). The game checks the signature against its built-in key and every rule, keeps it, and uses it from its next start. `cohorts` (report section 5 step 5) are experiment arms: bundles with `cohort: { experiment, arm, from, to }` that repeat `bundle`'s changes and may add only offer-timing changes (`checkCohort`); a game that shares play statistics takes the first arm whose buckets hold `cohortBucket(experiment, statistics id)`, every other game takes `bundle`. The server plays `bundle`'s numbers for everyone.
- **Play statistics** (feature `stats`, report section 5 step 5): `POST /v1/stats` with **no token** `StatsBatch` `{ install, build, arm?, events: [{ name, at, props }] }` (≤ 200 events) → `{ accepted }`; `DELETE /v1/stats?install=` → `{ deleted }`. `install` is a random UUID made for statistics, never the player id. The server keeps only the events and fields of `STATS_EVENTS` (`src/backend/net/stats.ts`; anything else is dropped), puts an event more than 30 days old or an hour ahead at its arrival time, stores no IP address and writes no request log line for these routes; per-IP rate rule `stats`. Games send only after an adult player said yes (`src/backend/analytics/share.ts`).
- **Unique names** (feature `unique-names`): 3-18 characters, letters, digits, single spaces, `_`, `-`, starting with a letter; case and space/`_`/`-` don't make a new name (`src/backend/net/names.ts`). `POST /v1/players` gives the closest free name if the asked one is taken or not allowed. `PUT /v1/me` is strict: `400 bad_request` (not allowed) or `409 name_taken`, both with `suggestions`; `429 name_cooldown` within 28 days of the last change (capitals are free). `PlayerView` adds `nameChangeAt` and `staff`.
- **Friends** (feature `friends`): `GET /v1/friends` (my code, friends, incoming and outgoing requests, privacy), `GET /v1/players/lookup?name=` (exact name; 404 "No player with that name" also when they hide), `GET /v1/players/code/:code`, `POST /v1/friends/requests` `{ name | code | playerId }` → `{ status: 'sent' | 'friends' }` (asking someone who asked you makes you friends), `POST /v1/friends/requests/:id` `{ accept }`, `DELETE /v1/friends/requests/:id` (take back), `DELETE /v1/friends/:id`, `PUT /v1/me/privacy` `{ findable: everyone | friends_of_friends | nobody, showOnline }`. Lookups and requests are rate limited per minute and per day. Requests lapse after 14 days; at most 100 friends. A block ends the friendship and hides both players from each other.
- **Platform friends** (feature `platform-friends`): `POST /v1/friends/platform` `{ provider: gamecenter | playgames, ids }` → `{ players }`, only for a player who linked that platform; at most 300 ids.

**Version 7 (roadmap step 26, the server owns the economy):** servers say `minProtocol: 7`; a game older than that is told to update.
- **Every request** carries `X-Protocol` (7), `X-Sim-Rules` (`SIM_RULES`), `X-Client-Build` (`<version>+<platform>`), and every write an `Idempotency-Key`: a fresh id per request, except that the game sends the same key again when it repeats the very same write (method, path and body) after a network error whose outcome it could not know (Beast Mode SAV-10, kept up to 12 hours), so the server answers it once. A request whose `X-Protocol` is below `minProtocol` gets `426 version_mismatch` (except `/v1/hello`, so the game can learn why). Requests without the header (tools, webhooks, the deletion page) are served as before.
- **Idempotency:** a write repeated with the same key by the same player gets the first answer back (`Idempotent-Replay: true`), for a day. Refusals are not remembered, so a corrected request can reuse its key. The stored answer is looked up only after the rate limits and the token check (re-audit), so an unknown, suspended or deleted token gets its own `401`/`403`, never a replay.
- **The game keeps its village on the server:** when it connects to a server with `village-import`, it moves its village there (`POST /v1/village/import`). A village the server refuses stays on the device and Settings shows why. Everything below marked as a `/v1/hello` feature (steps 10–25) is part of protocol 7.

**Version 6, server hardening (2026-11, roadmap Phase 1):** additions that keep protocol 6 for clients that use them.
- **Server-owned village (beta, feature `server-economy`, roadmap Phase 2).** `POST /v1/village` starts keeping the player's village on the server (a new one; an existing village moves with `POST /v1/village/import`, roadmap step 25, "Moving a village" below), `GET /v1/village` returns it (`404 no_village` while it lives on the device). The game then sends what the player does as numbered commands (`POST /v1/village/commands`); the server replays them with the shared simulation and answers with its economy hash, plus `corrections` (the server's economy) when the game's differs. See "Server-owned village" below.
- **Ratings (roadmap Phase 3).** Hidden Attack and Base Ratings (`src/gameplay/sim/rating.ts`) steer matchmaking: after the Keep window and power floor, the base whose expected score is nearest 55% is offered. Battles against generated bases never move a rating. A defender loses at most `defenderDailyHonorLossCap` honor a UTC day (`DefenseView.trophies` is what was really lost). `GET /v1/leaderboard/power?limit=` → `{ players: [{ rank, name, power, hallLevel, grove }], me: { rank, power, battles } | null }` (feature `power-ranking`).
- **Linked sign-ins (cloud save).** `GET /v1/links` (providers this server checks, and the player's links), `POST /v1/links { provider, credential }`, `DELETE /v1/links/:provider`, and `POST /v1/sessions { provider, credential, device? }` (no token) → `{ playerId, token }` for the linked player: a new token for this device, the others keep theirs. Credentials: apple/google `{ idToken }`, gamecenter `{ teamPlayerId, bundleId, timestamp, salt, signature, publicKeyUrl }`, playgames `{ serverAuthCode }`. Only the provider's stable id is stored. A sign-in linked to another player is `409 conflict`; an unlinked one at `/v1/sessions` is `404 not_found`.
- **Purchases (roadmap Phase 4; features `purchases-apple`, `purchases-google`).** Before paying, `POST /v1/purchases/intent { store, productId, under18 }` → `{ accountToken, storeProductId }`: the server refuses with `403 purchase_refused` (nothing charged) when the store is not set up there, the age group is unknown, or a player under 18 would pass `minorMonthlyCapUsd` this UTC month (counting purchases on every device and intents still holding: 30 minutes from the ask, ended by a cancel, 7 days while pending). The game pays with `storeProductId` and passes `accountToken` to the store (Apple `appAccountToken`, Google `obfuscatedAccountId`). The check and the reservation happen in one locked step per player (Postgres advisory lock, worldwide audit GLOBAL-004), so simultaneous intents cannot both pass the cap. The server keeps the age group a player stated (`player_age`, migration 0018): once under 18 it stays under 18 whatever a device sends (GLOBAL-006; staff can clear it with `POST /admin/v1/players/:id/reset-age` after a support check). `POST /v1/purchases/intent/release { accountToken, outcome }` (GLOBAL-005): `cancelled` (the store said the player cancelled; nothing was charged) ends the intent's hold at once, `pending` (Ask to Buy, a cash payment) holds it for 7 days so a late approval still counts; only the player's own unused intents change (`{ changed }`). Then `POST /v1/purchases { store, storeProductId, receipt }` (Apple: the transaction's JWS; Google: the purchase token) → `{ transactionId, productId, usd, heldOnServer, already }`. Each store transaction is credited once; a retry answers `already: true`; someone else's receipt is `409 conflict`; a forged, refunded or unknown one is `400 bad_request`. A server-held village gets it at once (ledger `purchase:<store>`); otherwise the game delivers it under `transactionId`. Only then does the game finish the store transaction. `GET /v1/purchases` lists the player's purchases (`credited` or `refunded`). Refunds arrive at `POST /v1/webhooks/apple` (App Store Server Notifications v2, `{ signedPayload }`) and `POST /v1/webhooks/google` (Pub/Sub push with an OIDC token), plus Google's Voided Purchases API hourly; a server-held village gives back what is still there (`refund:<store>`). `grantPurchase` is no longer a player command.
- **Server push (feature `push`).** `PUT /v1/push/tokens { token, platform: 'ios'|'android', types, tzOffsetMinutes }` registers this device (types are `notifications.json` ids; the server pushes `raided`, `donations` and `groveRaid`); `DELETE /v1/push/tokens?token=` stops it. Never in the device's quiet hours, at most `maxPerDay` a local day.
- **Suspensions.** Staff can suspend an account (`403 banned`, with the reason and the end time in the message); a suspended player is not matched and not on the leaderboards. The game shows "Suspended" and tries again on its next start.
- **Operators' notice.** `/v1/hello` may carry `notice` (maintenance, an incident); the game shows it in Settings → Online play.
- **Test servers.** `/v1/hello` carries `environment: 'staging' | 'development'` on a server that is not production; the game says so in Settings.
- **Observability.** `BattleSubmission.clientHash` (optional) is the result hash the client's own simulation got; the server counts and logs a difference as a desync and never trusts it. Every answer carries `x-request-id` (a caller's own well-formed id is kept), so a player's report can be matched to the server log.
- **Reports and blocks** (Apple 1.2). `POST /v1/reports` reports an Alliance chat message (the server keeps its text as it was) or a player; `POST /v1/blocks`, `DELETE /v1/blocks/:id`, `GET /v1/blocks`. A message reported by 3 different players is hidden for everyone until staff decide; `ChatResponse.hidden` lists recently hidden ids so clients drop them. Blocked players' messages and troop requests are left out for the blocker. A muted player's chat gets `403 muted`. `/v1/hello` lists `reports` and `blocks`.
- **Account deletion.** `DELETE /v1/me` deletes the caller's online account (`204`); its token stops working. Players who can't open the game use the web page `GET /account/delete`, which sends `POST /v1/account/deletion-requests` for staff to verify. `/v1/hello` lists `account-deletion`.
- **Rate and size limits.** Too many requests get `429 rate_limited` with a `Retry-After` header (seconds); the game treats it as "try again later", never as a refusal, so a rate-limited battle report stays in the outbox. Request bodies are capped (16 KB, base uploads 128 KB, battle reports 256 KB; more is `413`), and chat messages at 200 characters.
- **Server-issued battle seeds.** `MatchResponse.seed` and `RaidTicketResponse.seed` carry the battle seed the server chose for the ticket. The client plays the battle with it and sends it back as `BattleSubmission.seed`; the server re-simulates with its own seed, and a report with any other seed is refused with `400 bad_request` (a player-facing "update the game" message), without using up the ticket. A client facing an older server that sends no seed picks its own. `/v1/hello` lists the `server-seed` feature.

**Version 6 (gameplay audit fixes):** clients and servers must upgrade together (`minProtocol: 6`), because the battle rules changed (`SIM_RULES` 2: counters are off while upgrading, wall-breakers target the wall in the way, the Siege Bombardier fires on defenses, healers break walls, rebalanced Throwers and kites).
- `BattleSubmission.reinforcements` lists donated troops in the army with the level each was donated at; they deploy first at that level. `DefenseView` carries `reinforcements` and `rules`.
- A used ticket stores its answer. Reporting the same battle again returns that same answer (no `409`), so a client that lost an answer can always recover it, and nothing is applied twice.
- The client banks an online attack's loot and honor only from the server's answer. A refused report (expired ticket, failed check) becomes a practice result on the client. A raid (`pvp` ticket) may be reported up to 72 hours after its ticket expired (`LATE_REPORT_MS`, worldwide audit R02), so a connection lost after the battle does not cost its loot; other tickets keep their deadline.
- Uploaded bases must be legal for their Keep, and armies must be trainable at the attacker's Keep (see PvP rules).
- Alliance Wars pair equal rosters, cap each side's attacks at roster × allowance, and break star ties by destruction.

**Version 5 (defensive counters, Infiltration Points):** the server re-simulates every attack with the five live counter buildings and with Infiltration Points on (`BattleSetup.infiltration: true`): warriors only enter inside the base's points, each hiding about a third of the army; off-point deployments are dropped, exactly as in the game. `DefenseView.infiltration` is `true` on attacks recorded under this rule, so replays use it. The server advertises `minProtocol: 5` and the `defense-counters` feature.

**Version 4 (playable roster):** all 50 warriors and Keep levels 1–15 are supported. The server advertises `minProtocol: 4` and the `warriors-50` feature. Deployments still use `{ tick, troop, x, y }`; new troop IDs are listed in `troops.json`. Summons, auras, poison, burning, resurrection, shields and defense control reconstruct from seed + deployments using the shared simulation. Summons never appear in submitted inventory. Army validation checks `unlockKeep`; research validation subtracts each troop's `levelCapOffset`. Clients and servers must upgrade together.

Version 3 introduced tactical ability deployments: `{ tick, troop: "smoke_bomb", x, y }` throws a Smoke Bomb. Charges are derived from the submitted army.

This is what the game expects from a multiplayer server. Our server in `server/` implements it. A future server can be anything, in any language or on any database, as long as it speaks this protocol and passes the contract tests.

- **Types:** `src/backend/net/protocol.ts` has every route, request and response. This page explains them.
- **Contract tests:** `tests/backend/contract/protocol.contract.test.ts` checks a running server through the game's own HTTP adapter:

  ```bash
  CONTRACT_URL=https://your-server.example.com npm run test:contract
  ```

  On Windows PowerShell, run `$env:CONTRACT_URL="https://your-server.example.com"; npm run test:contract`. The tests leave a few players and a Grove named "Contract …" behind, so use a staging server if you can.

## How the game is split into ports

```
 game (browser / iOS / Android)                     server
 ┌───────────────────────────────┐                 ┌────────────────────────────────────┐
 │ App, Grove screen, Settings   │                 │ server/app.ts      HTTP adapter    │
 │        │                      │   protocol v6   │ server/inProcess.ts  (tests)       │
 │ Connection (outbox, sync)     │ ──────────────▶ │        │                           │
 │ GroveSource (local | remote)  │  JSON over      │ server/core/   every rule, no HTTP │
 │        │                      │  HTTPS          │        │                           │
 │ ServerPort ── HttpServerAdapter                 │ Repo port: MemoryRepo | PgRepo     │
 └───────────────────────────────┘                 └────────────────────────────────────┘
```

- **`ServerPort`** (`src/backend/net/ports.ts`) is everything the game needs from a server. The game only talks to this interface.
  - `HttpServerAdapter` implements it over HTTPS.
  - `InProcessServerAdapter` implements it by calling our server core directly.
- **`Connection`** (`src/backend/net/connection.ts`) handles registration and status. It brings server results into the village as idempotent commands, and keeps battle reports in an outbox until the server accepts them.
- **`GroveSource`** (`src/backend/social/groveSource.ts`) gives the Grove screen one view model, whether the Grove is the offline bot Grove or a real Grove on a server.
- **Server core** (`server/core/`) holds every multiplayer rule. It needs two things from outside:
  - a `ServerContext`: clock, ids, token hashing, randomness;
  - a `Repo` storage port.

### Three ways to build a future server

1. **New database, same rules.** Keep `server/core` and `server/app.ts`, and write a new `Repo` adapter (for example DynamoDB, Firestore or SQLite). Add its factory to `tests/backend/server/pg.ts`, and `tests/backend/server/repo.test.ts` plus `tests/backend/server/core.test.ts` will check it.
2. **New hosting, same rules.** Keep `server/core` and write a new HTTP adapter for another framework or a serverless platform. It should be about as thin as `server/app.ts`. Then run the contract tests against it.
3. **From scratch.** Implement this document in any language, then run the contract tests against it. The one hard part is battles: the server must replay them exactly like the game (see below).

## Basics

- **Transport:** JSON over HTTPS. Native apps need HTTPS; iOS and Android block plain HTTP.
- **Auth:** `POST /v1/players` returns a `token`. Send it on every other call as `Authorization: Bearer <token>`. Store only a hash of it.
- **CORS:** allow `Authorization` and `Content-Type` headers, and the methods `GET, POST, PUT, DELETE, OPTIONS`; expose `Retry-After` and `X-Request-Id`. Allowed origins:
  - the web game (GitHub Pages);
  - `capacitor://localhost` (iOS app);
  - `https://localhost` (Android app);
  - or simply `*`, which is safe because no cookies are used.
- **Errors:** an HTTP status plus `{ "error": ErrorCode, "message": "…", "key"?: "…", "params"?: {…}, "more"?: [{ key, params? }] }` (`ErrorBody`). `message` is the English sentence, written for players; games before error codes show it (and match it against their text packs).
- **Message codes (2026-11-14, no protocol bump: additive, every field optional for the game):** a player-facing refusal also names its message: `key` is a stable code (`pvp.opponent_gone`, `gang.max_members`, …; the catalog is the `srv.<key>` entries of `locales/en/messages.json`, typed as `MessageCode` in `server/core/errors.ts`), `params` its parameters (numbers, player names, dates as `toUTCString()` text, English labels or nested server English the game translates itself), and `more` the sentences that follow in order (a reason, how to appeal). `message` is exactly those parts rendered in English and joined by spaces, so it never changes for older games. The game renders `srv.<key>` in the player's language; a code it does not know (a newer server) or a body without `key` (an older server, or Fastify's own refusal of malformed JSON, which has no code) falls back to `message`. A request whose fields have the wrong JSON type (each route's schema, `server/routes/`; 2026-11-14 code-debt batch) is `400 bad_request` with `key: "detail"` and the field in `params.detail` (e.g. `Request field body/week has the wrong type or is missing.`); types are not coerced (`"3"` is not a number), extra fields are ignored, and a route that reads an optional body still accepts none. The `error` codes below stay the machine-readable class a game acts on; `key` only says which sentence it is. Codes are never renamed or reused: a sentence whose meaning changes gets a new code. Staff-only answers (`/admin`, store webhooks) keep English and no `key`. Moderation notices carry the same as `NoticeView.parts` (migration 0037; older notices have none). Contract test: `tests/backend/contract/protocol.contract.test.ts` (identity); the catalog check is `tests/backend/server/error-codes.test.ts`.
  - US-dollar amounts (blueprint 2026-11-27 LOC-6): `purchase.minor_cap` and `purchase.over_cap_held` send `params.limit` as a number of US dollars (`100`, was the string `"100.00"`); the game formats it as US dollars for the player's language (`usdText`, kind `usd` in `locales/message-parameters.json`). `message` (English) is unchanged: `$100.00`. An older game shows the number after its own `$`.

  | code | status | meaning |
  |---|---|---|
  | `unauthorized` | 401 | missing or unknown token |
  | `bad_request` | 400 | malformed input, or something the rules forbid (impossible base, army too big, …) |
  | `not_found` | 404 | unknown ticket, Grove, request, enemy base, or a raid the player did not take part in |
  | `conflict` | 409 | a ticket that was already used |
  | `expired` | 410 | a ticket used too late |
  | `cooldown` | 429 | too many chat messages, or asking for troops again too soon |
  | `full` | 409 | the Grove is full, or the request has no room for those troops |
  | `not_in_grove` | 404 | a Grove call by a player who is not in one |
  | `already_in_grove` | 409 | creating or joining while already in a Grove |
  | `raid_not_live` | 409 | a Grove Raid ticket outside the raid |
  | `raid_not_ended` | 409 | claiming a chest before the raid ends |
  | `no_attacks_left` | 409 | both Grove Raid attacks used, or joined after the raid started |
  | `muted` | 403 | a moderator paused this player's chat (the message says for how long) |
  | `no_village` | 404 | the player's village lives on the device, not on the server (server-owned village routes) |
  | `purchase_refused` | 403 | a purchase is not allowed (under-18 monthly cap, age group unknown, or the store is not set up on this server); nothing was charged |
  | `banned` | 403 | staff suspended this account from online play; the message says why and until when |
  | `rate_limited` | 429 | too many requests; wait `Retry-After` seconds (the header is exposed to the web game through CORS) |
  | `idempotency_mismatch` | 422 | the `Idempotency-Key` was already used for another route or another body (backend batch 2026-11-13); never retried |

  - **Retries:** the client retries network errors, 5xx answers and `rate_limited` (on its next round, not at once). It never retries other 4xx answers.
- **Limits (our server; other servers may choose their own):**

  | what | limit |
  |---|---|
  | every request, per IPv4 address or IPv6 /64 | 3,000 a minute |
  | every request, per player (all of its device tokens together; a token that is not a player's counts by itself) | 240 a minute |
  | new players and sign-ins (`POST /v1/players`, `/v1/sessions`), per IPv4 address or IPv6 /64 | 300 an hour |
  | opponent searches and war tickets, per player | 30 a minute |
  | battle reports (re-simulated), per player | 20 a minute |
  | village command batches, per player | 30 a minute |
  | battle commands in village batches (`trialEnd`, `abandonBattle`), per player | 3 a batch, 6 a minute (`TOO_MANY_BATTLES`) |
  | purchases (intent, release, receipt, history), per player | 120 an hour |
  | reports, blocks, links, push tokens, Gangs, duel challenges, per player | 30 an hour |
  | sign-in nonces (`POST /v1/auth/nonce`), per IPv4 address or IPv6 /64 | 600 an hour |
  | complaints (`POST /v1/complaints`), per IPv4 address or IPv6 /64 | 20 an hour |
  | wrong staff tokens, per IPv4 address or IPv6 /64 | 10 a minute, then `429` |
  | request body | 16 KB; `PUT /v1/base` 128 KB; battle reports and command batches 256 KB (`413` above) |
  | one village command | 8 KB; battle commands 192 KB (`TOO_LARGE`) |
  | chat message | 200 characters (`400 bad_request` above) |

  The per-IP limits are deliberately loose: carrier-grade NAT puts thousands of phones behind one IPv4 address in much of the world, so the per-token limits do the real work. With Redis (`REDIS_URL`) every instance shares one budget; without it each instance counts its own (N instances allow up to N times as much). While Redis is down the limits fail open rather than refusing everyone. Behind a load balancer the server must see each player's own IP address (`TRUST_PROXY` as a hop count or the proxies' CIDRs, never `true`; `docs/SHIPPING.md`), or all players share one per-IP budget.
- **Several instances (backend A8):** limits counted on one instance (no Redis, or the fallback while Redis is down) are divided by `RATE_LIMIT_INSTANCES`, so N instances together allow about the shared limit.
- **Idempotency (backend A12, A13):** a stored answer is replayed only to the same method, route pattern and body (a fingerprint kept with it); the same key with anything else answers `422 idempotency_mismatch`. Answers that carry the whole village (`POST /v1/village`, `POST /v1/village/import`) are kept without the file, and a replay reads the village again (it may be newer). Signing a token out or rotating it forgets its answers. Answers that carry a bearer token (`POST /v1/players`, `POST /v1/sessions`, `POST /v1/sessions/rotate`, any answer with a top-level `token`) are never stored (2026-11-14), so a retry of those runs again.
- **Request ids (backend A33):** `X-Request-Id` on every answer is always the server's own; a caller's well-formed `X-Request-Id` comes back as `X-Client-Request-Id` (exposed through CORS) and is logged beside it.
- **Compression:** answers over 1 KB (JSON, text) are sent with `Content-Encoding: br` or `gzip` when the request's `Accept-Encoding` allows it (`Vary: Accept-Encoding`); a village file of ~290 KB becomes a few KB. Browsers, WebViews and Node's `fetch` decode it themselves; a port must send `Accept-Encoding` only for encodings it decodes. Request bodies are not compressed.
- **Versioning:** `GET /v1/hello` reports `protocol` and `minProtocol`. The game refuses a server whose `minProtocol` is above the game's version, or whose `protocol` is below it. Bump `PROTOCOL_VERSION` in `protocol.ts` for any change that would break older clients.
- **Time:** all times are epoch milliseconds, taken from the server's clock.

## Battles must replay exactly

The client plays a battle locally and sends `{ ticket, seed, army, levels, reinforcements, deployments, endTick }`. The seed is the one the server issued with the ticket (`MatchResponse.seed`, `RaidTicketResponse.seed`), so a client cannot try seeds offline and report the luckiest. The server re-runs the battle from the ticket's base and its own seed with `runBattle` from `src/gameplay/sim/battle/battle.ts`, and the server's result is what counts. The client records the attack as pending and banks the loot and honor from the server's answer (`settleOnlineAttack`); a permanently refused report becomes a practice result with no loot or honor.

- The battle simulation is deterministic: fixed 10 ticks per second, a seeded random generator, and JavaScript number math (IEEE-754 doubles) done in a fixed order. A port must do the same operations in the same order.
- A server written in another language must either run this TypeScript code (for example a small Node sidecar) or port it exactly.
- The contract test compares the server's `result.hash` with the game's own replay.

Every battle report must also be checked:

- Own troops (army minus `reinforcements`) are trainable at the attacker's Keep (`troopEarliestKeep`: the troop's Keep gate and the Keep that allows its Dojo level) and fit full Army Camps at that Keep.
- Donated troops fit the largest Lodge at that Keep, and their levels are at most the highest research cap any donor could have.
- Troop levels are at most `troopLevelCap` for the attacker's hall.
- At most 2,000 deployments. A deployment whose `troop` is an ability id (battle.json `abilities`) is an ability use, limited by its charges. Ability uses never count as troops used.
- Each ticket is used once. A repeated report of a used ticket gets the stored answer back.
- `seed` must equal the ticket's seed; anything else is `bad_request` and leaves the ticket unused. (Tickets issued before server seeds have none and keep the client's seed.)

## Endpoints

### Identity

| | request | response |
|---|---|---|
| `GET /v1/hello` | | `HelloResponse` `{ name: "toadstool-kingdoms", protocol, minProtocol, serverTime, features[] }` |
| `POST /v1/players` | `{ name }` | `201 { playerId, token }` |
| `GET /v1/me` | | `PlayerView` `{ id, name, trophies, hallLevel, shieldUntil, groveId }` |
| `PUT /v1/me` | `{ name }` | `PlayerView` |
| `DELETE /v1/me` | | `204` (the online account is deleted; the token stops working) |
| `POST /v1/account/deletion-requests` | `{ playerId?, name?, code?, note? }` (no token; `contact` is ignored) | `202 { id, verified }` |
| `GET /account/delete` | | the web deletion page (HTML), for store listings |
| `POST /v1/me/deletion-code` | | `{ code: "XXXXX-XXXXX", expiresAt }` (feature `deletion-codes`; one at a time, 30 days, only its hash is kept) |
| `PUT /v1/me/rules` | `{ version }` | `{ version }`: the community rules version this account accepted (feature `rules-acceptance`, report section 5 step 7). Chat, creating an Alliance or Gang and renaming answer `403 rules_required` until it is the current `COMMUNITY_RULES_VERSION`. |
| `PUT /v1/me/age` | `{ band: 'under13' \| '13to17' \| 'adult' \| null }` | `{ band }`: the strictest band the server keeps (feature `age-bands`) |
| `GET /v1/notices` · `POST /v1/notices/read` | · `{ ids }` | `{ notices: [{ id, at, kind, text, read, parts? }] }` · `204` (feature `notices`; `parts`: the notice as message codes, see Errors) |
| `POST /v1/sessions/revoke-others` | | `{ revoked }`: every other device token of this account is signed out (feature `sessions`) |
| `POST /v1/webhooks/apple-signin` | `{ payload: JWT }` (Apple, no token) | `{ ok: true }`; `consent-revoked` unlinks Apple; `account-delete` (backend A29) unlinks Apple, signs out its devices, sends a notice and queues a verified deletion request for staff (deleted after review, not at once) |
| `POST /v1/auth/nonce` | (no token) | `AuthNonceResponse` `{ nonce, expiresAt }` (feature `signin-nonce`, backend A15): usable once, 10 minutes |
| `DELETE /v1/sessions/current` | | `204`: this device's token stops working (feature `session-control`, A16); `409 conflict` when no other working token (another device's, or the first token if not signed out) and no linked sign-in would remain (2026-11-14: any token, not only the first) |
| `POST /v1/sessions/rotate` | | `RegisterResponse` `{ playerId, token }`: a new token for this device (feature `session-control`). 2026-11-14: the old token keeps working until the first request with the new one (within 10 minutes), which swaps them and forgets the old token's idempotent answers; a rotation never confirmed lapses and the old token stays. A game should use the new token at once (servers before 2026-11-14 swapped immediately). Never stored as an idempotent answer: a retry gets another token |
| `POST /v1/complaints` | `ComplaintRequest` `{ subject, reason, contact?, playerId? }` (no token) | `201 { id }` (feature `complaints`; EU DSA art. 16, UK OSA). `GET /complaints` is the HTML form. |

- New players start with `ranks.startingTrophies` and a shield of `raids.newPlayerShieldHours`.
- Names are trimmed, filtered for bad words, and 2–24 characters long. Anything else becomes "Ruler".
- **Deleting an account** (`DELETE /v1/me`, Apple 5.1.1(v)) leaves the player's Alliance (leadership passes on; the notice does not name them) and deletes the player, their shared base, tickets they hold, raids on them, their chat lines, troop requests and gifts to them, war claims and Alliance notices naming them. What other players keep stays without the name: replays of raids they made (attacker "Deleted player"), troops they gave, war rosters and war attacks (a war's score must not change). Copies of their base inside other players' recent tickets go with the 30-day retention. The game also turns its pending online attacks into practice results and switches online play off on that device, so it does not quietly register a new player.
- **Deletion requests from the web** (`POST /v1/account/deletion-requests`, 5 an hour per IP address) need a `playerId` (or a `name`) and, to be carried out, the one-time `code` from Settings (`POST /v1/me/deletion-code`): Player IDs are visible to other players, so an ID alone proves nothing. A request with a valid code answers `verified: true` and uses the code up; anything else answers `verified: false`, whether or not the player exists. Staff carry out only verified requests (an unverified one needs `override` with a note saying how ownership was checked); the admin API is our server's, not part of this protocol.
- **Report section 5 step 8 (battle rules 5):** `BattleSubmission.hero` `{ id, level }` names the clan hero the attacker brought (the Shadow Captain from Keep 7, level = Keep − 6); the server accepts the hero its record of the attacker's Keep allows, with one Keep of slack, and refuses anything else (`400 bad hero`). Attack records and `DefenseView.hero` keep it for replays. Rules-4 games (no hero) are served by the archived rules 4. A generated base carries `base.rival` (a computer rival clan's id) and is still `opponent.kind: 'bot'`.
- **Report section 5 step 7:** names (players, Alliances, Gangs) are refused when they carry a link, an address, a number to call or a messaging-app handle, also written around the filter ("d1sc0rd"); chat replaces them. A friend request by `playerId` follows the search rules (findability, under 13, suspended, blocks) unless the two are tied (the other asked first, same Alliance or Gang). Deleting an account drops its stored idempotent answers at once and keeps its name taken for 35 days. An App Store `RESCIND_CONSENT` notification suspends online play for the account it can be traced to.
- **Age bands** (re-audit): the game sends the band from its age screen or the store's age signal before it registers or goes online. The server keeps the strictest one it heard (an `adult` after a minor band is ignored; staff can reset it). `under13`: chat accepts only the `PRESET_CHAT` phrases, and the `PRESET_CHAT_RETIRED` ones older games still offer ("troops" became "warriors" in the remnant audit, 2026-11-06) (`403 age_restricted` otherwise), no renames (`403 age_restricted`), never found by name or in platform-friend lists, `findable` stays `nobody`. `13to17`, the first time it is stated: `findable` `friends_of_friends` (if it was `everyone`) and `showOnline` off; later choices are kept.
- **Notices** (EU DSA art. 16(5)/17): when staff act on a report, each reporter gets the outcome and the affected player gets the decision, the reason and how to appeal (`SUPPORT_CONTACT`); suspensions add one too. A muted chat send (`403 muted`) says the reason and until when.
- **Sign-in nonces (backend A15):** a game that supports them asks `POST /v1/auth/nonce`, hands the nonce to the provider (Sign in with Apple native: its SHA-256 hex; Apple on the web and Google: as it is) and sends `credential.nonce` (the raw value) with `POST /v1/links` / `POST /v1/sessions`. The server checks the ID token carries it and uses it up; an ID token issued in the future (`iat`) is refused. Without `credential.nonce` older games still sign in, unless the server sets `SIGNIN_NONCE_REQUIRED=1`. Game Center key certificates must be in date and issued to Apple (and signed by `GAMECENTER_CA_PEM` when set); the signed timestamp may be at most 10 minutes off.
- **The game's side of A15/A16 (2026-11-14):** the game fetches a nonce for every Apple/Google sign-in from a server listing `signin-nonce` (prefetched when Settings → Account opens) and sends it as `credential.nonce`; once every supported build does, the owner can set `SIGNIN_NONCE_REQUIRED=1`. On a server listing `session-control` it rotates its token every 30 days: it keeps the new token aside, uses it at once (`GET /v1/me`) and adopts it only after that answered; if that answer was lost it keeps the old token and switches to the new one on the next `401`. Settings → Account → "Sign out this device" calls `DELETE /v1/sessions/current` after a confirm step; a `409` changes nothing and is explained, otherwise online play switches off on that device.
- **Sessions**: each device token remembers the sign-in that made it; unlinking that provider signs those devices out (not the one asking). Extra device tokens unused for 400 days are deleted by retention; the first device's token is the account itself and stays.

- **Contacts in names and chat (backend batch 2026-11-13, C25 / UK OSA):** on top of the shared filter the server checks a folded copy (full-width and look-alike letters, invisible characters, spelled `dot`/`at`, short links, more apps, phone numbers in words): such a name is `400 bad_request`; such a chat message is stored and shown as `[message removed: links and contact details are not allowed]`.

### PvP

| | request | response |
|---|---|---|
| `PUT /v1/base` | `{ base: BaseLayout }` | `204` |
| `GET /v1/match` | | `MatchResponse` `{ ticket, seed, base, opponent: { name, trophies, hallLevel, kind }, expiresAt }` |
| `POST /v1/attacks/start` | `{ ticket, stake? }` | `{ started, seed, stake? }` |
| `POST /v1/attacks` | `BattleSubmission` | `AttackResponse` `{ attackId, result, trophies, playerTrophies, stake? }` |
| `GET /v1/defenses?since=` | | `{ defenses: DefenseView[] }` (raids on this player after `since`, oldest first, at most 20; kept for 30 days) |
| `GET /v1/leaderboard?limit=` | | `{ players: [{ rank, name, trophies, hallLevel, grove }], me }` |

Rules: these come from the matchmaking design in `src/gameplay/sim/matchmaking.ts` and the balance data in `src/gameplay/data/`.

- **Base upload:**
  - Refuse impossible bases: unknown buildings, bad levels, buildings off the map or overlapping, duplicate ids, anything other than exactly one Clan Keep, bad loot values, more buildings of a type or higher levels than the Keep allows (`hall.json` limits), and any field outside the allowed shape (a `power`/`wallPower` multiplier or a label is never accepted from a player).
  - Drop loot from buildings that cannot hold it (only a collector holds what it produces; only a storage or the Keep holds what it stores; Jade is never loot).
  - Then cap the loot:
    - each collector at `ratePerHour × collectorHoursCap × raidableUncollectedFraction`;
    - storages together at `storageLootCapByHall[hall]` per resource, scaled down proportionally.
  - The base's hall level is its Elder Toadstool's level.
- **Matching:**
  - Pick real players whose hall is within `hallsBelow`/`hallsAbove` of the attacker's, who have a base, and who are not shielded.
  - Skip the attacker, players they attacked in the last hour, their Grove mates, and anyone with an open ticket from the last 5 minutes (someone is already attacking them).
  - Search the trophy range `matchTrophyRange` first, then ±200, ±400, then any trophies. Within a range, players not raided in the last `exposureHours` come first (protocol 11).
  - When nobody fits, generate a base with `opponentForRank(seed, trophies, hall, floor)` and return it with `kind: "bot"`. The floor is the attacker's assumed earned strength (half-way through their Keep, minus `powerSlackAt(keep)`: `powerSlackByKeep`, else `powerSlack`), the same rule the game uses offline with the player's real research. Never answer "nobody": the game should always have something to attack.
- **The ticket:**
  - Holds a copy of the base with `lootPenaltyByHallDiff` (or `lootPenaltyUpByHallDiff` for a higher Keep) and the defender's exhausted stores already applied. The client must not apply them again.
  - Holds the battle seed (a random 32-bit integer the server chose), returned as `seed`.
  - Lasts 1 hour (`expiresAt`). <!-- tickets: see pvp section -->
- **Attack results:**
  - Trophies use `winTrophies`/`lossTrophies` from `src/gameplay/sim/ranks.ts`, based on both players' trophies. The defender loses `defenseHonorLoss` of the attacker's gain (`defenseHonorLossShare`, 0 since protocol 11), at most `defenderDailyHonorLossCap` (150) honor a UTC day across all their defenses (`DefenseView.trophies` is what was really lost); a lost attack moves the defender up by the attacker's loss.
  - Attacking ends the attacker's own shield.
  - A real defender gets the shield from `shieldTiers` for the destruction reached, plus a defense record that includes the replay. Bot opponents get neither.
- **Retention:** defense records (with their replays) and tickets are kept for 30 days; an unused ticket goes a day after it expires <!-- tickets: see pvp section -->. A report for a ticket that is gone gets `404 not_found`. Our server stores each distinct base once (`base_versions`, by content hash) and tickets and records refer to it, so keeping 30 days of replays costs a few KB per battle instead of a full base copy each.

### Groves

| | request | response |
|---|---|---|
| `GET /v1/groves?q=` | | `{ groves: GroveSummary[] }` (Groves with free places, closest average trophies first) |
| `POST /v1/groves` | `{ name }` | `201 GroveView` (the founder is Leader) |
| `POST /v1/groves/:id/join` | `{}` | `GroveView` |
| `GET /v1/grove` | | `{ grove: GroveView \| null }` |
| `POST /v1/grove/leave` | `{}` | `204` (a leaving Leader hands over to an Elder, else to the longest-serving member) |
| `POST /v1/grove/members/:id/remove` | `{}` | `GroveView` (the Leader removes a member; hello feature `alliance-remove`; exploit audit 2026-12-20, social lane) |
| `GET /v1/grove/chat?after=` | | `{ messages: ChatView[], cursor }` (pass `cursor` back as `after`) |
| `POST /v1/grove/chat` | `{ text }` | `201 ChatView` |
| `GET /v1/grove/requests` | | `{ requests: RequestView[], nextRequestAt }` |
| `POST /v1/grove/requests` | `{ capacity }` | `201 RequestView` |
| `POST /v1/grove/requests/:id/donate` | `{ troop, count, level }` | `{ request, xp }` |
| `GET /v1/grove/inbox` | | `{ donations: DonationView[] }` (troops sent to this player, not yet acknowledged) |
| `POST /v1/grove/inbox/ack` | `{ ids }` | `204` |
| `POST /v1/reports` | `{ kind: 'chat' \| 'player', messageId?, playerId?, reason, note?, block? }` | `201 { id, alreadyReported, blocked }` |
| `GET /v1/blocks` | | `{ blocked: [{ id, name, at }] }` |
| `POST /v1/blocks` | `{ playerId }` | `204` |
| `DELETE /v1/blocks/:id` | | `204` |

Rules:

- One Grove per player, with at most `social.membersMax` members.
- Chat is always filtered with `filterText`, also for adults. A player may post at most `social.chatPerMinute` messages per minute.
- **Reports** (`reason`: `harassment`, `hate`, `sexual`, `spam`, `cheating`, `name`, `other`): a chat report must name a message in the caller's own Alliance chat, written by another player; the server stores the text as it was. One open report per reporter and message (or player): a repeat answers `alreadyReported: true` and files nothing. `block: true` also blocks the player. Once 3 different players report one message, it is hidden from everyone (and listed in `ChatResponse.hidden`) until staff look at it. At most 30 reports and blocks an hour per player.
- **Blocks** hide the blocked player's chat messages and troop requests from the blocker (on every device), up to 500 blocks. Blocking does not stop matchmaking or wars.
- **Moderation queue** (our server's staff API, not part of this protocol; `docs/SHIPPING.md`): staff dismiss a report (an auto-hidden message comes back), remove the message, or mute the player's chat for some hours (`403 muted` on posting). A decision about a message settles every open report on it. Handled reports, with their evidence, are deleted after 90 days.
- **Troop requests:**
  - The size is the smaller of the requester's free Lodge space (`capacity`) and the largest Lodge their hall allows; for a village the server holds, also at most that Lodge's free room (exploit audit 2026-12-20).
  - A player may ask again after `requestCooldownMinutes`.
  - A request stays open for `requestLifetimeHours`, or until it is filled.
- **Donations:**
  - Players cannot fill their own request.
  - The troop level must be at most the donor's research cap.
  - A request is never overfilled, even when two players donate at once. Make the fill atomic.
  - The donor earns `housing × xpPerHousing` Grove XP. The troops go to the requester's inbox.
- **What the game does on its side:** it removes donated troops from the donor's army after the server accepts the donation. It adds received troops to the requester's Lodge exactly once per donation id, then acknowledges them. The village economy stays on the device, so the server cannot check the donor's army (see "Trust" below).

### Grove Raid

| | request | response |
|---|---|---|
| `GET /v1/grove/raid` | | `RaidView` |
| `POST /v1/grove/raid/ticket` | `{ target }` | `{ ticket, seed, base, expiresAt }` |
| `POST /v1/grove/raid/attacks` | `BattleSubmission` | `{ result, stars, ours, theirs }` |
| `POST /v1/grove/raid/claim` | `{ week }` | `{ week, outcome, ours, theirs, alreadyClaimed }` |

Rules: the same schedule and scoring as the offline Grove Raid in `src/gameplay/sim/social/groveRaid.ts`.

- **Schedule:**
  - Weekly, from `groveRaid.epoch`, lasting `durationHours`.
  - Weeks are numbered `floor((t − epoch) / 7 days)`.
- **Pairing:**
  - When a member first looks at a live raid, pair their Grove with the closest active, unpaired Grove (by average trophies; member counts within 5; active means seen in the last 3 days).
  - Both sides field the same number of bases: the smaller roster's size, taking each side's strongest members with a base (Keep, then honor). So both sides can win the same number of stars.
  - If no such Grove exists, pair it with a bot Grove from `enemyGrove(seed, week, averageHall)`, sized to match. Its attacks on us are deterministic and spread over the raid.
  - Each side's roster is a copy of the other side's member bases with no loot.
- **Attacks:**
  - `attacksPerMember` per member, and at most roster size × `attacksPerMember` for the whole side (equal for both sides).
  - Only members who joined before the raid started take part. `RaidView.eligible` is false for the others.
  - A repeated report of a used war ticket returns the same result with the current score.
- **Scoring:** each base counts its best stars (and, among equal stars, its best destruction). The side with more stars in total wins; between two real Alliances, equal stars are decided by total destruction.
- **Claims:**
  - Allowed after the raid ends, once per player per week. Repeating a claim is safe: it returns `alreadyClaimed: true` with the same outcome.
  - `RaidView.chests` lists this week's and last week's ended raids the player took part in, with whether each chest was claimed. The game claims every listed week it has not received yet.
  - The chest's contents are `groveRaidChest(outcome, hall)`, added by the game.

**Backend batch 2026-11-13 (no protocol bump; older games keep working):** `PurchaseIntentRequest.device` (optional, the command-queue device id) lets refunds and Sandbox credit count per device as well as per account (A5, A24); a receipt whose intent was released or lapsed is checked against the under-18 cap at redeem (GLOBAL-005); a store-reported local price counts in USD with `USD_RATES` (GLOBAL-007; `RedeemResponse.usd` shows it); App Store notifications are applied once per `notificationUUID` and in `signedDate` order (A29); an online Alliance War chest needs at least `chestMinAttacks` attacks by the member (E14: `409 conflict` otherwise, and `RaidView.chests` lists none). Battle commands in a village batch are replayed off the request thread before the row lock (A3), invisible on the wire except that a batch racing another device's may take a moment longer.

## Growth batch (2026-11-14, additive, no protocol bump)

Types in `src/backend/net/growth.ts` and `eventSchedule.ts` (re-exported from `protocol.ts`); server rules in `server/core/referrals.ts`, `sharedReplays.ts`, `statsLocal.ts`; routes registered from `server/routes/growth.ts`. Each part is announced in `/v1/hello` `features`; older games ignore all of it, older servers simply lack the features.

### Event schedule (`event-schedule`, retention audit G10)

- `HelloResponse.events?: EventSchedule` `{ format: 1, id, epoch, periodDays, entries: [{ id, startHour, durationHours }] }`: the operators' timing for the built-in limited-time events (`EVENT_SCHEDULE_FILE` on the server). Timing only: every entry names an `events.json` id (unknown or repeated ids refuse the whole schedule), `periodDays` 7-56, `durationHours` 1-168, each entry inside one period. Names, texts, effects and goals stay the built-in ones.
- The server plays the same schedule (its live data, re-simulation workers and economy carry it, so `dataVersion` changes with it). The game checks it with `checkEventSchedule`, applies it at once (`EventScheduleLoader.offer`), keeps it for offline starts (`tk.events.schedule`), and goes back to the built-in schedule when a server that lists `event-schedule` sends none. A refused schedule changes nothing. Change it only between events (a goal event's key is `<id>#<period>`). Since 2026-11-18 (P5-01) the built-in loop is 28 days with new goal ids (`bounty_hunt_28`, `warlord_bounty`, `gauntlet_1`..`4`; `bounty_hunt` and `raiders_moon_2` are gone, so a schedule naming them is refused and the built-in loop plays). The dated festivals (`events.dated`) are not part of a schedule: `applyEventSchedule` carries them and every other non-timing field through unchanged. `bountyEnd` takes any running goal event by its key (Bounty, festival or Gauntlet); the Gauntlet's base comes from the key and the Keep.

### Friend invites (`referrals`, G13)

| | request | response |
|---|---|---|
| `GET /v1/referrals` | | `ReferralView` |
| `POST /v1/referrals` | `{ code, device?, install? }` | `ReferralView` (`404` no such code, `400` own code, `403 age_restricted` `referral.adults_only` not an adult, `409` too late, already set, or not allowed) |
| `POST /v1/referrals/claim` | `{ install? }` (optional body) | `ReferralView` with `granted` (Jade paid now) |

- A new account (within `REFERRAL_WINDOW_DAYS` = 7 of its creation) may enter one inviter's friend code. Refused: an inviter account younger than a day or newer than the recruit, a block either way, and a device in common (`device` or the villages' `device_seqs`). One row per recruit (migration 0038 `referrals`), so one reward pair per recruit.
- A pair qualifies once the server holds the recruit's village at Keep `REFERRAL_KEEP` (3) or above, with no import still held back (`import_holds`) and no suspension. Each side then collects `REFERRAL_JADE` (20) free Jade once, into the village the server holds (ledger `referral:recruit` / `referral:inviter`; `needsServerVillage` until it has one). The inviter collects at most `REFERRAL_MONTHLY_CAP` (5) per UTC month; the rest waits for the next month. Fixed, never random, never sold. Counts only, never names.

- **Third verification fixes 2026-11-14 (additive):** adults only on both sides: a player whose band is not `adult` (under 18 or not stated) gets `ReferralView.adultsOnly: true`, `canEnterCode: false`, `claimable: 0`, and `POST /v1/referrals` answers `403 age_restricted` (`srv.referral.adults_only`, checked after the code lookup, so an unknown code is still `404`); a minor inviter's code is `409 referral.not_allowed`; a pair pays nothing while either side is not adult. `install` is the game's stable installation id (8-64 of `A-Za-z0-9_-`, `Connection.installId`); the server keeps the ids each account's game sent (`player_installs`, migration 0041) and refuses (at entry) or never qualifies (at claim) a pair that shares one. A claim locks the claiming player and marks each side with a conditional write, so parallel claims pay once and never pass the monthly cap; the cap counts `referral_rewards` (one anonymised row per inviter reward), which a recruit's account deletion does not remove. `PurchaseIntentRequest.install?` is the same id (kept on the intent instead of `device` when sent). Older games send none and keep working.

### Shared replays (`shared-replays`, G14)

| | request | response |
|---|---|---|
| `POST /v1/replays/shared` | `ShareReplayRequest` `{ setup, deployments, endTick?, rules, dataVersion?, opponent, showName? }` | `201` `{ code, expiresAt }` |
| `GET /v1/replays/shared` | | `{ shares: [{ code, at, expiresAt, views }] }` (the player's own) |
| `GET /v1/replays/shared/:code` | (no token) | `SharedReplayView` `{ code, at, expiresAt, rules, setup, deployments, endTick?, result: { stars, destruction }, sharerName, opponent, views }` |
| `DELETE /v1/replays/shared/:code` | | `{ deleted }` (the sharer only) |

- Every share is the player's own choice. The server refuses rules it cannot play (`422`, `replay.rules`), bounds the base (1-400 buildings) and deployments (2,000) and the body (200 KB), re-simulates in the pool and stores its own `result`. The base's name is dropped; the opponent is only `player`, `generated` or `practice` (a base marked `rival`, `power` or `practice` is labelled so whatever the request says); `sharerName` only when an adult asked for it. Under-13 accounts get `403 age_restricted`. 10 shares a day per player (`429`); kept 90 days, deleted with the account (migration 0038 `shared_replays`).
- **Third verification fixes 2026-11-14:** the daily limit (`SHARED_REPLAYS_PER_DAY`) counts shares made in the last 24 h, deleted ones included (`shared_replay_log`, migration 0041). Only the battle fields are stored and served: `setup` keeps `seed`, `army`, `infiltration`, `levels`, `reinforcements`, `startDamage`, `hero`, `mastery`; the base keeps `hallLevel`, `trophies`, `practice`, `rival`, `trialTier`, `power`, `wallPower` and buildings with `id`, `type`, `level`, `x`, `y`, `loot`, `upgrading`, `temper`; deployments `tick`, `troop`, `x`, `y`; anything else is dropped before the re-simulation. When the sharer has an attack record with the setup's seed (the last 31 days), the server labels the opponent `player` whatever the request says (markers still win) and keeps the defender's id with the share (never served); that defender's base is refused with `409 conflict` `srv.replay.base_private` when they are not an adult or turned "Allow my base in other players' shared replays" off (`GET|PUT /v1/me/replay-privacy`, below), and their shares are removed when they turn it off, state a minor band or delete their account.
- **Last gaps 2026-11-14 (no shape change):** `opponent: "player"` is served only for a battle the server recorded: the sharer's raid with the seed (above) or a raid on the sharer's own base with it (a shared defense; the last 31 days). A request saying `player` without such a record (an older replay, a forged seed, a duel) is stored as `practice`; `generated` and `practice` requests and the base markers are unchanged.
- The web game opens `?replay=<code>` (also a pasted link, `parseShareCode`) without an account, shows what it is (who shared, the opponent's kind, the server's result) and plays it when `replayable(record)`.

### Statistics (growth 1/3)

- `StatsBatch.tz?` (minutes east of UTC, rounded to 15, -720..840; `cleanTz`): the device's offset, stored per statistics id (`stats_install_tz`), never with a player id. Older games send none: their days count in UTC.
- The hourly rollup is incremental (`stats_installs` summaries rebuilt only for ids with events written after the `stats_watermarks` mark; last gaps 2026-11-14: the mark follows the writing transaction, `stats_events.txid`, migration 0042, up to the oldest transaction still running, so a batch that commits late is read by the next run instead of being skipped) and rebuilds `stats_daily` from them. Staff: `GET /admin/v1/stats/local?days=&basis=local|utc` (D1/D7/D30 by install day on that basis), `GET /admin/v1/stats/funnel?days=&basis=` (tutorial steps, first raid and purchase within 7 days, returns), and the page `GET /admin/stats` (no data in the page; the staff token is pasted, as on `/admin`).

## Compliance switches (2026-11-14, additive, no protocol bump)

Types in `src/backend/net/compliance.ts` (re-exported from `protocol.ts`); rules in `server/core/compliance.ts`; routes in `server/routes/compliance.ts`. Older games ignore every addition.

- **Hello features:** `under13-offline` | `under13-limited` | `under13-families` (always one; a server without it counts as `limited`, `under13ModeOf`), `terms-acceptance`, `eu-jade-value` (only with `EU_JADE_VALUE=1`), `consumption-consent` (only with `APPLE_CONSUMPTION_RESPONSE=1`, App Store purchases and the App Store Server API key). `HelloResponse.significantUpdateBuild?: string` with `SIGNIFICANT_UPDATE_BUILD`.
- **Under 13:** `limited`/`families`: `ChatView.withheld?: true` on another player's free-text chat read by an under-13 player, whose `text` is then `WITHHELD_CHAT_TEXT` (fixed phrases, even typed by an adult, system lines and the reader's own messages are unchanged); `PUT /v1/push/tokens` answers `403 age_restricted` (`srv.push.not_for_age`) for an under-13 player in every mode. `offline`: `PUT /v1/me/age { band: "under13" }` keeps the band, then answers `403 age_restricted` (`srv.age.under13_offline`); afterwards every `/v1/` request with that player's token answers the same, except `DELETE /v1/me`, `GET /v1/hello` and `GET /v1/me/compliance`. The game stops before registering when its own band is under 13 and the hello says `under13-offline`.

| | request | response |
|---|---|---|
| `GET /v1/me/compliance` | — | `ComplianceView { termsVersion: string \| null, consumptionConsent: boolean }` |
| `PUT /v1/me/terms` | `TermsRequest { version: "YYYY-MM-DD" }` (the terms' effective date, `legal-config.js` `termsEffective`) | `ComplianceView`; the newest date accepted is kept; `400 bad_request` (`srv.terms.bad_version`) for anything else |
| `PUT /v1/me/consumption-consent` | `ConsumptionConsentRequest { consent: boolean }` | `ComplianceView`; switching on needs the adult band (`403 age_restricted`, `srv.consent.not_adult`) |

- **App Store `CONSUMPTION_REQUEST`:** answered with `PUT /inApps/v1/transactions/consumption/{transactionId}` (App Store Server API, ES256 JWT) only for a purchase this server credited, whose buyer is an adult with the consent on, while `APPLE_CONSUMPTION_RESPONSE=1`; otherwise ignored (metric `tk_consumption_requests_total{result}`). The body never carries a name, village or chat, `refundPreference` is 0 and `consumptionStatus`/`playTime` are 0 (undeclared).
- Contract test: `tests/backend/contract/protocol.contract.test.ts` "compliance switches 2026-11-14".

### Third verification fixes (2026-11-14, additive, no protocol bump)

| | request | response |
|---|---|---|
| `GET /v1/me/replay-privacy` | — | `ReplayPrivacyView { baseInReplays: boolean }` (false for any band but adult) |
| `PUT /v1/me/replay-privacy` | `ReplayPrivacyRequest { allowBase: boolean }` | `ReplayPrivacyView`; `allowBase: true` needs the adult band (`403 age_restricted`, `srv.consent.not_adult`); `false` also removes the shares of this player's base |

- Hello feature `replay-privacy`. `ComplianceView` is unchanged (older games compare it whole).
- `PUT /v1/me/age`: stating `under13` deletes the player's push tokens in every mode; in `offline` mode it also leaves the Alliance and Gang (the notice names nobody), removes the player from the Redis leaderboard, and `match` never offers an under-13 base. A minor band removes the shares of the player's base. Server push never sends to an under-13 band (`tk_push_total{result="age"}`; such tokens are removed).
- Statistics rollup: only events received at least `LAG_MS` (5 min) ago are rolled, and the watermark never passes `now − LAG_MS`, so a batch committed late with an earlier receipt time is not skipped. Replaced by the last gaps (2026-11-14): the watermark follows commit order (`stats_events.txid`, migration 0042), with no lag window (Statistics, above).
- Friend invites, purchase intents and shared replays: see their sections above. Contract tests: the growth and compliance cases of `protocol.contract.test.ts` (adults-only view, replay privacy).

### Security audit 2026-11-20 (behaviour, one optional field, no protocol bump)

Closure record: `docs/store/WORLDWIDE_AUDIT.md` "2026-11-20 security audit". Tests: `tests/backend/server/security-audit-2026-11-20*.test.ts`.

- Every path check (admin address fence, under-13 offline guard, per-player rate limit key, minimum protocol) uses the route the router matched, so a percent-encoded spelling (`/%61dmin/…`, `/%761/…`) is held to the same rules.
- `/readyz` answers `ok`/`down` per check (details only in the log) and counts against the address limit; a wrong `/metrics` token counts like a wrong staff token (`staffAuth`). Production refuses a `METRICS_TOKEN` under 24 characters.
- `POST /v1/village/commands`: a batch with two commands under one `seq` is refused whole (`400`); a command not in `PLAYER_COMMANDS` is `NOT_ALLOWED` whatever was decided for its number before.
- `POST /v1/purchases/redeem`: a receipt dearer than the open intent it names counts the difference against the under-18 cap (`403 purchase_refused`, `srv.purchase.over_cap_held`). For a server-held village, an offer, Season Scroll or Clan Stipend is delivered only through its own unused intent, and `POST /v1/purchases/intent` refuses one the village could not buy now (`403 purchase_refused`, `srv.purchase.unavailable`).
- `POST /v1/attacks`: a ticket with a server seed must be started (`POST /v1/attacks/start`) first (`409 conflict`). `POST /v1/attacks/void` on a server-held village's scout ticket answers `{ voided: false }` and keeps the ticket (the same scout shows the same base); the game never calls it.
- Reports refused `MAX_TICKET_FAILURES` times: a started raid is settled as a forfeit; a Gang War or Alliance War ticket stays open (it counts as an unreported attack); any further report is `409` (`srv.battle.already_reported`). A malformed deployment is a `400` (`srv.army.bad`), and a troop id that is no warrior or hero of the army deploys nothing.
- `POST /v1/replays/shared`: the base must be one its Keep allows (`validateBase`), the army, Lodge and levels within the top Keep's (`checkArmy`); attempts, stored or not, count against `replayShare` (30 a day); a layout the sharer raided on a base that may not be shared is refused (`409`, `srv.replay.base_private`) whatever seed is sent.
- Donations from a server-held donor: `level` at most the donor's research level (`400`, `srv.army.bad_level`).
- `GroveView.members[].lastSeenAt` is now optional: absent for a member who hides being online (every player under 18). Older games read a missing value as offline.

### Exploit audit 2026-11-20 (behaviour only, no shape change, no protocol bump)

- `POST /v1/attacks` against an uploaded (device-held) base: `AttackResponse.result.loot` (what the attacker banks and the defender's record loses) is capped per resource at the destruction share of `battle.generatedLootByHall[keep − 1].min` (`uploadedBaseResult`). The result hash is the battle's own. A retried report gets the same capped answer back.
- `GET /v1/match`: parallel calls for one scout of a server-held village all get the same ticket (decided under the player's lock); any other unstarted ticket a parallel call made is voided.
- `POST /v1/grove/raid/ticket`, `POST /v1/grove/raid/attacks`, `POST /v1/squad/war/ticket`, `POST /v1/squad/war/attacks`: the attack count is taken under the player's lock (Alliance Wars also the side's), so parallel requests can no longer pass the limits together (`409 no_attacks_left`).
- `POST /v1/squad/war/claim`: a member with fewer than `social.gangWar.chestMinAttacks` (1) attacks in the war gets `404 not_found` (`srv.war.not_part`), as an Alliance War chest needs `chestMinAttacks`.
- Donations: a donor whose village lives on the device cannot fill the request of a player whose village the server keeps (`404 no_village`, `srv.village.on_device`).
- Village command batches: `setProfile` without `ageBand` needs a boolean `under18` (otherwise refused `NOT_FOUND`); any answer other than `true` is `LOCKED` once the server holds under 18.
- Battle re-simulation: a report that makes the simulation throw counts against the ticket like a refusal (`MAX_TICKET_FAILURES`).
- Friend invites: a recruit whose server village arrived by import qualifies only once the account is `REFERRAL_IMPORT_MIN_DAYS` (14) old.
- Battle commands replayed for a server-held village (`trialEnd`, `bountyEnd`, `rematchEnd`): the village builds the setup (seed from `trialBattleSeed`/`bountyBattleSeed`/`rematchBattleSeed`, Infiltration Points on, no `startDamage`, the hero checked), and a record's `at` is believed for at most `events.settleSlackSeconds` (600) before the command's time.
## Exploit fixes 2026-11-18 (additive, no protocol bump; `docs/audit/understand-2026-11-16/exploits.md`)

- **Chest entropy (`chest-entropy`, XPL-06).** For a server-held village the server replaces `openDailyChest.entropy` with its own random 32-bit value before replaying, and the command log keeps the command as replayed. An applied chest's `CommandOutcome` carries `chestSalt`: the `daily.salt` the replay left the village with. The game puts it in place with the device-only command `setChestSalt` (never a player command), so its next chest is the server's. Older games ignore the field; their next chest is corrected by the economy hash when it pays something different.
- **Timer commands keep a short window (XPL-10).** `place`, `upgrade`, `research`, `train`, `trainArmy` and `topUp` are dated no earlier than `now − MAX_TIMER_BACKDATE_MS` (10 minutes, `server/core/village.ts`; `VillageReplayJob.earliestTimer`, `TIMER_COMMANDS` in `villageReplay.ts`). Every other command keeps the 12-hour window (`MAX_BACKDATE_MS`), so offline play still syncs; a timer started offline counts from when the server hears of it. The backend decision is the conservative one: no unprovable hours are credited.
- **Missed stakes and fed honor (XPL-12).** A raid whose stake was missed takes nothing, so it gives the defender no shield, and the defender's exhaustion counts only raids that took loot. One attacker's lost raids give one defender at most `MAX_HONOR_FROM_ONE_ATTACKER` (40) honor per UTC day (`server/core/pvp.ts`).
- **Shared replays (BNL-07).** `pickSetup` keeps `setup.mastery` only while the engine's data has `features.mastery`, and then only known warriors with a bonus between 0 and the curve's ceiling; `setup.hero` must be a known hero at a level it has (`400 bad_request` otherwise).
- **Daily drill (P3-07, 2026-11-18).** New player command `drillEnd { record }`, in `PLAYER_COMMANDS` and `BATTLE_COMMANDS` (the server re-simulates it like `trialEnd`). The command rebuilds its own setup: the village's next Trial fortress (`attemptTier`) and a full camp of its own mix at its researched levels (`sim/drill.ts`); the client's army and levels are ignored and nothing is spent. One fight with warriors per local day pays `daily.drill.reward`, Keep-scaled; the village records the day (`VillageState.drill`, save v24) and the stat `drillsDone`. Additive: a server without it refuses the command as unknown and the game keeps it out of batches only by version (deploy the server first).
- **Keep seals (P5-08, 2026-11-18).** New player command `claimKeepSeal {}` in `PLAYER_COMMANDS`: when every building the current Keep allows is at that Keep's cap (`sim/seals.ts` `sealProgress`), it records the Keep in `VillageState.seals` (save v24, optional) and grants `hall.seal.reward`, Keep-scaled. Refused when already sealed or not full. Deploy the server first.
- **Battle commands the server replays (XPL-01, 02, 05).** `trialEnd`, `bountyEnd`, `rematchEnd`, `abandonBattle` (and the device-only `groveBattleEnd` and ticketless `battleEnd`) rebuild their setup from a whitelist (`sanitizeBattleSetup`): Infiltration Points forced on, the village's own hero at most at its level, no `startDamage`. A record dated before `now − battle length − raids.battleResumeHours` (72) is refused, and a Bounty occurrence older than the one the village already played is refused. A hero-only abandon of a scouted opponent is a lost attack.
- **Wreck chain (battle rules 10, release audit R10-2).** `AttackResponse.result.bestChain` (additive, optional): the longest wreck chain of the server's own re-simulation (`BattleResult.bestChain`). The server pays the chain's share (`raids.json` `chain.steps`, inside `raidCarry` and under `carryCap`) from that value only; a `bestChain` the game adds to its report is ignored. It is absent on rules 9 and older and from an older server; `settleOnlineAttack` then settles with no chain share. No protocol bump (an older game ignores the field). Tests: `tests/backend/server/chain-pay.test.ts`, the rules fixtures `v10.json` and `v11.json` (`bestChain` pinned by `rules-versions.test.ts`).
- **Daily contract time (P5-03, review M1).** `AttackResponse.contractAt` (additive): the server sends the ticket's start time (`ticket.startedAt`, else `createdAt`) and `settleOnlineAttack` applies the daily contract of that UTC day only from `contractAt`; without it, no contract. Both sides take the contract from data (`raids.json` `contracts`), so the server and the game must carry the same data.
- **First attack keeps the shield (P3-12, review #1).** The server asks its ticket store whether the player used a PvP ticket before (`attackedBefore`, Postgres and memory) and keeps a 0-honor player's new-player shield through their first attack only, as the game does (`sim/shield.ts`).
- **Word lists (P7-07).** `social.json` `profanityByLanguage` joins `profanity` in `censorText`, which the server uses for names and chat: deploy them together.

## Beast Mode 2026-11-21 (additive, no protocol bump; `docs/audit/bulletproof-2026-11-21/PROGRESS.md`)

- **One open intent per one-time product (ECO-01).** `POST /v1/purchases/intent` for an offer, the Season Scroll or the Clan Stipend answers `403 purchase_refused` (`srv.purchase.already_in_progress`) while the player has another unused intent for the same product whose hold has not run out, for server-held and device-held villages alike. A cancelled intent (`/v1/purchases/intent/release`, `cancelled`) frees it at once. `POST /v1/purchases/redeem` for a Scroll the server-held village already owns this season, or a once-per-account offer it already bought, answers `409 conflict` (`srv.purchase.already_owned`): nothing is credited or granted, the store transaction stays unfinished for support to refund (owner decision D4: credit to the next season instead), `tk_refused_total{reason="duplicate_one_time"}`.
- **Ranked play needs a server-held village (SEC-01).** With `REQUIRE_SERVER_VILLAGE=1` (server policy `requireServerVillage`, off by default until a release where the game's automatic move has run; owner decision D8), a player without a village the server holds gets `404 no_village` (`srv.pvp.village_required`) from `PUT /v1/base`, `/v1/match`, `/v1/attacks/start`, `POST /v1/attacks`, the Alliance War ticket, report and claim, the Gang War queue, ticket, report and claim, duel tickets and reports, troop requests and donations. Both leaderboards list only server-held players (`BoardFilter.heldOnly`; the Redis board drops device players it reads) and `match` offers only server-held defenders. With the policy off (interim): a base upload above Keep 5 needs the village import's account age (`403 cooldown`, `srv.pvp.base_too_new`; `UPLOAD_ACCOUNT_AGE=0` turns this off for a staging server running the contract tests) and, after the first upload, its Keep rises at most one level per upload (`400`); a device-held village draws at most 12 new opponents per 10 minutes (`429 rate_limited`, `srv.pvp.rerolls`, rule `deviceRerolls`). Existing error codes, no protocol bump.
- **Late battle reports (SEC-04).** Every report's latency (from `/attacks/start`, or from the ticket for kinds whose seed comes with it) is observed (`tk_report_latency_seconds{kind}`, `tk_reports_total`, `tk_late_reports_total` past `REPORT_GRACE_MS`, alert `LateReportsRising`), and each player's late reports are counted for staff (`players.late_reports`, `late_report_at`, migration 0043; `/admin/v1/players/:id`). With `LATE_REPORT_RULE=1` (off by default) a raid report later than the grace from a player who stayed online since before the grace ended (requests no more than 5 minutes apart: `players.online_since`) settles as a forfeit (`410 expired`, `srv.pvp.forfeit`). A phone that was offline starts a new session on its first request, so its report still settles (R02). The game sends its battle outbox before defenses, donations and chests on every sync (switch the rule on only after that build is out). No shape change.
- **Push platforms (STB-01).** `/v1/hello` lists `push-apns` and/or `push-fcm` beside `push` for the transports the server has. A game that sees either asks for push only on a platform listed (an Android game never registers with Firebase against an APNs-only server). Android builds register for push only when made with `VITE_ANDROID_PUSH=1`, which the Android workflow sets only when it wrote `google-services.json` (registering without it crashes the app natively). Additive.
- **Kill switches (OPS-09).** `PRODUCTS_OFF` (game product ids) refuses those products' purchase intents with `403 feature_paused` (`srv.purchase.paused`) before anything is charged, and `/v1/hello` lists them as `pausedProducts` (the Store shows them unavailable); a purchase already paid still delivers. `FEATURES_OFF` (any of `chat`, `referrals`, `shared-replays`, `duels`, `gangs`) removes the feature from `/v1/hello` and its writes answer `403 feature_paused` (`srv.feature.paused`; not retried). New error code `feature_paused`; additive.
- **Receipts delivered on the device are delivered once (ECO-02).** A receipt already credited for a device-held village (`heldOnServer: false`) and sent again once the player has a server village: a consumed Google token (only the device consumes such a token, after its own save) answers `already: true, heldOnServer: false` and grants nothing; an App Store receipt for a server village started after the purchase was credited answers `409 conflict` (`srv.purchase.needs_support`) and adds an `import_holds` row for staff (`tk_refused_total{reason="replay_needs_support"}`). `POST /v1/village/import` settles the player's credited, device-delivered purchases that the file does not carry: one credited after the file's own `savedAt` (a lost answer) is granted into the new village there and then; an earlier one goes to an import hold for staff. Either way its row is marked `held_on_server`, so a later replay answers `already: true`.
- **War chests need a real attack (GT-13).** An Alliance War or Gang War attack counts toward the member's chest (`chestMinAttacks`) only when it won a star or deployed at least `chestMinDeployShare` (0.8) of the attacker's Keep's full camp housing (`sim/army.ts` `warChestAttack`, on the re-simulated `result.used`). It still uses an attack and still scores. Stored per attack (`raid_attacks.counts`, `squad_war_attacks.counts`, migration 0045; earlier rows count). A member with only token attacks gets no chest (`409 conflict` / `404 not_found` as for a member who did not attack). Behaviour only, no shape change.
- **Stakes from Keep 6 (GT-10).** `startAttack` keeps a declared `stake` only when the attacker's Keep is at least `raids.stakes.minKeep` (6); below it the stake is ignored (the game no longer offers it there). Behaviour only.
- **War chests by own stars (GT-13).** `RaidClaimResponse.starShare` and `GangWarClaimResponse.starShare` (0..1: the member's stars in counting attacks over `attacksPerMember` × 3); `chestStarShare` (0.3) of the chest follows it (`claimRaidChest`/`claimGangChest` take it; without it, from an older server, the whole chest is paid). Additive.
- **Gzip request bodies (SAV-06, hello feature `gzip-requests`).** A request body may be sent with `Content-Encoding: gzip`; the server inflates it before parsing and the route's body limit applies to the inflated body. The game compresses bodies of 16,000 characters or more (village imports, large command batches) when the server lists the feature and the browser has `CompressionStream`. Additive.
- **One started raid at a time (SAV-05).** `match` refuses with `409 conflict`, code `pvp.report_pending` (`minutes`), while a raid the player started is inside `REPORT_GRACE_MS` without its report; the game sends waiting reports before matching, and past the grace the raid is forfeited at the next match as before. Behaviour only.
- **Device villages' daily honor (SEC-01, interim).** A player whose village is kept on the device gains at most `DEVICE_HONOR_PER_DAY` (default 400) honor from raids per UTC day; the attack answer's `trophies` is the capped gain. Behaviour only.
- **Per-pair daily loot cap (GT-17).** From a village the server holds, one attacker takes at most `PAIR_DAILY_LOOT_SHARE` (default 0.5) of the defender's Keep's `storageLootCapByHall` per resource per UTC day, counting the pair's earlier raids that day (`pairCapped` in `server/core/pvp.ts`). A raid past the cap still scores honor and ratings; its `result.loot` is what was paid. Behaviour only.
- **Rating power from research (GT-12).** For a village the server holds, the Attack Rating's expected score and `match`'s rating order use the army's research strength (`attackerStrength`, Keep units, at least 1 and at most the Keep) instead of the bare Keep; a device village still counts at its Keep (`attackPower` in `server/core/pvp.ts`). The defender's power is still the base's Keep. Behaviour only.

## Security fixes 2026-11-24 (behaviour only, no shape change, no protocol bump)

- **Statistics per id per day (SECR-01).** `POST /v1/stats` keeps at most `STATS_DAILY_CAP` (2,500, `src/backend/net/stats.ts`) events from one statistics id per UTC day of arrival (`stats_quota`, migration 0048; atomic per id and day). Events past it are answered with the smaller `accepted` count (still `200`) and dropped, so the game does not send them again; `tk_stats_capped_total`. A real day of play sends a few hundred; a device holds at most 2,000 unsent. `DELETE /v1/stats` forgets the id's counts with its events. The hourly rollup and `GET /admin/v1/stats/battles` no longer copy or spread one id's events (the Battles report is counted by the store).
- **Duel reports (SECR-03).** `POST /v1/duels` follows the other report kinds: a server-held village reporting warriors it does not have gets `400 bad_request` (`pvp.fewer_troops`) before any re-simulation, and a refused report counts against the ticket, so after `MAX_TICKET_FAILURES` (3) the ticket answers `409 conflict` (`battle.already_reported`). Existing codes.
- **Reversing raids (SECR-02, staff API).** `POST /admin/v1/players/:id/reverse-raids` marks each raid it reverses (`reversed_attacks`, migration 0049, filled from earlier `reverse-raids` staff log rows) in the same transaction as the honor it gives back, with the players locked; a raid is reversed once whatever follows in the staff log, two runs at once apply once, and every raid in the window is read (in pages, not only the newest 500). Same shape.

## Blueprint audit 2026-11-27, API lane (behaviour only, additive, no protocol bump; `docs/audit/blueprint-2026-11-27/FINDINGS.md`)

- **Alliance churn (API-1).** After leaving an Alliance a player waits `ALLIANCE_REJOIN_MINUTES` (30) before `POST /v1/groves/:id/join` or `POST /v1/groves` succeeds: `429 cooldown`, code `rate.other` with `seconds` left (`players.grove_left_at`, migration 0050). Both routes carry the `moderation` rate rule (30 an hour with reports and blocks). A member who leaves within `ALLIANCE_QUIET_LEAVE_MINUTES` (10) of joining leaves no "left" line. `GET /v1/grove/chat?after=<cursor>` (and the Gang chat) now returns the **oldest** 100 rows after the cursor, so a poll never skips rows; the next poll with the new cursor gets the rest. Without a cursor it is still the newest 100. Same shape.
- **Chat text (API-2).** Before filtering and storing, chat loses direction overrides and isolates (U+202A-202E, U+2066-2069), zero-width, tag and other format characters (ZWJ/ZWNJ stay only between letters of scripts that spell with them and inside emoji sequences) and combining marks beyond 5 per base character (`sanitizeChatText` in `sim/social/names.ts`, used by the shared `filterText`, so the device does the same). The contact check also reads the message backwards. A message left empty is `400 chat.empty`.
- **Report brigades (API-3).** A chat report still reaches staff, but it counts towards the three that hide a message only when the reporter's account is at least `HIDE_REPORTER_MIN_ACCOUNT_HOURS` (24) old and they were in that Alliance or Gang before the message was sent (re-checked at each report, so a reporter who left no longer counts). Same shape. (Telling the author when this hides their message needs a new text in every language and is not done.)
- **Alliance browse (API-4).** `GET /v1/groves` filters (room left; when browsing without `q`, a member seen in the last `BROWSE_ACTIVE_DAYS`, 14) and orders (honor distance, then most recently active) inside the store query before its 30-row limit, so a new Alliance is found however many older ones exist; a search still finds dormant ones. Alliance War pairing reads the Alliance's own summary (`Repo.groveSummary`) instead of looking for it among the 1,000 oldest. Same shape.
- **Timeouts (API-5).** A request not fully received in 120 s, a body on an ordinary route not received in 30 s (large-body routes: 120 s) and a socket idle for 90 s are closed by the server (no answer: the connection ends). Proxy assumptions in `docs/SHIPPING.md`.
- **Staff queues (API-6).** A player has at most `MAX_OPEN_REPORTS_PER_REPORTER` (20) open reports: the next is `429 cooldown`, code `rate.other` (`seconds`: 3600). `GET /admin/v1/reports` (open) lists reports about a message or player with several distinct reporters of standing (accounts at least a day old) first, then oldest first; `GET /admin/v1/deletion-requests` lists verified open requests first. `POST /v1/account/deletion-requests` and `POST /v1/complaints` from IPv6 also count per /48 (`deletionRequestWide` 50 an hour, `complaintWide` 200 an hour), as registration does. Same shape. Bulk staff actions are not added.
- **Alliance names (API-7).** `POST /v1/groves` refuses reserved names (and their digit look-alikes) as player and Gang names are: `400 bad_request` "That name is reserved." (existing text). Existing Alliances are not renamed; staff rename for Alliances is not added.
- **Repeat pushes (API-10).** "… wants to be friends" is pushed once per sender and recipient per 14 days (rate rule `friendRequestPush`, shared through Redis when configured, per instance otherwise), so cancel and re-send makes a new request without a new push. A Gang invite pushes only when the invite is created, not on a repeated call. Same shape.
- **Stored idempotent answers (API-8).** An answer larger than 4 KB is stored as a marker only (`{"$refetch":"answer"}`): a retry with the same key and the same request runs the route again (every route that can answer this much is safe to repeat: bases, privacy, friends, battle reports through their ticket's stored answer) instead of replaying it; a different request with the key is still `422 idempotency_mismatch`. Each caller (token) keeps at most 300 stored answers, the oldest dropped first. `PUT /v1/me/privacy` still answers the friends view (unchanged shape).
- **Rate keys of open routes (API-9).** A route rule (for example `lookup` on `GET /v1/replays/shared/:code`) counts a caller whose bearer token is not a player's (made up, revoked, suspended) against their address, not against the token, so a new made-up token per request no longer gets a new bucket. Real players keep their own.
- **Headers (API-11).** Every answer carries `X-Content-Type-Options: nosniff`; every `/v1/` answer carries `Cache-Control: no-store` unless the route sets its own. Crash reports (Sentry envelopes, `scrubUrl`) and the request log (`redactUrl`) replace the code in `/v1/players/code/<code>` and `/v1/replays/shared/<code>` with `[redacted]`.

## Exploit audit 2026-12-20, purchases lane (behaviour only, existing codes, no protocol bump; `docs/audit/exploits-2026-12-20/README.md`)

`POST /v1/purchases/redeem` for a receipt the server has not recorded yet. Every answer below leaves the store transaction unfinished and records nothing (no purchase row), so the game offers the receipt again at every start; `409` and `403` are not retryable for the game, which shows the message.

- **Refund pause at redeem (EXP-21).** The pause after `REFUNDS_BEFORE_PAUSE` (3) refunds in 90 days, until now checked only at `POST /v1/purchases/intent` (`purchase.paused_refunds`), is checked inside redeem's transaction too, on the same linked accounts and devices. A paused account's receipt is held for support: `409 conflict`, `purchase.needs_support`, one `import_holds` row naming `<store>:<transactionId>` (metric reason `refund_pause_at_redeem`). Once staff release that hold (`POST /admin/v1/players/:id/import-holds/:hold/release`) the next redeem of the same receipt credits it.
- **Unknown age at redeem (EXP-22).** A receipt that reserved nothing under the cap (no open intent of this player) from an account that never stated an age is counted against `minorMonthlyCapUsd` like an under-18 one: past it, `403 purchase_refused`, `purchase.over_cap_held` (`params.limit`). Only an account known to be adult skips the cap. Stating an age (any intent carries `under18`) frees it at the next redeem.
- **Google product (EXP-23).** When the Play Developer API's `purchases.products.get` answer carries no `productId` (documented as "may not be present"), the server asks `purchases.productsv2.getproductpurchasev2` (token only) for the purchase's `productLineItem[].productId`. Another product: `400 bad_request` (as before for a named mismatch). No product named (the lookup refused or empty): held for support as above (`409 conflict`, `purchase.needs_support`, metric reason `google_product_unconfirmed`), never credited as the product the game named and neither consumed nor acknowledged (Google Play refunds it after 3 days unless staff release it first). A Google outage on that lookup (`5xx`, `429`) fails the redeem like any outage (retryable). The productsv2 call was written from Google's reference and never made against the real Play API (owner verification: one license-tester purchase on a signed build is credited, not held).
- **Reversed refunds after a move (EXP-24, App Store `REFUND_REVERSED`).** When the server-held village's purchase record carries no `refund` mark and names another product than the server's purchase row (a moved file's record of a purchase this server never credited), the reversal pays the catalog contents of the row's product (ledger `refund-reversed:<store>`, `staffAdjust`), never the record's. A record with the mark is reinstated exactly as before.

## Exploit audit 2026-12-20, social lane (additive: one route, one hello feature, new message codes, no protocol bump; `docs/audit/exploits-2026-12-20/README.md`)

- **Removing a member (EXP-05).** `POST /v1/grove/members/:id/remove` (no body; rate rule `moderation`), listed in `/v1/hello` as `alliance-remove`. The Leader removes any other member (an Elder, if one is ever named, removes Members only): `403 unauthorized` `alliance.leader_removes` otherwise, `404 not_found` `alliance.not_in_yours` for oneself or a non-member. Answers the remover's `GroveView`. The removed player's open troop request closes and a system line says "<name> was removed from the Alliance."; they may join any other Alliance at once (no API-1 rejoin wait), but `POST /v1/groves/:id/join` for that Alliance answers `403 unauthorized` `alliance.removed_wait` (`params.date`, UTC) for `ALLIANCE_REMOVE_BAN_DAYS` (7, `protocol.ts`; `grove_bans`, migration 0053, cleared by account deletion). No closed or request-to-join mode (`docs/DECISIONS.md`).
- **Chat and request caps under parallel calls (EXP-09, EXP-14).** The per-minute chat count and the write, and the troop-request cooldown, "one open request" and the write, each run in one transaction under a per-player lock, so parallel posts or requests pass the cap once. Same answers (`429 cooldown` `chat.slow` / `alliance.ask_soon`).
- **Under-13 group names (EXP-10).** For a player whose kept band is `under13`, `POST /v1/groves` and `POST /v1/squad` with a non-empty `name` answer `403 age_restricted` `name.under13` (the text a typed player name gets); an empty or missing `name` founds it under a name the server makes from `social.groveNames` (first + second part, digits after a few clashes). Joining is unchanged. Other bands still need a typed name (`400` for an empty one).
- **Reserved names (EXP-15).** More staff-sounding stems (`moderat`, `gamemaster`, `develop`, `helpdesk`, `customercare`, `communitymanag`, `securityteam`, `trustandsafety`, `gamepolice`, `banteam`, `teamkage`, ...) and whole words (`mods`, `gms`, `devs`, `sys`, `systems`, `staf`); dots and apostrophes are folded before the check ("S.t.a.f.f", "G.M"). For new player, Alliance and Gang names and renames; existing names are not changed. Same refusals as before.
- **Lodge room (EXP-17).** A request from a server-held village is capped at its Lodge's free room (`400 bad_request` `alliance.lodge_first` when none); a donation to a server-held receiver that its Lodge cannot take is refused before the donor's army is spent: `409 full` `alliance.request_full`. Device-held askers keep the asked size.
- **Imported Lodge (EXP-18).** `POST /v1/village/import` refuses a file whose Lodge warriors exceed the Lodge buildings in that file (none without a Lodge), as `import.refused`.
- **Prototype keys (EXP-19).** A donation naming `constructor`, `__proto__` or another non-warrior answers `400 bad_request` `alliance.pick_warrior` (was 500); an imported army or research with such a key is refused.
- **Unique Alliance names (EXP-20).** `POST /v1/groves` answers `409 conflict` `alliance.name_taken` when an Alliance with members has the same name skeleton (`nameSkeleton`: case, separators and digit or script look-alikes folded), or, for one named before migration 0053, the same name ignoring case. Checked under a lock on the key, so two founders of one name at once get one Alliance. An Alliance nobody is in frees its name.

## Exploit audit 2026-12-20, PvP lane (behaviour only, existing codes, no shape change, no protocol bump; `docs/audit/exploits-2026-12-20/README.md`)

Tests: `tests/backend/server/exploits-2026-12-20-pvp.test.ts`. Database: migration 0052 (`players.max_rules`, `tickets.start_army`, `tickets.versus`).

- **Army keys (EXP-01).** A battle report (raid, duel, Gang War, Alliance War, shared replay) whose `army`, `reinforcements` or `levels` names anything but a warrior of the data's own (`constructor`, `__proto__`, ...) answers `400 bad_request` (`army.bad`, `army.bad_reinforcements`, `army.bad_levels`) before any re-simulation; a housing sum that is not a number is `army.too_big`. An uploaded base with such a building type is `400 bad_request` (was a 500).
- **Rules versions (EXP-03).** New tickets (`/v1/match`, duel, Gang War and Alliance War tickets) under battle rules older than the newest this account was issued one under answer `426 version_mismatch` `version.battle_update` (as a ticket under retired rules already does). With `RELEASED_RULES` set (production always: empty when unset), archived rules are offered for new tickets, and listed in `/v1/hello` `supportedRules`, only when listed there; tickets already issued under other archived rules still settle and shared replays still play (until `RETIRED_RULES`).
- **Abandon on a server-held village (EXP-04).** `abandonBattle` without this player's real ticket is replayed with `record.ticket` set to `server:no-ticket`: the warriors it sent are spent, the scouted opponent stays (it used to be cleared, a free reroll). The command log keeps that ticket. The offline game is unchanged.
- **Forfeits (EXP-06).** A started raid forfeited (no report within `REPORT_GRACE_MS` at the next match, the hourly job, three refused reports, a held report under `LATE_REPORT_RULE`) now also breaks the attacker's shield as an attack does, and for a server-held village spends the warriors that stood ready at `POST /v1/attacks/start` (no more than are left) and clears the scout (server-only command `forfeitOnlineAttack`). The match that forfeits it then answers `409 conflict` `pvp.scout_first` (scout first). A report with only the hero is forfeited without spending warriors. A forfeited (started) raid's defender is kept out of this attacker's draws for the hour, as a raided one is.
- **Loot (EXP-07).** Against a server-held defender, `result.loot` in the answer (and in the defence record) is at most what the defence really takes from that village at settlement (storage and collectors), so it can be below the ticket's base.
- **Wars (EXP-08).** Gang War and Alliance War reports are taken until the end plus 10 minutes (`WAR_REPORT_WINDOW_MS`) and refused after it (`410 expired` `pvp.too_late`, also for one whose re-simulation finished late). Claims answer `409 raid_not_ended` (`war.not_ended`, `raid.not_ended`) until the end plus 11 minutes (`WAR_SETTLE_MARGIN_MS` added); the Gang Rating moves and the Alliance War `chests` list fills from then on. The result can no longer change after one side claimed.
- **Raid base (EXP-12).** `match` builds a server-held defender's base from its village settled to now (collectors filled while its owner is away included).
- **Village refusals (EXP-13).** A report the attacker's server-held village refuses after the re-simulation (`400 bad_request` `village.says`) counts against the ticket like a refused re-simulation (`MAX_TICKET_FAILURES`; a started raid is then forfeited and further reports answer `410 expired` `pvp.forfeit`).
- **Deleted defender (EXP-16).** A raid ticket issued for a real player whose account was deleted before the report answers `409 defender_protected` (`pvp.opponent_gone`): practice, no loot, no honor, as for a protected defender.

## Exploit audit 2026-12-20, risks follow-up (2026-12-21; additive: new message codes and one route rate rule, no protocol bump)

Tests: `tests/backend/server/exploits-2026-12-20-risks.test.ts`, and the "Risk" blocks in the pvp, social and purchases files of the same date; `tests/backend/server/links.test.ts`; `tests/gameplay/social/chat-contacts.test.ts`.

- **Shields (R-A).** A raid by an attacker who already raided this defender since the UTC day began gives the defender no new shield (it still pays loot under the pair cap and moves honor and ratings as before).
- **Alliance War pairing (R-C).** An opponent met in the last three wars (`REMATCH_WEEKS`) is drawn only when no other active Alliance in range is free; before a generated opponent, as before.
- **Alliance list.** `GET /v1/groves?q=` has the route rule `groveList` (60 a minute per player by default, `RATE_LIMITS` overrides it); above it `429 rate_limited` (`rate.other`). The game's own poll uses 15 a minute.
- **Sign-in notices.** `POST /v1/links` that adds a sign-in writes an `account` notice `account.signin_linked` `{ provider }`; `DELETE /v1/links/:provider` that removes one writes `account.signin_unlinked` `{ provider }` (`provider` is the service's own name: Apple, Google, Game Center, Play Games). Linking the same sign-in again, or unlinking one that is not there, writes nothing.
- **Purchases for several units (N4).** A Google or App Store transaction whose `quantity` is above 1 (Apple's is now read from the signed transaction) answers `409 conflict` `purchase.needs_support` and is held for staff (`tk_refused_total{reason="multi_quantity"}`), as an EXP-23 hold. It used to be credited as one unit.
- **Server randomness.** Friend codes, generated names and match draws come from the system's secure generator (`secureRandom`), not `Math.random`. Codes keep their format.
- **Chat.** The contact filter also replaces messages with an app's short name and a handle (`snap: name`, `tg name_09`, `add me on snap`, "the bird app"); a short name alone, in ordinary talk, passes.

## SIM_RULES 11 and the first live content (written 2026-11-25 as rules 10, merged as rules 11 on 2026-12-06, additive, no protocol bump)

- **Battle rules 11.** Rules 10 (wreck chains) is archived in `server/rules/v10` (`npm run rules:snapshot` before the bump; fixture `tests/backend/fixtures/rules/v11.json`). Records carry their rules; replays of other rules show as unavailable. Deploy the server before the game.
- **Hero choice (`chooseHero { hero: string | null }`).** New player command in `PLAYER_COMMANDS` (the server's copy of a held village must know the chosen hero; `sim/heroes.ts` `heroFor`). It needs `features.heroChoice` (now in the shipped data), a built Hero Hall (`hero_shrine`) and the hero's Keep; `null` lets the Keep choose. A server without it refuses the command as unknown: deploy the server first.
- **Reported heroes (`checkArmy`).** `BattleReport.hero` may name any live hero the attacker's Keep (plus one, the existing slack) has unlocked, at no more than its level at that Keep (`heroLevelAllowed`): the Shadow Captain, the Iron Matriarch (Keep 9) or the Sky Admiral (Keep 11). Like warriors, this is a legality check, not an inventory: the server does not know whether a device village built a Hero Hall. Anything else is `400 army.bad_hero` as before.
- **New building types in bases.** `steam_vent`, `lightning_rod_pagoda`, `mirror_screen` and `hero_shrine` are live (`buildings.json`, `hall.json` limits), so `validateBase` accepts them at the counts and levels the Keep allows; an older server refuses a base holding one (`unknown building`).

## Server-owned village (beta)

| | request | response |
|---|---|---|
| `GET /v1/village` | | `VillageResponse` `{ file, revision, seq, at, stateHash }`, or `404 no_village` |
| `POST /v1/village` | `{}` | `VillageResponse` (a new village; the one already there if any) |
| `POST /v1/village/import` | `{ file }` (a save file) | `VillageResponse` (this device's village; paid value the server could not confirm held back, reported as `importHeld: { jade, premium, purchases }`), `409 conflict` if one is already there, `400 bad_request` naming what its Keep could not hold or that it was played in the testing sandbox |
| `POST /v1/village/commands` | `CommandBatch` `{ stateHash, commands: [{ seq, t, command }], device? }` | `CommandBatchResponse` `{ ackSeq, revision, stateHash, results: [{ seq, ok, error?, type?, at? }], corrections? }` |
| `GET /v1/village/ledger?limit=` | | `{ entries: [{ at, resource, delta, balance, reason }] }` (newest first) |

- `file` is a save file (`src/gameplay/sim/save.ts`); `stateHash` is `economyHash` (`src/gameplay/sim/serverEconomy.ts`): a 64-bit FNV-1a of the canonical JSON of the economy (resources, buildings, next id, army, training, research, Lodge). Anything else in the village is the device's business.
- **Commands** are the game's own `Command`s, numbered by the game from 1 and timed by its clock. Only `PLAYER_COMMANDS` are accepted; results the server makes itself (`battleEnd`, `settleOnlineAttack`, `applyDefense`, donations, war chests, honor) are refused with `NOT_ALLOWED`. A batch holds at most 200 commands and 3 battle replays (`trialEnd`, `abandonBattle`); 30 batches a minute; at most 6 battle commands a minute per player across batches (and instances, through the shared limiter): more are refused with `TOO_MANY_BATTLES`. A command larger than 8 KB (battle commands: 192 KB) is refused with `TOO_LARGE`.
- **Time:** a command counts at the time it says, but never before the village's last change, never more than 12 hours before the server's clock (`MAX_BACKDATE_MS`), and never more than 2 minutes past it (later times count as the server's now). So a fast clock cannot finish timers early, and a backdated command cannot replay days of collector output or finish an upgrade the moment it starts. Offline play older than 12 hours is applied at that bound and the game takes the correction.
- **Battles held back, not refused (2026-11-24, additive, F1):** a game that sends `holdBattles: true` with a batch gets a battle command over the battle budget (6 a minute, or the 3-a-batch cap) held back instead of refused: the batch stops at it, it and every later command in the batch are left out of `results` and `ackSeq`, and the answer carries `held: { seq, error: 'TOO_MANY_BATTLES', retryAfterMs }`. The game keeps them queued and sends them again after `retryAfterMs` (0 for the per-batch cap: the next batch may carry it at once; `VillageSync` waits at most 2 minutes). Without the flag (older games) the battle is refused and acknowledged as before; older servers ignore the flag, so the game behaves as before against them (deploy the server first).
- **Refused commands named (2026-11-14, additive, GLOBAL-009):** a refused result also carries `type` (the command's type, at most 40 characters) and `at` (the server time it was judged at), so a game can list which actions were refused and why (`error`: a sim error code, `NOT_ALLOWED`, `TOO_LARGE`, `TOO_MANY_BATTLES`). The game keeps the last 20 (`VillageSync.refusedLog`, `Connection.refusedActions`) and lists them in News; it takes the subject (building, warrior) from its own queued command and falls back to `type`. Older servers leave both out; older games ignore them.
- **Idempotent:** numbers the server already applied are skipped; `ackSeq` is the last number processed (applied or refused). Refused commands change nothing; the server logs only their type and error, never their body, and a batch in which nothing applied only records its numbers (the village and its raid base are not rewritten; `revision` still goes up by one).
- **Several devices (worldwide audit GLOBAL-009):** a batch with `device` (the sending queue's random id) is numbered by that device: the server remembers the last number per device (`villages.device_seqs`, up to 16 devices), skips numbers it already processed for that device and answers `ackSeq` in them. Two devices' "command 1" are two commands; the other device gets the result as a correction and replays its queue on top. A batch without `device` (older games) uses the village's single counter, as before, until a device-numbered queue has written to the village: from then on a batch without `device` gets `426 version_mismatch` ("update the game"), because its numbers cannot be told apart and would be acknowledged and dropped. A new queue (new village, new device, reset) takes a new id.
- **Moving a village (GLOBAL-002):** a village marked `flags.sandbox` (save v14: played in the testing sandbox) is refused. Jade above `freeJadeAllowance(keep)` (2,000 + 1,000 per Keep above 1) plus the Jade of purchases this server credited to this player, a premium Season Scroll without a credited Scroll purchase this season, and purchase records the server never credited are held back (`import_holds`, migration 0020) and reported in `importHeld`; the game then adopts the server's village and keeps its own as a backup. Staff return what support confirms with the admin give/take.
- **Corrections:** when the game's `stateHash` (its economy right after its last command in the batch) differs from the server's, the answer includes `corrections: { economy, at }`. The game puts that economy in place and replays the commands it queued after the batch.
- **Ledger:** every change to a server-held resource, with the balance after it and a reason (`command:<type>`, `attack:loot`, `defense:loss`, `donation:sent`, `purchase:apple`, `refund:google`, …). Append-only.
- While a village lives on the server, its raid base (`PUT /v1/base`) is built from it; an upload is ignored.
- **Attacks and gifts use the server-held village** (one transaction with the result): an attack report spends the troops that fought from it and banks the loot (refused with `400 bad_request` if the village does not have those warriors; the ticket stays unused), a defender's server-held village loses what was taken, Alliance War attacks spend troops, war chests go in with the first claim, and donations come out of the donor's server-held army and go into the receiver's Lodge. The game applies the same results to its own copy (as it does today), so its economy hash keeps matching.
- During the transition, a server-held attacker can still raid a village that lives on a device: that loot comes from an uploaded base (capped as always) and the ledger marks it `attack:loot:uploaded-base`.

## Trust

The server is the authority for:

- who exists, and their trophies and shields;
- matchmaking;
- every battle result, because it replays each one;
- Groves, chat, requests and donations;
- Grove Raid pairing, scoring and claims.

The village economy (resources, buildings, timers, the trained army and research) still lives on each device. So the server checks legality, not ownership:

- an uploaded base must be one the Keep allows (counts, levels, shape, loot holders), but the server does not know the player paid for it;
- an attack's army must be trainable and fit at the attacker's Keep, but the server does not keep an inventory or research ledger, so it cannot tell whether those exact troops were trained;
- that a donor really had the troops they donated.

The client side keeps its own guards: time-skip tools and the instant test store exist only in a separate sandbox save that never goes online (`?sandbox`), and online loot is banked only from the server's answers.

**Beast Mode SEC-01:** with `REQUIRE_SERVER_VILLAGE=1` the trusted-local rules above no longer reach ranked play: only server-held villages take part (see "Beast Mode 2026-11-21").

**Server-owned village (beta):** a player can move to a village the server keeps (see "Server-owned village"). For them, the server holds inventory, research and timers, replays every action, and consumes troops and banks loot in the same transaction as each attack; the game is corrected whenever it disagrees. Everyone else stays trusted-local as described above. Making it the rule (and moving existing villages, step 25) is the protocol 7 plan in `docs/backend/PVP_ROADMAP.md`.
