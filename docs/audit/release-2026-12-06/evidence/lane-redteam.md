# C — Red-team pass (HEAD d4ba626, 2026-12-06)

Status: COMPLETE. Scratch tests deleted from the repo; `git status --short` clean. Repro copies:
`/tmp/claude-0/s/440136389466/scratchpad/reports/repro/redteam-*.test.ts` (copy into `tests/_scratch/` to run; imports are relative to that folder).

Verdict: no economy exploit found (no free resources, no duplicated reward, no refund above cost). Two server
storage-abuse defects (one MEDIUM-HIGH, one LOW-MEDIUM) and three LOW robustness items. Nothing regressed.

## 1. Regression check of the 14 exploit fixes (2026-11-20)

Ran `tests/gameplay/economy/exploit-audit-2026-11-20.test.ts` + `tests/backend/server/exploit-audit-2026-11-20.test.ts`: 18/18 pass.

| # | Exploit | Guard today | Regression test |
|---|---|---|---|
| 1 | claimTier track name | `claimTier`, village.ts:1523 | economy test :30 |
| 2 | startDamage in bountyEnd/rematchEnd | `sanitizeBattleSetup` whitelist, village.ts:1984 (dropped); trial refuses :2298 | economy :85 |
| 3 | forged setup.hero | `sanitizeBattleSetup` :1990 + `checkBattleSetup` :2023 | economy :50, :58 |
| 4 | backdated rec.at | `battleStartedAt` :1913, `withBattleStart` :1925, `battleBegan` :2338 | economy :124, :140 |
| 5 | missing infiltration flag | `infiltration: true` forced :1986 | economy :97 |
| 6 | topUp ignoring pay | `topUpTarget` :1122/:1126 | economy :152 |
| 7 | planted-base loot | `uploadedBaseResult`, pvp.ts ~:893 | server :42, :52 |
| 8 | device-village donations | server test passes | server :75 |
| 9 | top-up/train/cancel Provisions | `noteTopUp` :1181 | economy :179 |
| 10 | Gang War chest without attacks | gangWars.ts:424-429 (`chestMinAttacks`) | gang-wars.test.ts:131, :153 |
| 11 | parallel attack-limit race | server test passes | server :90 |
| 12 | several opponents per scout | server test passes | server :107 |
| 13 | abandon without penalty | `abandonBattle` builds setup from the village, village.ts:900-938 | economy :196 |
| 14 | setProfile under18 non-boolean | village.ts:795 + server/core/village.ts:226 | economy :214 |

