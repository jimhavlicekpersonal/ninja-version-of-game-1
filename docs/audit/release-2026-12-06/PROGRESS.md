# Release audit 2026-12-06: progress ledger

Source: `docs/prompts/RELEASE_AUDIT_2026-12-06.md` (section 11, audited commit `d4ba626`). One row per work item of its index.
`tools/status/open.ts` parses this table into `docs/OPEN.md` (INT-09).

Status values: open, partial, done, blocked-owner, blocked-device, carried. **carried** means the item is tracked row by row in an
older ledger that `docs/OPEN.md` already parses (`docs/audit/bulletproof-2026-11-21/PROGRESS.md`,
`docs/audit/blueprint-2026-11-27/FINDINGS.md`), so it is listed from there and not twice. OWNER, DEVICE and PLAYERS items are never
closed from code.

## Baseline of this pass (2026-12-07, `main` at `c944aada`, container)

- Phase A had already landed before this pass: pull requests 4 and 5 (2026-12-06, branch `claude/upbeat-ride-2i1xxn`) merged
  the five stranded branches; closure record "2026-12-06 integration of the stranded session branches" in
  `docs/store/WORLDWIDE_AUDIT.md`.
- `npm test`: 374 files passed, 3 skipped; 2814 tests passed, 4 expected fails, 25 skipped. GitHub on `c944aada`: "Test, build and
  deploy", "Server release" and the Android workflow all succeeded.
- Not available here: `TEST_DATABASE_URL`, `TEST_REDIS_URL`, devices, store sandboxes, players.

## Items

