# A-rules10: audit of 7f9b20b..d4ba626 (wreck chains, SIM_RULES 9 -> 10)

Status: COMPLETE (2026-12-06). Read-only; repo untouched by this audit (my scratch test `tests/_scratch/chain-pay.test.ts` was run and deleted; `tests/_scratch/redteam-save.test.ts` and `docs/audit/release-2026-12-06/` seen in `git status` belong to other processes).

Verdict: the rules-10 change is mechanically sound. Determinism, the v9 archive, server-owned pay and the version guard all hold. No BLOCKER and no exploit found. What is wrong is process and honesty at the edges: an unaccepted balance gate was switched off (and one more assertion than the commit admits), there is no closure record, no server-path test, and the "chain carried N% more" line can be false.

Targeted runs (all green): `tests/gameplay/battle/chain.test.ts`, `tests/presentation/render/chain.test.ts`, `tests/gameplay/battle/rules-version.test.ts`, `tests/architecture/status.test.ts`, `tests/backend/server/rules-archive.test.ts`, `tests/backend/server/rules-versions.test.ts` (6 files, 22 tests). `node tools/release/check-version.mjs` -> `Versions ok: 0.2.0 (save 24, rules 10, protocol 11, migrations 49)`, exit 0. Not run: full suite, slow campaigns, Postgres/Redis suites.

---

## Findings