All 14 hold and all 14 have a test. (#8, #11, #12: confirmed by the passing test, guard line not re-read.)

## 2. Findings

### RT-2 — MEDIUM-HIGH — REPRODUCED — accepted commands are logged with their whole body, junk included
- Repro: `repro/redteam-commandlog.test.ts` (in-process server, memory repo).
- Where: `server/core/village.ts` `commit()` line ~340: `log.push({ ..., command: replayed.get(o.seq) ?? c.command, ok: true })`; written to `command_log.command` in `server/stores/pg/villages.ts:78` and `:109` (pg insert source-confirmed, not run against Postgres). Limits involved: `MAX_COMMAND_BYTES` 8 KB (:54), `BODY_LIMITS.battle` 256 KB (rateLimit.ts:241), `commands` rule 30 req/min (rateLimit.ts:90), log retention 30 days (`REPLAY_RETENTION_MS`, retention.ts:51).
- What: the 2026-11 re-audit stopped *refused* commands from storing their body. An *accepted* command still stores everything the client sent, including fields the simulation never reads. `{ type: 'scout', paid: false, junk: '<8 KB>' }` always succeeds once an opponent is scouted and changes nothing.
- Measured: 31 such commands per request, 93 of 93 accepted, 746,883 bytes stored for 3 requests = 249 KB per request. At 30 req/min that is 7.1 MB/min, about 10 GB/day per account, up to ~300 GB per account before the 30-day prune (uncompressed; random junk barely compresses). Any registered account with a server-held village can do it; no cost, no rate-limit hit.
- Fix: store a canonical command, not the client's object. Either (a) per-type whitelist of known fields before logging/replaying (`pickCommand(type, raw)`), or (b) cheaper stop-gap: log `{ type }` only when the command changed nothing (`economyHash` and file unchanged), and cap logged body size (e.g. 1 KB for non-battle commands, deployments-only for battle ones). (a) also closes RT-1.
- Regression test: send 31 padded `scout` commands; assert the summed `JSON.stringify(row.command)` from `repo.commandsOf` is under ~31 × 200 bytes, on memory and Postgres storage.
- Done when: an accepted command's stored body contains only fields its type defines; the test above passes on both repos.
- Don't break: the log must still replay (`openDailyChest` keeps the server-drawn `entropy`; `abandonBattle` keeps the ticket-stripped record; battle commands keep setup/deployments/endTick); refused commands stay `{ type }` only; `MAX_LOGGED_TYPE`.

### RT-1 — LOW-MEDIUM — REPRODUCED — battle-end commands copy unknown client fields into the saved battle record
- Repro: `repro/redteam-pending.test.ts` (first test; its last `expect` fails on purpose-written wrong assumption — the log is capped at 10, see below).
- Where: `trialEnd` village.ts:2331, `bountyEnd` :2390, `rematchEnd` :2421, `drillEnd` :2456 — each builds the record as `{ ...rec, setup, ... }`. All four are in `PLAYER_COMMANDS`.
- What: any extra field on `record` lands in `battleLog` and in the server's village file: a 180 KB `junk` string, `settlement: 'pending'`, a made-up `ticket`. `trialEnd` with an empty army costs nothing and always succeeds.
- Measured: 60 of 60 accepted through `replayVillage`; village file 3,597 bytes -> 1,859,244 bytes (10 records x ~186 KB; `trimLog` does cap the log at `battle.maxReplays` = 10, so it is bounded). Resources and army unchanged — no economy gain. Side effects: every later batch deserializes/serializes ~1.9 MB; the 10 planted "pending" records displace the player's real replays; a planted record carrying the player's real open ticket id makes the server's own `battleEnd` fail (`ALREADY_CLAIMED`, 400, transaction rolled back) — self-harm only. I traced `settleOnlineAttack`: it cannot bank loot on a planted record because the preceding `battleEnd` refusal aborts the transaction.
- Fix: build records from a whitelist: `{ at, opponentName (sliced), setup, deployments, endTick }` plus what the command sets. Never spread `rec`. Same in `battleEnd`/`groveBattleEnd`/`logWarAttack` for consistency.
- Regression test: `trialEnd` with `record: { ..., settlement: 'pending', ticket: 'x', junk: 'y' }` -> the logged record has none of the three and `settlement` is undefined.
- Done when: no battle-end path spreads the client record; the test passes.
- Don't break: replays of existing log entries (old records keep their fields); the device's online `battleEnd` still carries `ticket` and `stake` (set explicitly); SIM_RULES unaffected (no combat change, no bump needed).

### RT-3 — LOW — REPRODUCED — prototype-named ids pass `data.troops[x]` existence checks
- Repro: `repro/redteam-fuzz.test.ts`, `repro/redteam-pending.test.ts` (second test).
- Where: `trainQuoteOn` village.ts:1582, `dismiss` :1728, `researchStartQuoteOn`, `checkBattleSetup` :2009, `deployedTroops` :2470 (and `data.buildings[type]` lookups of the same shape).
- What: `troop: 'constructor' | '__proto__' | 'toString' | 'hasOwnProperty'` is truthy on a plain object, so the "unknown warrior" check passes and the code throws a TypeError a few lines later (train, dismiss, research, topUp->train). In a battle setup, `army: { constructor: 50 }` passes `checkBattleSetup` outright (comparison against a function is NaN -> false); the battle then deploys nothing (0 stars, nothing spent).
- Impact: none on the economy. The server catches the throw (`villageReplay.ts:99-103`, `INVALID_BATTLE`); on a device it is an uncaught exception from a modified client only. Other missing shape checks that also only throw: `record: null/undefined` in trialEnd/abandonBattle/bountyEnd/rematchEnd/drillEnd (81 throwing inputs in the fuzz, all of this kind).
- Fix: one helper `known(map, id)` = `typeof id === 'string' && Object.hasOwn(map, id)` used at the command boundary; `if (!rec || typeof rec !== 'object') return fail('INVALID_BATTLE', ...)` at the top of the five battle commands.
- Regression test: the fuzz file's loop, asserting no throw and `ok: false`.
- Done when: fuzz reports 0 throws. Don't break: error codes the UI already maps (`NOT_FOUND`, `INVALID_BATTLE`).

### RT-4 — LOW — REPRODUCED — save loader: TypeErrors instead of "damaged", no upper bounds, quadratic queue
- Repro: `repro/redteam-save.test.ts` (55 hostile mutations; set `RT_SKIP="training 1e5 items"` or it runs for minutes), `repro/redteam-topup-dismiss.test.ts` (queue timing).
- Where: `deserialize` / `validateVillage` / `repairFields`, src/gameplay/sim/save.ts:308-521.
- What (device saves and pasted export codes only; the server import has its own caps — `IMPORT_MAX_LIST` 2,000, `IMPORT_MAX_JADE`, queue checks):
  - `village: null`, a `null` entry in `training`, and a building whose type is `'constructor'` throw a raw `TypeError`, not the `Save data is damaged` error. Still an exception, so the caller's catch sees it, but the message is not the designed one.
  - Resources of `1e308` (and `-1e308`), `trophies: 1e308`, `shieldUntil: 1e308`, fractional resources (`0.1`) load unchanged. Non-finite values are repaired to 0 (good); finite-but-absurd ones are not, and `1e308 + 1e308` overflows to Infinity on the next large grant.
  - `version: -1` and `version: 0.5` are accepted and migrated as an old save.
  - Training queue cost is quadratic per command: 2,000 items -> 104 ms per command, 8,000 -> 626 ms, 100,000 -> the tab hangs for minutes (never finished in 50 s).
- Not found: no silent progress loss, no NaN/Infinity produced by the loader itself, newer versions stop with `NewerSaveError`, bad timers/levels/overlaps/duplicate ids/50 Keeps all refused with the designed error.
- Fix: guard shapes before use (object checks, `Object.hasOwn(data.buildings, type)`); clamp resources and trophies to a sane ceiling (e.g. `Number.MAX_SAFE_INTEGER`, integers) in `repairFields`; require an integer version >= 1; refuse a training queue longer than the server's `IMPORT_MAX_LIST`.
- Regression test: the mutation table, asserting each row is either the designed error or a finite, integer state.
- Done when: no raw TypeError, no value above the ceiling after load. Don't break: SAV-03 (one bad field must not replace a village), debt (negative balances from refunds must still load), existing fixtures in `tests/fixtures/saves`.

### RT-5 — RISK (design note, not reproduced) — 12-hour backdating reaches day-indexed claims
- Where: `MAX_BACKDATE_MS` 12 h (server/core/village.ts:45); `openDailyChest`, `claimStipend`, `claimCalendar`, `drillEnd` (pays by `localDayIndex(now)` where `now` is the client-claimed time).
- What: a village untouched since yesterday can date a claim to 23:59 yesterday and then claim today's. One recovered missed day per day index, never two for one day, and only if nothing was sent since. This matches the offline-queue design and "a missed day never wipes"; flagging it so it is a recorded decision rather than an accident. No fix needed unless the owner disagrees.

## 3. Verified sound

- Command boundary fuzz: every one of the 34 `PLAYER_COMMANDS`, each parameter x 27 hostile values (prototype keys, NaN, +-Infinity, 1e308, 2^53, fractions, numeric strings, booleans, arrays, objects), plus nested `topUp.then`. Zero resource gain other than the daily chest, zero non-finite resources, zero states that fail to save or hash differently after a save round trip. Caveat: the fuzz village was Keep 1, so temper/research/bounty/drill paths were mostly gated; those were covered by reading and by the Keep 15 loops below.
- Conservation loops on the Keep 15 fixture (rich and poor in resources): train->cancel, top-up train->cancel (batch and one by one), train->skip->dismiss, top-up->finish->dismiss, research->cancel, top-up research->cancel, upgrade->cancel (Coins and Provisions), top-up upgrade->cancel, place->cancel, temper there and back. No loop ended with more of any resource. Caveat: the fixture's buildings are level 1, so only ~28 of 1,056 generated loops did anything.
- Top-up -> finish -> dismiss: the Jade-bought share is excluded from `armyPaid`; dismiss refunds 50% of the storage-paid share only (5 warriors fully bought -> refund 0; half bought -> 25 of 50).
- Wreck chain loot (rules 10, `git diff 4b79711..HEAD`): `chainMultiplier` only enters `raidCarry`; online raids take `bestChain` from the server's re-simulation; `cappedCarry` (`raids.carryCap`) still bounds the product. No client-supplied chain value reaches a player command.
- `settleOnlineAttack` cannot be steered by a planted record (see RT-1). `claimGangChest`/`claimRaidChest` are idempotent at both the claim table and the sim.
- endTick abuse (1e15, -1, NaN, string, Infinity) and 4,000 deployments with tick 1e9: at most 33 ms.
- Server: every authenticated route passes the per-player `player` limit (240/min) even without a route rule; unique `seq` per batch; refused commands logged by type only; battle commands budgeted; Gang War and Alliance War chest claims run inside a transaction with a first-claim insert. No unauthenticated write found beyond the store/Apple notification webhooks (signature-checked paths, not traced further).
- `setLocalTime`: integer, multiple of 15, bounded, once a week.

## 4. Limits of this pass

- Postgres not used: RT-2 measured on the memory repo; the pg insert is read, not run.
- Server routes were skimmed (rate rules, two claim handlers traced end to end), not exhaustively audited.
- Purchases, receipts, push, friends/squads, duels and the admin API were out of scope.
- No full test suite, lint or build run (by instruction).