| ID | Sev | Phase | Kind | Status | Commit | Test | Notes and limits |
|---|---|---|---|---|---|---|---|
| CI-01 | HIGH | A | CODE | done | 27586c5 (merged in e394233f) | tests/presentation/dom/tutorial-timer.dom.test.ts | "Test, build and deploy" and "Server release" green on `main` for the merge `c944aada` (2026-12-06). Five consecutive local runs not repeated here; staging deploy not checked from this container |
| INT-01 | BLOCKER | A | OWNER | blocked-owner | | | The landing order happened in practice (pull requests 4 and 5; D9-D11 answered by the integration, see `docs/DECISIONS.md` "Release audit 2026-12-06"). The owner should confirm D9-D11 in writing; blueprint X-1 closes with that |
| INT-02 | BLOCKER | A | CODE | done | e394233f | blueprint suites (blueprint-fuz, native-shell-blueprint, workflows-blueprint, repo-hygiene, open, tutorial-timer) | Merged 2026-12-06. Migrations 0050 and 0051 not run against Postgres here (CI's Server release did run its Postgres job) |
| INT-03 | BLOCKER | A | CODE-RULES | done | 17593a08, 11781280 | rules-version.test.ts, rules-versions.test.ts (v10 and v11 fixtures), aura-cache.test.ts, relay.test.ts | Rules 10 archived before the merge; branch merged as rules 11; campaign re-run on 8 seeds (0f782860, 3d54d974) |
| INT-04 | HIGH | A | CODE-RULES | done | 80ffe8fd, f268eb06, 67af568f | walls-touching.test.ts (rules-12 pins; a touching ring now delays melee like a ring one tile out, within 10 ticks), rules-version.test.ts, rules-versions.test.ts (v12 fixture), aura-cache.test.ts (unchanged hash), relay.test.ts, campaign-gates.test.ts | 2026-12-07: rules 11 archived (`npm run rules:snapshot`) before the bump; `findPath` takes a wall tile in reach as goal when walls touch the target on every side. Combat fingerprint unchanged (4d4aa48e). Campaign re-run on 8 seeds: only Keep 12/14 defense loot moved (<0.1%); balance suite 141 passed, 6 expected fails as before. Deploy the server before the game (`docs/backend/REQUESTS.md`). Not measured on a phone; `balance:armies` and `test:slow` not re-run in this pass |
| INT-05 | LOW | A | CODE | done | 034a1d80 | tests/presentation/dom/army-jade-strategies.dom.test.ts | Merged in pull request 4. Jade cost only on the buttons; Playwright at 320x568 not re-run here |
| INT-06 | LOW | A | CODE | done | 9b3eb0a0, 09d010d8, f40ba9b6 | tests/architecture/bundle-budget.test.ts (no value import of ./music or ./score in sound.ts; budget <= 666,000), tests/presentation/audio/music.test.ts | 2026-12-07 (f40ba9b6): the music engine (4.99 KB gzip) loads with a dynamic import on the first tap that starts music; first-visit bytes measured 663,814, CRITICAL_BUDGET lowered 672,000 -> 666,000. Still 6,000 above the 660,000 of before the merge (the other merged branches' code). Music start on a phone not checked (DEVICE) |
| INT-07 | MEDIUM | A | DESIGN | done | 6cd5dc0a | tests/presentation/render/rampage.test.ts, tests/presentation/dom/rampage.dom.test.ts | One counter (the chain's); fires, bursts and glow kept. Low-profile frame time not measured |
| INT-08 | MEDIUM | A | CODE | done | a232f8fa | npm run i18n:check (49 of 49 languages at 100%), groveSource.test.ts "API-3", hidden-own-message.test.ts, tutorial-timer.dom.test.ts "RUN-2", courtyard-building.test.ts | 2026-12-07: the API-3 notice (`chat.hiddenOwn`) and the RUN-2 Courtyard line (`tutorial.train.courtyard`) and refusal written in English and machine-translated into the other 49 languages (native review: OWN-26). NAT-2 stays English by design. API-3 and RUN-2 keep their other remainders in the blueprint ledger |
| INT-09 | MEDIUM | A | DOCS | done | 94042867 | tests/architecture/open.test.ts | `docs/OPEN.md` parses this table; carried rows are listed from their own ledger |
| INT-10 | HIGH | A | OWNER | blocked-owner | | | Blueprint REPO-1: a ruleset on `main` (required checks, pull requests). GitHub settings, owner only |
| INT-11 | HIGH | A | OWNER | blocked-owner | | | Blueprint REPO-2 and REPO-12, decision D12 (repository public or private; licence) |
| INT-12 | LOW | A | DOCS | done | f187aba4 | | Table in `docs/DECISIONS.md` "Branch review (INT-12)": 27 branches, all superseded except `claude/festive-hopper-hlr27f` (new Jade feature, owner to decide) and six dependency pull requests. Deleting branches is the owner's |
| R10-1 | HIGH | B | CODE | partial | e6ae0849, 308c1fca | tests/gameplay/balance/campaign-gates.test.ts, tests/architecture/no-gate-exemptions.test.ts | Exemption branch removed; casual Keep 4's three misses are explicit it.fails with measured values; a meta-test refuses the pattern. 24-seed evidence committed (`evidence/casual-24-seeds-rules11.json`: 1.056 stars, 62.0 % won, lower bound 0.541, all pass). Owner decision D13 still open |
| R10-2 | MEDIUM | B | DOCS | done | e6ae0849 | tests/backend/server/chain-pay.test.ts ("an answer without bestChain") | `AttackResponse.result.bestChain` in `docs/PROTOCOL.md`; an answer without it settles with no chain share |
| R10-3 | MEDIUM | B | CODE | done | 987f6f55 | tests/gameplay/sim/chain-gain.test.ts, tests/presentation/dom/result-screen.dom.test.ts | Records keep `chainGain` (banked with the chain minus without it, after the carry cap and storage); the line shows the amount, only above zero; a planted value is dropped |
| R10-4 | MEDIUM | B | CODE | done | e6ae0849 | tests/backend/server/chain-pay.test.ts, tests/backend/server/rules-versions.test.ts | Server-held raid pays the chain of its own re-simulation (a client `bestChain` ignored); removing `chainMultiplier` from `raidCarry` fails the test (checked); v10/v11 fixtures pin `bestChain`. A rules-9 ticket is no longer supported by the server (only 11 and 10), so "rules 9 pays no chain" is not testable |
| R10-5 | LOW | B | CODE | done | 987f6f55 | tests/presentation/dom/result-screen.dom.test.ts | `verdictLine`: no praise on a Trial short of `starsToClear` or a missed stake |
| R10-6 | LOW | B | CODE | done | ca5ec387 | tests/presentation/ui/r10-6-marks.test.ts | `chain.stamp` keyed in 50 languages (all "×{n}" for now); taunt quotes per page language through CSS `quotes`. Not looked at in a browser |
| R10-7 | LOW | B | DOCS | done | e6ae0849 | | `docs/DECISIONS.md`: no save bump for `bestChain`/`chainGain` |
| R10-8 | LOW | B | DOCS | done | e6ae0849 | | `docs/DECISIONS.md`: chain share on top of the pair cap, under `carryCap`. Re-check the stake gate after the next combat change |
| RT-1 | LOW | A | CODE | done | 946770b (merged in e394233f), 50b5acea | tests/gameplay/sim/planted-records.test.ts | Promoted reproducer: log bounded, no planted pending records or junk |
| RT-2 | MEDIUM-HIGH | B | CODE | done | f3fdd3c8 | tests/backend/server/command-log-size.test.ts | Commands replayed and logged with only their type's fields; 100 junk commands store under 20 KB; table held to the Command type; metric `tk_command_log_bytes_total` (no alert rule written yet). Postgres path runs only with TEST_DATABASE_URL |
| RT-3 | LOW | A | CODE | done | f367ac1, 77c7aa3 (merged), 50b5acea | tests/gameplay/sim/command-fuzz.test.ts | Fuzz at Keep 1 and the Keep 8 and Keep 15 fixtures: zero throws, non-finite, unsaveable, gain. The Keep 15 fixture's buildings are level 1 (thin deep state) |
| RT-4 | LOW | B | CODE | done | db0e0c4c | tests/gameplay/sim/save-hostile.test.ts | Version whole 1..SAVE_VERSION; resources and honor bounded (1e12, 1e7: sanity bounds, not storage caps); queue over 2,000 or with junk items is a damaged save; no raw TypeError; no hang |
| RT-5 | LOW | B | OWNER | blocked-owner | | | The 12-hour backdate window is owner decision D1 |
| BP-73 | MEDIUM | A | CODE | carried | e394233f | | The 73 blueprint findings: tracked in `docs/audit/blueprint-2026-11-27/FINDINGS.md` and its closure files |
| BP-partial | MEDIUM | B | CODE | carried | | | API-1, API-3, API-6, RUN-2, A11Y-2 remainders: blueprint ledger |
| P2-12 | HIGH | C | CODE | carried | | | bulletproof ledger |
| OPS-01 | HIGH | C | CODE | carried | | | bulletproof ledger (needs the first tag, OWN-32) |
| SEC-06 | MEDIUM | C | CODE | carried | b22f50d7 | name-skeleton.test.ts | bulletproof ledger (closed there 2026-12-07; the machine-written words need native review, OWN-26) |
| SAV-05 | MEDIUM | C | CODE | carried | d65d81b7 | tests/app/scout-guard.test.ts | bulletproof ledger (closed there 2026-12-07) |
| SAV-06 | MEDIUM | C | CODE | carried | 79951480 | tools/perf/slow-import.ts | bulletproof ledger (closed there 2026-12-07: Keep 15 import at 10 KB/s in 3.8 s gzip, 22.0 s plain; a plain body at 4 KB/s times out) |
| ECO-03 | MEDIUM | C | DESIGN | carried | | | bulletproof ledger |
| GT-11a | MEDIUM | C | CODE | carried | 418381bd, 44eb97b3 | searched-attacker.test.ts (slow), stats-gt11.test.ts | GT-11 in the bulletproof ledger: every formation searched each slow run; the Keep 8 wipe is gone on rules 11 (52%). Telemetry events built 2026-12-07 (44eb97b3); staff report rows and real-player numbers still open |
| STB-06 | MEDIUM | C | CODE | carried | 1216b32a | npm run ui:context | bulletproof ledger (closed there 2026-12-07; SwiftShader, not a phone) |
| STB-07 | MEDIUM | C | CODE | carried | 0adadf96 | thumbnail-blob.dom.test.ts | bulletproof ledger (closed there 2026-12-07; not measured on a phone) |
| STB-08 | LOW | C | CODE | carried | | tools/perf/lowend.mjs | bulletproof ledger (closed there 2026-12-07: FCP 1,396 ms on the 240 kbps profile, under the 5 s line; emulation, not a phone) |
| N24-UX-3 | LOW | A | CODE | carried | | | arrived with INT-03 (e688dbf); bulletproof ledger |
| N24-UX-4 | LOW | C | CODE | carried | | | bulletproof ledger |
| RT-L2 | LOW | C | CODE | open | | | Referral Jade from alt accounts is only delayed 14 days (`server/core/referrals.ts`); pay only for a server-held, progressed village. Not in a parsed ledger before this one. 2026-12-07: not done. The recruit's village is already server-held at Keep 3; adding a raid count would make the shown rule (`growth.invite.rule`, `growth.invite.mine.waiting`: "reaches Keep {keep}") untrue in 50 languages, so it needs new translated text, or a higher `REFERRAL_KEEP` (a growth number: decision) |
| LEDGER-16 | MEDIUM | C | CODE | done | 941beed8 | tests/architecture/open.test.ts (docs/OPEN.md up to date) | 17 rows of `docs/audit/understand-2026-11-16/PROGRESS.md` and 5 review rows (R3-12, R3-15, SCR-02, SCR-05, SCR-09); that ledger is not parsed by `docs/OPEN.md`. 2026-12-08: `tools/status/open.ts` now parses it (items table, and the review table with a new Status column; `skipped` and `done, …` close a row), so its open rows are listed in `docs/OPEN.md` on their own. Revalidated there: P7-19 and R3-ENTRY fixed in 941beed8, P7-18 carried to SAV-11, P7-20 to OPS-01/SAV-08, P7-17 owner. |
| REQ-B | MEDIUM | C | CODE | done | f37abf06, 46d03e8b | tests/backend/server/exploits-2026-11-16.test.ts "REQ-B" (fails before the fix: `BUSY`); tests/backend/server/gauntlet-board.test.ts (memory and Postgres), tests/presentation/dom/gauntlet-board.dom.test.ts | Gauntlet board (P5-02); offline dependent-timer queue drop (`docs/backend/REQUESTS.md`). 2026-12-08: the queue drop is fixed for timers the server holds that end by now (retried at the server-known timer end, never earlier; the clamp test still passes); a dependent command after a first timer that ends after now is still refused. Gauntlet board built in 46d03e8b (`GET /v1/gauntlet/board`, feature `gauntlet-board`, from held villages' `goalEvents`, no migration; full npm test, lint, build, server build and typecheck pass). Limit: device-held villages are not on the board; not checked on a device. |
| REQ-G | LOW | C | DESIGN | open | | | Alliance perks; Ember/Jade league naming; Rally once per battle (`docs/game-theory/REQUESTS.md`) |
| REQ-A | LOW | C | CODE | open | | | Art: squad orders, notification icon, character icon (`docs/art/REQUESTS.md`); art session |
| GT-02 | HIGH | D | DESIGN | carried | | | bulletproof ledger; D13 |
| GT-03 | HIGH | D | DESIGN | carried | | | bulletproof ledger |
| GT-04 | HIGH | A | CODE-RULES | carried | | | fixed on the rules-11 branch (INT-03); bulletproof ledger |
| GT-05 | HIGH | D | DESIGN | carried | | | bulletproof ledger; regular Keep 15 at 1.41 after the integration re-run |
| GT-07 | MEDIUM | A | CODE-RULES | carried | | | fixed with rules 11; bulletproof ledger |
| GT-09 | MEDIUM | D | DESIGN | carried | | | bulletproof ledger |
| GT-11b | MEDIUM | D | CODE-RULES | carried | | | GT-11 in the bulletproof ledger |
| GT-01 | HIGH | E | DESIGN | carried | | | bulletproof ledger; D2 |
| GT-06 | HIGH | E | DESIGN | carried | | | bulletproof ledger; D3 |
| SEC-01 | BLOCKER | E | OWNER | carried | | | bulletproof ledger; D8 |
| SAV-12 | LOW | E | DESIGN | carried | | | bulletproof ledger; D1 |
| STB-12 | MEDIUM | E | OWNER | carried | | | bulletproof ledger; D7 |
| ECO-05 | HIGH | F | DEVICE | carried | | | bulletproof ledger |
| STB-11 | HIGH | F | DEVICE | carried | | | bulletproof ledger |
| SAV-15 | LOW | F | DEVICE | carried | | | bulletproof ledger |
| SAV-16 | LOW | F | DEVICE | carried | | | bulletproof ledger |
| UX-11 | LOW | F | DEVICE | carried | | | bulletproof ledger |
| OWN-01..35 | HIGH | F | OWNER | blocked-owner | | | `docs/store/OWNER_CHECKLIST.md` section 6; none done |
| GLOBAL+R | HIGH | F | OWNER | blocked-owner | | | GLOBAL-001, 006, 007, 008, 015, 017 and R01-R10 in `docs/store/WORLDWIDE_AUDIT.md` |
| D9-D11 | MEDIUM | E | OWNER | blocked-owner | | | Answered in practice by the 2026-12-06 integration; owner to confirm in `docs/DECISIONS.md` |
| D13 | HIGH | E | OWNER | blocked-owner | | | Casual Keep 4 dip: accept (with the 24-seed evidence) or fix; see R10-1 |
| D12 | HIGH | E | OWNER | blocked-owner | | | Repository visibility and licence (INT-11) |
| D1-D8 | HIGH | E | OWNER | blocked-owner | | | BEAST MODE decisions, none recorded in `docs/DECISIONS.md` |