### R10-1 — HIGH (process) — source-confirmed — A release gate was disabled without owner acceptance, and the Wilson bound was dropped silently
- Evidence: `tests/gameplay/balance/campaign-gates.test.ts:146-151` adds `if (id === 'casual' && keep === 4) continue;` which skips all three assertions for casual Keep 4 (stars >= 0.9, won >= 0.55, Wilson 90% lower bound >= 0.5). `:159-163` replaces them with `it.fails('KNOWN GAP (rules 10, not owner-accepted): casual Keep 4 at >= 0.9 stars and >= 55% won (measured 0.88 and 54%, 8 seeds)')`, which only names stars and won.
- Measured (docs/game-theory/campaign.json, casual, keep 4): raids 41, stars 0.878, won 0.537. The Wilson lower bound computed with the test's own formula is **0.410** (gate 0.5). That third failure is not mentioned in the test title, the commit message of 89073bb or `docs/game-theory/REQUESTS.md:7`. Rules 9 read 1.18 stars / 68%.
- The same commit correctly removed the old casual_explorer exemption (its bound now passes, 0.53).
- The uncommitted 24-seed comparison (1.03/61% with bonus vs 1.12/66% without) is the only evidence that this is noise; it is not reproducible from the repo, and it still shows the bonus variant lower in both metrics.
- Why it matters: CLAUDE.md/AGENTS.md process rule (gates are not loosened without evidence and an owner decision); the entry itself says "NOT yet accepted by the owner". GT-02 is the early-retention gate for the worldwide casual target.
- Fix: owner decides (a)/(b)/(c) in `docs/game-theory/REQUESTS.md:7`. Until then, make the it.fails carry all three assertions (including the Wilson bound, with 0.41 in the title), and commit the 24-seed evidence (or raise the release run's seed count so 41-raid cells stop deciding gates). If the owner picks (c), `raids.json chain.steps` changes need a re-run of the campaign (data is replayed by the server).
- Test: `campaign-gates.test.ts` with the `continue` removed passes, or the it.fails states all three measured values and an owner-acceptance date.
- Done when: no "not owner-accepted" it.fails remains in the gate file, and the casual Keep 4 Wilson bound is either met or explicitly accepted.

### R10-2 — MEDIUM (process) — source-confirmed — No closure record or ledger row for the rules-10 change
- Evidence: `grep -i "rules 10|wreck chain|2026-12-0"` over `docs/store/WORLDWIDE_AUDIT.md`, `docs/audit/bulletproof-2026-11-21/PROGRESS.md`, `docs/PROTOCOL.md`, `docs/SHIPPING.md` finds only an unrelated older line (`WORLDWIDE_AUDIT.md:1241`, a planned "Rules 10 counters" item). Updated: `docs/DECISIONS.md:87`, `src/gameplay/CLAUDE.md:44-47`, `src/presentation/CLAUDE.md`, `docs/backend/REQUESTS.md:88-89`, `docs/game-theory/REQUESTS.md:7`, `docs/STATUS.md` (status test green).
- `docs/PROTOCOL.md` was not touched: `AttackResponse.result` (and stored attack/defense records) now carries optional `bestChain`. Additive, no schema strips it (no Fastify response schema on the result), but the protocol doc and contract tests do not mention it.
- Fix: add a closure record (fixing commits 4722ca7, 8ccee33, dbc56f3; verification; limits: Postgres/Redis suites not run, server not deployed, gate gap open) and one line in PROTOCOL.md for `result.bestChain` (rules >= 10, optional, server-computed).
- Done when: closure record exists and PROTOCOL.md names the field.

### R10-3 — MEDIUM — reproduced (sim) / source-confirmed (display) — "Chain ×N: 6% more loot carried" is shown when the chain carried nothing
- Evidence: `src/app.ts:564-565` passes `chainBonus` whenever `chainMult > 1` and the record's pre-cap `carry <= carryCap`; `src/presentation/ui/battleHud.ts:877-881` shows `result.chainBonus` when `carried` (any banked amount > 0, league bonus included) and not pending/stake-missed. Neither looks at what the chain actually added.
- Reproduced with a scratch test on `settleOnlineAttack` (same `bankRaidLoot` as offline `battleEnd`):
  - Plain raid: banked 1000/400 without a chain, 1060/424 with bestChain 8 (correct).
  - Stake 3 reached + "Bold words" contract + a 0.15 event day (day 1774051200000): carry 2.0125 vs 2.13325 (both under cap 2.2), but `cappedCarry` (`src/gameplay/sim/carry.ts:159-164`) shrinks the event bonus to fit the cap: event dew 74 -> 26, total dew 878 vs 879. The chain added 1 dew of 879; the screen would say "6% more".
  - Same run: acorns hit the 3000 storage cap in both variants (1800 banked each). With full storage the chain adds nothing at all and the line is still shown. This is the common case, not the corner.
- Why it matters: the honesty invariant ("a chest only shows what it gave"; DECISIONS.md:87 promises the line "only when the raid really carried more").
- Fix: compute the claim from amounts, not multipliers: have `bankRaidLoot` return (or app.ts recompute) the banked total with and without the chain factor and show the line only when it differs, ideally with the real amount; otherwise fall back to the neutral "Best chain: ×N".
- Test: HUD test with (a) storage full, (b) the cap/event corner: expects `data-id="best-chain"`, not `chain-bonus`.
- Done when: both cases show the neutral line.

### R10-4 — MEDIUM — source-confirmed — No test covers chain pay on the server/settlement path, and no presentation test covers the new result lines
- Evidence: `grep -rl "bestChain|chainMultiplier"` over `tests/` returns only `tests/gameplay/battle/{chain,aura-cache,hero}.test.ts`. Nothing under `tests/backend/`. `chain.test.ts` tests `chainMultiplier`/`raidCarry` as pure functions and the sim counter; it never runs `battleEnd`, `settleOnlineAttack`, `bankRaidLoot` or `reportAttack`. `tests/backend/fixtures/rules/v10.json` pins hash/stars/destruction only (`server/rules/fixture.ts:73`), and the state hash excludes the chain by design, so the v10 fixture cannot detect a chain regression. No test references `chain-bonus`, `best-chain`, `result-verdict`, `rival-taunt` or `chain.tier*`.
- Fix/tests: (1) a village test: `battleEnd` (no ticket) and `settleOnlineAttack` bank `floor(loot x 1.06)` for bestChain 8, nothing extra on a missed stake, never above `carryCap`; (2) a server test (`tests/backend/server`): a rules-10 `POST /v1/attacks` returns `result.bestChain` from the re-simulation and a server-held village banks with it, while a submitted `clientHash`/any client number cannot change it; a rules-9 ticket (v9 engine) returns no `bestChain` and banks plain; `uploadedBaseResult`/`pairCapped` keep the field; (3) add `bestChain` to the rules fixture for rules >= 10; (4) HUD tests per R10-3.
- Done when: those tests exist and are in `npm test` (server ones under the Postgres/in-memory store already used by `rules-versions.test.ts`).

### R10-5 — LOW — source-confirmed — The verdict line contradicts the outcome in Trials and missed stakes
- Evidence: `battleHud.ts:863` prints `result.verdict{stars}` for every live result. `trials.json:12` `starsToClear: 2`, so a 1-star Trial shows "In and out. Job done." (`locales/en/ui.json`, `result.verdict1`) next to "Not cleared, you need 2 stars" (`src/app.ts:539`). A declared 3-star stake that ends at 2 stars shows "Hard hit. They felt that one." while the raid carries nothing.
- Fix: pick the verdict from the outcome (cleared / stake met / won), or hide it when `deps.trial && !cleared` or `stakeMissed`. Test: HUD test for both cases.

### R10-6 — LOW — source-confirmed — Hard-coded typography outside the catalog
- `src/presentation/render/BattleScene.ts:1034`: the stamp is `` `×${fmtNumber(n)}` `` (the "×" and its side are fixed in code; the result strings carry "×{n}" in the catalog, so the two can disagree in RTL or in languages that write "N連鎖").
- `src/presentation/ui/styles.css` `.rival-taunt::before/::after { content: '\201C' / '\201D' }`: English curly quotes for all 50 languages (ja/zh use 「」, fr/ru « », de „ “, ar differs). Use `quotes: auto` with `open-quote`/`close-quote`, or put the quotes in the string.
- Fix: a `chain.count` key ("×{n}") and CSS `open-quote`. Done when no literal remains.

### R10-7 — LOW (risk, not a defect today) — `bestChain` is persisted in saves without a SAVE_VERSION bump
- `BattleRecord.result.bestChain` lands in `battleLog`/`defenseLog` (`src/gameplay/sim/village.ts:2159`, `:2242`) and on the server's attack rows. `SAVE_VERSION` stays 24. The field is optional, read with `?? 0`, and older builds ignore it (their replay gate already refuses `rules: 10`), so nothing breaks; no "best chain" stat is stored on `VillageState`/`stats`. Strictly read, the invariant says "bump for every state change"; precedent (`carry`, `contract`, `masteryXp` on records) suggests optional record fields are tolerated. Record the decision in the closure record rather than bump.

### R10-8 — LOW (risk) — Chain bonus is minted on top of the per-pair daily cap
- `server/core/pvp.ts:897-903` caps `paid.loot` (pair cap `pairDailyLootShare`, uploaded-base cap) on the plain loot; the attacker then banks `paid.loot x carry` in `settleOnlineAttack` (`village.ts:2236-2239`). So the chain adds up to 6% above the pair cap and is not taken from the defender (the defender loses plain `paid.loot`). This is exactly how diversity/stake/contract already behave and is bounded by `carryCap` 2.2, so it is not a new hole; the pair-cap accounting (`todayFromMe ... a.result.loot`) counts plain loot consistently. Noted so the closure record says so explicitly.

---

## Verified sound

1. **Determinism.** `noteWreck` (`src/gameplay/sim/battle/battle.ts:356-363`) is integer add/compare only; called once per countable building at the single place buildings die (`damageBuilding`, `:374-377`), so ordering is the sim's existing order. No `Math.random`, `Date.now`, `Math.pow` or `**` in `battle.ts`/`carry.ts` code. `chain/chainTick/bestChain` are never read by combat and are not in `stateHash`; the aura pin `7b32daf5ecedecb2` holds with `bestChain` removed (`tests/gameplay/battle/aura-cache.test.ts:45-53`), and `chain.test.ts` shows results equal with `battle.chain` removed. `chainMultiplier` (`carry.ts:133-137`) is a max over data steps.
2. **No presentation leak.** `BattleScene.wreckChain` (`:1009-1053`) only reads `session.sim.chain`; shake, slow motion (`slowUntil`), sparks, stamp and sound never write to the sim. Traps return before the chain code (`BattleScene.ts:1161-1164`), walls are excluded (`:1187`), matching the sim's countable rule.
3. **Rules archive.** `git diff 7f9b20b:src/gameplay/sim HEAD:server/rules/v9/sim` and the same for `data` are both empty: v9 is byte-identical to the last rules-9 tree. The snapshot commit (4722ca7) precedes the bump (8ccee33); v9 has not been edited since. `server/rules/archive.ts:19,29` and `server/rules/manifest.json:8` list v9; `rules-archive.test.ts` green. v9 `SIM_RULES = 9`, no chain in v9 `battle.ts`/`carry.ts`.
4. **Server owns chain pay.** `reportAttack` re-simulates (`server/core/pvp.ts:820`) and passes its own `result` as `known` to `battleEnd` and as `result` to `settleOnlineAttack` (`:908-911`); `battleEnd`/`settleOnlineAttack` are not in `PLAYER_COMMANDS` (`src/gameplay/sim/serverEconomy.ts:93-`), so a client cannot submit a chain count or a carry. The client settles from the server's response (`src/backend/net/connection.ts:1539`). `uploadedBaseResult` and `pairCapped` spread the result, keeping `bestChain` (`pvp.ts:266,279`). A rules-9 ticket runs the v9 engine, whose result has no `bestChain`, so both sides bank without the share (multiplier 1). Device-held villages remain client-trusted for offline raids exactly as before (not new).
5. **Caps.** The chain is inside `raidCarry`, so `cappedCarry` (`carryCap` 2.2), storage capacity (`addCapped`) and a missed stake (carry 0; `chain.test.ts` last case) all apply. The stake EV argument is unchanged: the chain multiplies the declared and undeclared branches equally. Trials, wars, duels, bounties and rematches do not call `raidCarry`.
6. **Release guard.** `tools/release/last-release.json` baseline: version 0.1.0, rules 8; package.json 0.2.0; guard passes. `docs/STATUS.md` says rules 10, archives v9..v3; status test green.
7. **i18n.** `chain.tier1-4`, `result.verdict0-3`, `result.chainBonus`, `result.bestChain` are in `locales/en/ui.json:379-389` and go through `t()`; three `names.rivalClans.*.taunt` strings are in `locales/en/data.json` and `tools/i18n/lib.mjs:35` extracts `taunt`. All 49 other locales have all 13 keys with a translation different from the English (script check: 0 missing). No plurals needed ("×{n}", "{pct}"); no player names are interpolated in shouts, verdicts or taunts.
8. **Honesty/minors.** Taunts render inside the scout drawer of bases that already carry the `kind.rival` "Computer rival" label (`battleHud.ts:242`, `:455`); they are fixed fiction per clan, never link to the Store, and nothing in this delta adds an offer, price or purchase prompt. Chain loot is never sold.
9. **Motion/flash.** Shake and slow motion are skipped under `calmEffects()` (OS reduced motion or the player's "Reduce screen shake and flashes" switch); sparks and the punch-in tween are skipped under `reducedMotion()`; one stamp at a time; no full-screen flash; peak shake 0.0035 x 2.6 x 2 = 0.018 for 320 ms. Sound is rate-limited to one sting per 70 ms and respects the sfx setting.
10. **Save.** `SAVE_VERSION` 24 unchanged; no new `VillageState` or stats field (see R10-7 for the record field).

## Not verified (limits)
- Postgres/Redis server suites, the full `npm test`, `npm run test:slow`, and the campaigns were not run (out of scope/budget).
- Whether the rules-10 server is deployed before the game (owner step; `docs/backend/REQUESTS.md:89` says open).
- Low-end-device cost of the stamp (two Phaser Text objects created per wreck from the second on; text creation is not cheap on cheap Android). Not measured: risk only.
- The 24-seed casual comparison quoted in the gate comment is not in the repo and was not re-run.
