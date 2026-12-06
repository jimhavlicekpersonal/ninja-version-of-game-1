# Kagemura: Ninja Clans. Release audit and remaining-work order, 2026-12-06

Audited commit: `d4ba626` (`main`, 2026-12-03, also the tip of `claude/kind-bell-bjy8q0`). Written for AI coding agents and for the owner. This Markdown file is the canonical, machine-readable form; the PDF beside it (`docs/audit/release-2026-12-06/RELEASE_AUDIT_2026-12-06.pdf`) is the same text.

Sources read: the Game Release Bulletproofing Checklist (17 sections), the Game Release Bulletproofing Masterclass (the 20 Laws and the Go/No-Go gate), Why Games Fail From Within (failure catalog, 25 rules), the Kagemura Exploit and Strategy Audit of 2026-11-20 (commit `0c5eeb7`), BEAST MODE 2026-11-21 (commit `560ce7a`, 97 work items, 35 owner steps) and page 15 of the earlier Release Bulletproofing Audit. They were checked against the repository's own ledgers, today's code, today's GitHub runs and every remote branch.

## 0. How to use this document

**AI coding agent: paste this into a new session with full repository access.**

```
Read docs/prompts/RELEASE_AUDIT_2026-12-06.md from top to bottom.
You are the INTEGRATION session of AGENTS.md. Work the phases of section 4 in order.
Phase A (integration) comes before any other code change: do not fix on main what a
branch already fixed. One work item per commit, IDs in the commit subject. Revalidate
every finding against current code before changing anything (search by symbol; line
numbers drift). Update the ledger and add a closure record after each phase.
Never close an OWNER, DEVICE or PLAYERS item from code.
```

Every work item uses the same fields so it can be parsed: `### <ID>: title`, then **Severity**, **Kind**, **Who**, **Evidence**, **Fix**, **Test**, **Done when**, **Don't break**. Kinds: CODE, CODE-RULES (needs a `SIM_RULES` bump), DESIGN, DOCS, OWNER, DEVICE, PLAYERS. Section 11 is a one-line-per-item index.

Rules that no work item suspends (root `CLAUDE.md`, `AGENTS.md`, BEAST MODE section 0):

- Saves: any state-shape change bumps `SAVE_VERSION` with a migration; never drop progress.
- Battles: run `npm run rules:snapshot` before bumping `SIM_RULES`; only + − × ÷ and √ in the simulation; deploy the server before the game.
- Server owns online truth; database changes are new numbered migrations; protocol changes go in `docs/PROTOCOL.md` with contract tests.
- Money and minors, honesty labels, privacy and the `t()` text rule stay as written in `CLAUDE.md`.
- Never skip, loosen or delete a test or gate to get green. Never widen a gate's bounds. Never say "fixed" without the fixing commit and the proving test.
- Checks after every item: `npm test`, `npm run lint`, `npm run build`; server work adds `npm run typecheck:server` and `npm run server:build`; number changes add `npm run test:slow`, `npm run balance:armies`, `npm run balance:campaign`; then `npm run status`.

## 1. Verdict

**The game is not publishable today, and the request's premise ("most has been done") is only half true for `main`.** The fixes exist; a large share of them never reached `main`.

1. **About 100 finished commits are stranded on five unmerged branches.** They hold 62 of the 73 fixes from a 2026-11-27 audit (among them a reproduced army-size exploit, an iOS privacy-manifest defect that gets the first TestFlight upload refused, a dialog that cannot be answered on a 360×640 phone, and an Android crash loop), a full balance pass that closes three of the HIGH design items, and the two interface items the ledger still lists as open. `main` took a sixth line of work instead. Section 4, Phase A.
2. **Two different rule sets are both called "battle rules 10".** `main`'s rules 10 pays loot for wreck chains. The unmerged `claude/gifted-darwin-xt5n6e` has a different rules 10 (new Watch lever, endgame tier shift, three buildings and two heroes live). A server can hold only one meaning per number. INT-03.
3. **`main` is red at random and cannot deploy reliably.** The "Server release" run on `main` today (2026-12-06, run 47649930461) and the last branch run of this exact tree (run 47100378199) both failed with every test passing: an unstopped tutorial timer throws `ReferenceError: document is not defined` (`src/presentation/ui/tutorial.ts:152` → `:238`) after `hud.dom.test.ts` ends. The fix (`27586c5`) is on an unmerged branch. CI-01.
4. **The newest change on `main` (wreck chains, rules 10, 2026-12-03) has no closure record and no ledger row,** and it recorded a new failing gate (casual Keep 4 at 0.88 stars, 54 % won) instead of fixing it. Section 5.
5. **Everything that needs a person is still open:** 35 owner steps, 8 owner decisions (plus 5 new ones in section 8), device runs, store sandboxes, a signed build under a final bundle id, legal texts, and any play by real players. `npm run release:preflight` reports 27 open items, 7 blocking a store build. No code can close these.

What is sound: on `d4ba626` lint, the web build, the server typecheck, the server build, the i18n check (50 languages), the version guard (`0.2.0`, save 24, rules 10, protocol 11, migrations 49) and the store preflight script all run clean. The 14 exploits of the 2026-11-20 audit stay fixed (section 6.1). The foundations the earlier audits praised (deterministic battles re-simulated by the server, versioned saves, server-checked receipts, consent-gated statistics) are intact.

### 1.1 Count of what remains

| Group | Count | Who closes it |
|---|---|---|
| Integration items (Phase A) | 12 | Code session, after 5 owner answers |
| Blueprint findings live on `main` (fixed on a branch) | 62 done + 6 partial | Arrive with INT-02 |
| New findings of this audit (sections 5 and 6) | 8 on rules 10 (1 HIGH, 3 MEDIUM), 4 red-team (1 MEDIUM-HIGH new, 3 overlapping unmerged fixes) | Code |
| Carried open code items, no rules bump (section 7.1) | 31 | Code |
| Carried items needing a `SIM_RULES` bump or a design (section 7.2) | 11 | Code after design or owner answer |
| Owner decisions | 13 (D1 to D13) | Owner |
| Owner, store and legal steps | 35 (OWN-01 to OWN-35) + 6 GLOBAL + 10 risks | Owner |
| Device and player evidence | 9 | Devices, testers |

### 1.2 What "100 % publishable" means here

It means every line of the Go/No-Go gate in section 10 is a yes with evidence, or has a named owner and an accepted risk. Code can take the gate from today's state to "code-complete and green on `main`". It cannot produce store accounts, legal review, device measurements, sandbox purchases or strangers' playtests. A session that reports the game "ready" from passing tests is wrong by this project's own rules.

## 2. What the five documents asked for, and where each stands

| Source | What it asked | State on `main` at `d4ba626` |
|---|---|---|
| Exploit and Strategy Audit 2026-11-20 | 14 exploits (4 critical), 4 low findings, 3 strategy problems | All 14 fixed with tests and still fixed (6.1). Low: 3 fixed, referral alts only reduced (RT-L2). Strategy: defense matters more (held raids 3 % → 25 % at Keeps 12 to 15), one-army and casual-loss problems still open (GT-06, GT-07) |
| Release Bulletproofing Audit, page 15 (labels E-1, I-1.., S-1.., R-1.., O-1.., A-1.., D-1..) | Order of work in six steps | Mapped into BEAST MODE; steps 1 to 5 done in code; step 6 (balance) partial; its owner paragraph untouched |
| BEAST MODE 2026-11-21 | 97 work items, 35 owner steps, 8 decisions | Ledger: 35 done, 51 partial, 6 blocked-owner, 4 blocked-device, 1 open. Most "partial" rows have their code done and wait on a device, staging or the owner. Re-audit of 2026-11-24 added 33 findings: 31 fixed, 2 open on `main` (both fixed on a branch) |
| Bulletproofing Checklist (17 sections) and Masterclass (Go/No-Go gate) | Coverage of every line | Section 2.1 (coverage) and section 10 (gate). No gate line is a full yes today |
| Why Games Fail From Within | Process failures inside the team | Four apply now: integration failure (branches), a red trunk, feature work ahead of blockers, and no stranger has played. Section 12 |

### 2.1 Checklist coverage, section by section

"Code" is the state after Phase A (with the unmerged fixes landed); "Evidence" is what only a device, a store or players can show.

| Checklist section | Code | Evidence | Open items |
|---|---|---|---|
| 1 Crashes and stability | Done: opt-in reports, source maps, sessions, renderer-exit handling, context-loss card | None: no crash-free rate, no device run | CI-01, NAT-3, NAT-4, STB-06, STB-11, D7 |
| 2 Save data and progression | Done: atomic IndexedDB writes, versions and migrations, fixtures v21 to v24, conflict handling, load repairs | Kill, reinstall, two devices not run | FUZ-3, TIME-1, SAV-15, SAV-16 |
| 3 Economy and monetization | Done: server receipts, single-flight buy, caps under lock, no ads, nothing random sold | No sandbox transaction ever made | ECO-05, ECO-03, LOC-6, D4, D6 |
| 3b Onboarding and retention | Tutorial skippable; notifications off until asked | No stranger has played; no Day-1 number | RUN-1, RUN-2, RUN-4, GT-02, D13, OWN-24 |
| 4 Input and controls | 44 px targets, safe areas, both orientations, confirms on paid and destructive actions | iOS interruptions not run | UX-11, A11Y-2 |
| 5 Performance | Low profile, prepaint, boot split; emulation numbers only | No phone measured | STB-07, STB-08, STB-11 |
| 6 Networking | Done: outbox, backoff, 426 forced update, held battles, late reports to 72 h | Link conditioner and load test at 10× not run | API-5, DB-6, SAV-06, SEC-08, P2-12 |
| 7 Security and cheating | Done: server re-simulation, command allow-list, rate limits, CSP | Ranked trust of device villages until D8 | SEC-01, FUZ-1, API-1 to API-11, RT-L2, D12 |
| 8 Content and design | Trials clearable; soft-locks searched | Model players only | DATA-1, DATA-2, FUZ-2, section 7.2 |
| 9 Audio, visuals, polish | Reduced motion, calm effects, shake limits | Device sound, Bluetooth not run | A11Y-1, A11Y-3, INT-06, INT-07, UX-05 |
| 10 UI and UX | Surfaces checked at 320 to 844 px, text size to 130 % | Largest and smallest real devices | RUN-1, N24-UX-3, SOAK-2, SOAK-3 |
| 11 Localization and accessibility | 50 languages, RTL pages, ICU for part | 49 machine translations never native-reviewed | N24-UX-4, LOC-1 to LOC-7, SEC-06, OWN-26 |
| 12 Store compliance | Privacy manifest (incomplete on `main`), deletion flow, age gates | Nothing filed in either store | NAT-1, OWN-01 to OWN-14, GLOBAL items |
| 13 Build and release | Version guard, rollback workflows, kill switches | No tag, no signed build, no rehearsal; trunk red | CI-01, INT-10, OPS-01, REPO-3 to REPO-6, OWN-31 |
| 14 Analytics and observability | Opt-in funnel events, alerts with runbooks | No dashboards or pager live; three alerts cannot fire | DB-5, OPS-07, OWN-17, OWN-18 |
| 15 Real-world testing | Protocols written | Not started | OWN-21 to OWN-25 |
| 16 Launch-day readiness | Templates and timeline written | Not staffed | OWN-19, OWN-20 |
| 17 Game theory and strategy | Campaigns with intervals, searched attacker, army lab, rating convergence | No human or min-maxer playtest, no telemetry | Section 7.2, D2, D3, GT-14 |

## 3. Baseline measured for this audit (container, 2026-12-06)

| Check | Result on `d4ba626` |
|---|---|
| `npm ci` | ok |
| `npm run lint` | pass |
| `npm run build` (tsc + vite) | pass; `index` 590 kB (193 kB gzip), `phaser` 661 kB (175 kB gzip) |
| `npm run typecheck:server`, `npm run server:build` | pass |
| `npm run i18n:check` | "All checked languages pass" |
| `node tools/release/check-version.mjs` | "Versions ok: 0.2.0 (save 24, rules 10, protocol 11, migrations 49)" |
| `npm run release:preflight` | 27 open, 7 blocking: operator, support email, deletion URL, terms date, terms draft, `APP_ID` (legacy `com.toadstoolkingdoms.app`), `VITE_PUBLIC_URL` |
| `npm test` | 334 files passed, 1 skipped; 2 645 tests passed, 5 expected fails, 19 skipped. One further failure in that run, `tests/architecture/status.test.ts`, was caused by this audit's own scratch test changing the test-file count; it passes on the clean tree (blueprint REPO-10 describes this fragility). The tutorial-timer error of CI-01 did not occur in this run |
| GitHub, `main` at `d4ba626`, 2026-12-06 | Android workflow: success. Server release: **failure** (CI-01). Test, build and deploy: still in progress more than an hour after the push when this was written |
| GitHub, same tree on its branch, 2026-12-03 | Test, build and deploy: **failure** at `npm test` (CI-01), 2 647 tests passed first |
| Git tags | none (`tools/release/last-release.json`: 0.1.0, rules 8, migrations 44, `released: false`) |

Not run here: Postgres and Redis tests (no `TEST_DATABASE_URL`), `npm run test:slow`, the balance campaigns, any device, any store sandbox, Xcode or Gradle, any player.

## 4. Phases (work them in this order)

| Phase | Goal | Items |
|---|---|---|
| A | One trunk: every finished fix on `main`, one meaning per rules number, green CI | CI-01, INT-01 to INT-12 |
| B | Close what this audit found new | Section 5 (R10-n) and section 6 (RT-n) |
| C | Close the carried code items that need no rules bump | Section 7.1 |
| D | One further rules bump for the combat items, after owner answers | Section 7.2 |
| E | Owner decisions, then the code each one unblocks | Section 8 |
| F | Owner, store, device and player evidence; soft launch | Sections 9 and 10 |

### Phase A: integration

Branch facts, measured today with `git merge-tree` against `main` (`d4ba626`). All six lines start from `4b79711` (2026-11-24).

| Branch | Commits not on `main` | Files changed | Files in conflict with `main` | What it holds |
|---|---|---|---|---|
| `claude/great-carson-ufdivz` | 0 (merged) | — | — | Wreck chains, rules 10 (chain loot), shouts, verdicts, rival taunts |
| `claude/amazing-feynman-jzww6u` | 75 | 276 | 6 (`docs/STATUS.md`, `docs/localization/SPANISH_SIZE.json`, `src/presentation/render/BattleScene.ts`, 3 locale files) | Blueprint audit of 2026-11-27 (73 findings) and 62 fixes; migrations 0050 and 0051; `docs/OPEN.md`; still rules 9 |
| `claude/gifted-darwin-xt5n6e` | 20 | 325 | 63 (51 locale files, `sim/battle/battle.ts`, `BattleScene.ts`, `tests/backend/fixtures/rules/v10.json`, 3 battle tests, campaign docs, `STATUS.md`) | ICU plurals (N24-UX-4), short Graphics label (N24-UX-3), painted warrior frames, its own rules 10: GT-04 and GT-07 fixed, three buildings, Hero Hall and two heroes live |
| `claude/relaxed-cori-mhvk90` | 4 | 118 | 54 (51 locale files, `docs/DECISIONS.md`, `STATUS.md`, `SPANISH_SIZE.json`) | Army panel Jade batch buttons ("Buy +N", "Buy all"), Yoruba and Igbo catch-up |
| `claude/admiring-hopper-cv9u5n` | 2 | 14 | 3 (`BattleScene.ts`, `src/presentation/CLAUDE.md`, `STATUS.md`) | "Rampage": streak counter, burning ruins, loot bursts, hot drums. Overlaps wreck chains |
| `claude/busy-hamilton-dfgic0` | 1 | 9 | 1 (`src/presentation/audio/sound.ts`) | Composed music tracks, adaptive battle music |

Fifteen older branches (last commits 2026-11-03 to 2026-11-13, 1 to 11 commits each, more than 1 280 commits behind) also hold unmerged commits: `codex/write-access-test`, `claude/loving-ptolemy-630bk2`, `jolly-mccarthy-0v8v38`, `sleepy-babbage-cuurn0`, `vigilant-lamport-w6ieiv`, `inspiring-cannon-3zdwz7`, `optimistic-clarke-xds460`, `game-balance-progression-review-d879z6`, `upbeat-brown-1t4wnp`, `charming-cerf-eyh00g`, `practical-ramanujan-yzzbrm`, `laughing-galileo-pdw4gx`, `beautiful-hawking-qh8u70`, `friendly-hypatia-5yoypc`, and two report-only branches of 2026-11-21. They were not read commit by commit in this audit (INT-12).

### CI-01: `main` fails at random on an unstopped tutorial timer

- **Severity:** HIGH. **Kind:** CODE. **Who:** code.
- **Evidence:** GitHub run 47649930461 (Server release, `main`, 2026-12-06): 336 files and 2 826 tests passed, then `ReferenceError: document is not defined`, exit 1. Run 47100378199 (Test, build and deploy, `d4ba626`, 2026-12-03): same error at `src/presentation/ui/tutorial.ts:238` called from `:152`, attributed to `tests/presentation/dom/hud.dom.test.ts`. The 400 ms `setInterval` in `tutorial.ts` is cleared only when the tutorial finishes. This is blueprint finding X-2. Four of the last five runs of this line of work failed or were cancelled.
- **Fix:** take commit `27586c5` ("X-2, RUN-4: tutorial timer can be stopped; Skip asks once") from `claude/amazing-feynman-jzww6u`. If INT-02 is done first this arrives with it; if INT-02 is delayed, cherry-pick this commit alone first.
- **Test:** the commit's `tutorial-timer.dom.test.ts`; then 5 consecutive green `npm test` runs with `--maxWorkers=2`.
- **Done when:** "Test, build and deploy" and "Server release" are green on `main` for the merge commit, and Pages and staging have deployed it.
- **Don't break:** the tutorial's step order and its Skip confirm.

### INT-01: freeze `main` and record the landing order

- **Severity:** BLOCKER. **Kind:** OWNER then DOCS. **Who:** owner answers D9 to D11 (section 8), then code.
- **Evidence:** the table above; blueprint X-1 (blocked-owner since 2026-11-28); a sixth line was merged after X-1 was written, which made the conflict worse.
- **Fix:** no new feature commits on `main` until INT-02 to INT-09 are done. Write the order into `docs/DECISIONS.md` ("Integration 2026-12"). Recommended order, smallest conflict first and rules last: INT-02 (feynman), INT-05 (cori), INT-06 (hamilton), INT-03 (darwin, becomes rules 11), INT-04 (FUZ-2 in the same bump), INT-07 (hopper: port or park).
- **Done when:** the order is in `docs/DECISIONS.md` and each branch below is merged or parked in writing with the reason.

### INT-02: merge `claude/amazing-feynman-jzww6u` (62 fixes)

- **Severity:** BLOCKER. **Kind:** CODE. **Who:** code.
- **Evidence:** section 4.1 lists the 73 findings; spot-checked live on `main` today: `ios/App/App/PrivacyInfo.xcprivacy` has no `NSPrivacyAccessedAPICategoryUserDefaults` (NAT-1); `server/app.ts` sets no `requestTimeout` (API-5); `src/gameplay/sim/drill.ts:45` still sorts with `localeCompare` (FUZ-4); `MainActivity.java:37` still calls `recreate()` without a limit (NAT-3); `.gitignore` has no `.env` or key rules (REPO-7); `server/migrations` ends at 0049.
- **Fix:** `git merge origin/claude/amazing-feynman-jzww6u`. Resolve: `docs/STATUS.md` and `docs/OPEN.md` by running `npm run status`; `SPANISH_SIZE.json` by regenerating it (`docs/localization/README.md`); `BattleScene.ts` by keeping both the branch's RUN-1 and LOC-1 changes and `main`'s chain stamps; the 3 locale files key by key (keep both sides' keys). Then re-apply FUZ-1's own-key guard to any chain code that indexes records by a client string.
- **Test:** the branch's tests (`blueprint-fuz.test.ts`, `native-shell-blueprint.test.ts`, `workflows-blueprint.test.ts`, `repo-hygiene.test.ts`, `open.test.ts`, `tutorial-timer.dom.test.ts`, the API and DB suites) plus `main`'s chain tests; with `TEST_DATABASE_URL` and `TEST_REDIS_URL` set, since migrations 0050 and 0051 and the Postgres paths are only proven there.
- **Done when:** all checks of section 0 pass on the merge; `docs/OPEN.md` exists on `main` and matches the ledgers; CI is green; the server is deployed before the game (two new migrations).
- **Don't break:** rules-10 chain loot and the v9 archive already on `main`; migration numbering (0050 and 0051 are free on `main`).

### INT-03: merge `claude/gifted-darwin-xt5n6e` and renumber its combat change to rules 11

- **Severity:** BLOCKER. **Kind:** CODE-RULES. **Who:** code, after D9.
- **Evidence:** both `main` (`8ccee33`) and the branch (`c234ce8` and later) set `SIM_RULES` to 10 from the same rules 9. Both archived rules 9 as `server/rules/v9` (`4722ca7` on `main`, `deba4ec` on the branch). `main` has been pushed to the deploying branch, so 10 already means "rules 9 combat plus chain loot". The branch's 10 changes combat data (Watch `perKind`, `lateScale`, Eclipse Ninja ×1.1, three live buildings, two live heroes, hero choice).
- **Fix:** (1) on `main` before the merge run `npm run rules:snapshot` so today's rules 10 is archived as `server/rules/v10`; (2) merge the branch; in `battle.ts` keep `main`'s chain counting and the branch's Watch lever; take the branch's data files and re-apply `battle.json` `chain` and `raids.json` `chain`; (3) set `SIM_RULES` to 11; regenerate `tests/backend/fixtures/rules/` (v10 from `main`, v11 new), fingerprints and pins (`aura-cache`, `matchmaking-pins`, `defense-loot`); (4) confirm that `server/rules/v9` is byte-identical on both sides; (5) locale files: keep both key sets, then `npm run i18n:extract && npm run i18n:sync && npm run i18n:check`; (6) run `npm run test:slow`, `npm run balance:armies` and `CAMPAIGN_REPS=8 npm run balance:campaign` on the merged data, because chain loot (2 to 6 % more carry) and the branch's harder Keeps 9 to 12 were each measured without the other.
- **Test:** `rules-version.test.ts`, `relay.test.ts`, `aura-cache.test.ts`, `kits-tiers.test.ts`, `campaign-gates.test.ts`, `trial-ladder.test.ts`, `count-plurals.test.ts`, the contract suite against a server holding v3 to v10.
- **Done when:** `docs/STATUS.md` says rules 11 with v10 to v3 archived; every gate that passed on either side passes on the merge, or its new number is recorded with the measurement (never by widening a bound); a rules-10 battle record replays on the merged server.
- **Don't break:** records made under rules 10 on `main`; `SAVE_VERSION` (the branch says no save change; verify `chooseHero` state is covered by an existing migration, else bump with a migration).

### INT-04: FUZ-2 behaviour fix in the same rules bump

- **Severity:** HIGH. **Kind:** CODE-RULES. **Who:** code.
- **Evidence:** blueprint FUZ-2: walls placed touching a building protect nothing from melee warriors (`src/gameplay/sim/battle/pathfind.ts` needs a standable goal tile). The CPU half is fixed on the feynman branch (`b9f1659`); the rule half was left "to land on top of rules 10".
- **Fix:** in `findPath`, accept as goal a wall tile within `range + 0.25` of the target (or, on a null path, target the first wall on the straight line), so the warrior breaks the touching wall. Ship inside INT-03's rules 11, not as a further bump.
- **Test:** extend `walls-touching.test.ts`: a base ringed by touching walls costs melee warriors at least the wall's HP in time; searched-attacker and campaign gates re-run.
- **Done when:** touching walls delay melee; no gate regresses beyond its bound.

### INT-05: merge `claude/relaxed-cori-mhvk90` (Jade batch labels)

- **Severity:** LOW. **Kind:** CODE. **Who:** code.
- **Fix:** merge; locale conflicts key by key; `docs/DECISIONS.md` keep both entries. Confirm the buttons still show Jade cost only (no real price outside the Store) and that the top-up stays "for one action".
- **Done when:** `npm run i18n:check` passes for 50 languages; Playwright at 320×568 shows the Army panel buttons inside the panel.

### INT-06: merge or park `claude/busy-hamilton-dfgic0` (music)

- **Severity:** LOW. **Kind:** CODE. **Who:** owner (D10), then code.
- **Fix:** if wanted, merge (one conflict in `audio/sound.ts`: keep `main`'s chain sting). Check the bundle budget (633 of 645 KB gzip before chains) and that music stays off until the first tap and resumes after interruptions (STB-09, UX-05).
- **Done when:** merged with `bundle-budget.test.ts` green, or parked in `docs/DECISIONS.md`.

### INT-07: `claude/admiring-hopper-cv9u5n` (Rampage) duplicates wreck chains

- **Severity:** MEDIUM. **Kind:** DESIGN. **Who:** owner (D11), then code.
- **Evidence:** both features count buildings falling within 3 s and stamp ×N with a sting and shake. `main`'s count comes from the simulation and pays loot; Rampage's is presentation-only (`render/rampage.ts`) and adds ruin fires, loot bursts and a heat glow. Merging as is would show two counters.
- **Fix (recommended):** keep `main`'s chain as the only counter. Port `render/ruinFires.ts` and the loot burst only, driven by the simulation's chain, inside the low-profile budgets the branch already defines (4 ruins, 1 flame, nothing additive; still flames with reduced motion). Drop `render/rampage.ts`.
- **Done when:** one counter on screen; reduced-motion and calm-effects settings respected; frame time on the low profile not worse than before (Chromium CPU ×4 as in STB-07).

### INT-08: translate the English-only keys the merges bring

- **Severity:** MEDIUM. **Kind:** CODE. **Who:** code (translation sessions, one language each).
- **Evidence:** the feynman branch added new strings in English only (its closure note under X-4) and left three texts unwritten for that reason: the "your message was hidden" notice (API-3), "Courtyard ready in N" (RUN-2), and the old-WebView page (NAT-2, English by design).
- **Fix:** after INT-02 to INT-07 run `npm run i18n:status`; translate missing keys per `locales/CLAUDE.md`; then write the two missing texts and finish API-3 and RUN-2.
- **Done when:** `npm run i18n:status` shows 50 of 50 ready; `docs/STATUS.md` regenerated.

### INT-09: closure records and one ledger

- **Severity:** MEDIUM. **Kind:** DOCS. **Who:** code.
- **Evidence:** `docs/store/WORLDWIDE_AUDIT.md` on `main` ends at the 2026-11-24 record; commits `7f9b20b` to `d4ba626` have none. `docs/audit/bulletproof-2026-11-21/PROGRESS.md` has no row for rules 10.
- **Fix:** add a closure record "2026-12-03 wreck chains and rules 10" (what changed, proving tests, the Keep 4 gap, not run) and one for this integration. Make `docs/OPEN.md` (from INT-02) parse this document's items too: add `docs/audit/release-2026-12-06/PROGRESS.md` with one row per ID in section 11.
- **Done when:** `tests/architecture/open.test.ts` passes and `docs/OPEN.md` lists every open ID of section 11.

### INT-10: protect `main`

- **Severity:** HIGH. **Kind:** OWNER. **Who:** owner (GitHub settings).
- **Evidence:** blueprint REPO-1: `main` unprotected, red 43 % of 70 runs. Today's red run confirms it.
- **Fix:** a ruleset on `main` requiring the `build` and `server` checks and a pull request; no direct pushes.
- **Done when:** a direct push to `main` is refused.

### INT-11: repository visibility

- **Severity:** HIGH. **Kind:** OWNER. **Who:** owner (D12).
- **Evidence:** blueprint REPO-2: the repository is public; exploit catalogues, open security items and anti-cheat code are readable by anyone; REPO-12: no licence.
- **Fix:** decide private or public; if public, move exploit write-ups out and add a licence. Record in `docs/DECISIONS.md`.

### INT-12: review or delete the 15 stale branches

- **Severity:** LOW. **Kind:** DOCS. **Who:** code lists, owner deletes.
- **Fix:** for each branch in the list above, `git log main..origin/<branch>` and `git cherry main origin/<branch>`; record per branch "superseded by <commit>" or "still wanted"; the owner deletes the superseded ones.
- **Done when:** `docs/DECISIONS.md` has the table and no branch holds unreviewed commits.

### 4.1 The 73 blueprint findings: live on `main`, state on the unmerged branch

Source: `docs/audit/blueprint-2026-11-27/FINDINGS.md` and `closure/` on `origin/claude/amazing-feynman-jzww6u` (audited tree `4b79711`). "done" means fixed on that branch with a test that failed before; none of it is on `main`. After INT-02, the six "partial" rows and the five owner rows are what remains.

| ID | Sev | State on the branch | Fix commit(s) | Finding (live on `main` today) |
|---|---|---|---|---|
| X-1 | HIGH | blocked-owner | — | Three unmerged lines of work have left main; two of them conflict in 53 files |
| FUZ-1 | HIGH | done | f367ac1, 77c7aa3 | One crafted abandonBattle command switches off the army size limit for the rest of the batch: an army of two, then four, times the camps on a… |
| FUZ-2 | HIGH | partial | b9f1659 | Walls placed against a building protect nothing from melee warriors, and make each of them run a failed whole-map path search every tick |
| RUN-1 | HIGH | done | 8bc10fe | On a 360x640 phone the "End the battle?" dialog cannot be answered: the squad-order strip is drawn over both of its buttons |
| NAT-1 | HIGH | done | 1782533 | The iOS privacy manifest declares no required-reason API, but the app's own Swift uses UserDefaults: the first TestFlight upload is refused |
| DB-1 | HIGH | done | 208321c | Deleting an account gets slower with all-time history and will start failing outright |
| API-1 | HIGH | partial | 234da79, e474c29 | Joining and leaving an Alliance has no cooldown or rate rule: one free account can flood any Alliance's chat, and nobody can stop it |
| REPO-1 | HIGH | blocked-owner | — | main is unprotected and was red 43 % of the time while work and closure records kept landing on it |
| REPO-2 | HIGH | blocked-owner | — | The repository is public: the exploit catalogues, open security items, anti-cheat code and CI artifacts are readable by anyone |
| X-2 | MEDIUM | done | 27586c5 | A tutorial timer that is never stopped turns CI red at random |
| X-3 | MEDIUM | done | f61a50a | The evidence the Beast Mode prompt calls canonical is not in the repository |
| X-4 | MEDIUM | blocked-owner | — | Every sentence lives in 50 files, so any two branches that touch text collide |
| SOAK-1 | MEDIUM | done | b648568 | Every opening of the Store stays in memory for the rest of the session |
| FUZ-3 | MEDIUM | done | 3054064 | A save whose tasks, Season Scroll or calendar has the wrong shape passes validation, and the game then throws instead of offering the damaged save… |
| RUN-2 | MEDIUM | partial | 169648a | Tutorial step 6 rings a button that does not respond for up to 22 seconds, under a message that contradicts the screen |
| DATA-1 | MEDIUM | done | 189a46b, 7f63003 | A Trial catch-up clear counts as one tier, so late starters can never finish the Trial Walker achievement |
| DATA-2 | MEDIUM | done | e8ec758 | The last step of the Master Artisan achievement (1,000 upgrades, 100 Jade) cannot be reached |
| TIME-1 | MEDIUM | done | 3f064bf, 35a881a | One session with the phone's date set ahead freezes a device-held village for as long as the error, once the date is corrected |
| NAT-2 | MEDIUM | done | 76ab1b2 | The gate that should tell players with an old Android System WebView to update does not work |
| NAT-3 | MEDIUM | done | 76ab1b2 | A dead WebView renderer rebuilds the Android activity at once, every time, with no limit: a renderer that crashes at start loops forever |
| NAT-4 | MEDIUM | done | 76ab1b2 | getBridge() is used without a null check: when Android cannot create a WebView the app crashes at launch instead of showing Capacitor's notice |
| DB-2 | MEDIUM | done | 2cf03c0 | After a Redis outage, two server instances rebuilding the leaderboard overwrite each other and leave most players off it |
| DB-3 | MEDIUM | done | c08816e | A job lease can be re-taken by its own holder: the "daily" dormant-account job runs every hour, and slow jobs overlap themselves |
| DB-4 | MEDIUM | done | 7586cd4 | Migrations wait for table locks with no timeout: one long reader plus one ALTER TABLE stalls every query on that table |
| DB-5 | MEDIUM | done | aad172e | Three alerts cannot fire in the situations they exist for |
| API-2 | MEDIUM | done | 3ec6ac2 | Chat keeps text-direction overrides and invisible characters, so a link or contact typed backwards passes the filter and displays forwards |
| API-3 | MEDIUM | partial | 012a726, e474c29 | Three throwaway accounts can hide any chat message in any Alliance, from its author too |
| API-4 | MEDIUM | done | aa8af06 | Alliance browse and search only look at the 200 oldest Alliances, and war pairing only at the oldest 1,000 |
| API-5 | MEDIUM | done | 67ca666 | The server sets no request timeout: half-sent requests are held open indefinitely |
| API-6 | MEDIUM | partial | 46c4b2f, e474c29 | Staff queues show only the oldest 200 items and have no bulk action, so junk reports bury genuine ones |
| A11Y-1 | MEDIUM | done | 06c0f38 | White labels on the green and blue buttons, including the Store's price buttons, fall below the contrast minimum |
| A11Y-2 | MEDIUM | partial | 8cdcf69 | Keyboard-only play stops at the map, although the canvas tells screen-reader users that every action has a button |
| LOC-1 | MEDIUM | done | c652390 | Labels drawn on the game canvas cut off the tops and bottoms of tall scripts |
| LOC-2 | MEDIUM | done | 47c0c87 | 36 Arabic strings lost the trailing space of a fragment the code glues to a value |
| LOC-3 | MEDIUM | done | fd897a5 | Bangla mixes two sets of digits in the same sentence |
| LOC-6 | MEDIUM | done | 242117b | The under-18 spending-limit refusal shows a bare "$" in every language |
| REPO-3 | MEDIUM | done | 60822c7 | A push to main now takes 46 minutes to publish, and the documented hotfix path cannot publish the web game |
| REPO-4 | MEDIUM | done | 60822c7 | The nightly "backup and restore drill" has passed 22 times without making a backup |
| REPO-5 | MEDIUM | done | 60822c7 | The store-build workflows hand the signing keystore and its passwords to every step |
| REPO-6 | MEDIUM | done | 356000a | CI never runs the built game, which uses a different Phaser than the tests; five tool scripts need an undeclared Playwright |
| REPO-7 | MEDIUM | done | 225414a | .gitignore does not cover the secret files the project's own tools and guides create |
| REPO-8 | MEDIUM | done | d7ca33f | There is no single list of what is open; required reading for every session has grown to about 55,000 words |
| SOAK-2 | LOW | done | f59c3d9 | The service worker answers any address that does not exist with the game page, which then blames the connection; two Retry taps delete the offline… |
| SOAK-3 | LOW | done | 1bc32e2 | "A new version is ready" is shown inside the hidden village HUD when the update arrives during a battle |
| FUZ-4 | LOW | done | 408edc6 | The drill army is sorted with the device's language rules, so Czech, Slovak, Hausa and Igbo devices can build a different drill army than the server |
| FUZ-5 | LOW | done | 946770b | Battle commands store the client's record fields as sent |
| FUZ-6 | LOW | done | f367ac1 | Several commands throw on malformed input instead of refusing it |
| RUN-3 | LOW | done | 3304d38 | A new player whose browser cannot save is told only after the tutorial |
| RUN-4 | LOW | done | 27586c5 | Tapping "Skip tutorial" three times opens three stacked confirmation dialogs |
| DATA-3 | LOW | done | 2215d85 | "Day 28 gives a Keep look" stays on screen after the looks have run out |
| TIME-2 | LOW | done | 284dab7 | A loop sized by the saved best Trial tier has no upper bound |
| NAT-5 | LOW | done | 76ab1b2 | WebView 80 to 87 passes every gate, but the bundle needs 85 for JavaScript and 87 to 88 for CSS |
| NAT-6 | LOW | done | 76ab1b2 | The Android memory warning waits for signals that Android 14 and later no longer send |
| NAT-7 | LOW | done | 76ab1b2 | The iOS sign-in token survives deleting the app: a reinstall is silently signed in to the old account |
| NAT-8 | LOW | done | 76ab1b2 | Android reminders show the system "(i)" icon instead of the game's mark |
| DB-6 | LOW | done | e879556 | Redis errors on a live connection never trip the fallback: with Redis full, every attacker is granted the same defender |
| DB-7 | LOW | done | 34fd716 | After a database restore the statistics rollup silently reads nothing |
| DB-8 | LOW | done | 86f667f | Raid settlement and the defender's own command batch take two locks in opposite order |
| DB-9 | LOW | done | f640bf5 | A dozen tables are never pruned and are missing from the retention table in the privacy notes |
| DB-10 | LOW | done | 6b1ff60 | Gang War reminders read only the 500 wars ending soonest, with a full-table scan each run |
| API-7 | LOW | done | 34ca57e | Alliance names skip the reserved-word check that player and Gang names get |
| API-8 | LOW | done | cefacc0 | Answers to repeat-safe writes are stored for 24 hours with no size or count limit |
| API-9 | LOW | done | b592c87 | The limit on looking up shared replays follows a header the caller chooses |
| API-10 | LOW | done | 8b5dc8a | Cancelling and re-sending a friend request, or repeating a Gang invite, pushes a notification every time |
| API-11 | LOW | done | b592c87 | No nosniff or no-store headers on account data; friend and share codes reach Sentry in the request path |
| A11Y-3 | LOW | done | 591e2c5 | Nothing handles Windows contrast themes: progress bars, button outlines and panels vanish |
| LOC-4 | LOW | done | fd897a5 | Dates in Marathi and Bangla use native digits while every other number is Western |
| LOC-5 | LOW | done | 4f749f4 | Four Urdu strings keep a left-to-right arrow, so "level 3 to 4" points backwards |
| LOC-7 | LOW | done | afcb01c | Portuguese uses a different word for "village" and "device" in the terms gate, the Apple consent and the under-13 notice than everywhere else |
| REPO-9 | LOW | done | 60822c7 | No dependency update process; the CI audit skips dev packages and cannot fail |
| REPO-10 | LOW | done | 29a9e8b | docs/STATUS.md embeds the test-file count, so two branches that each add a test break main when merged |
| REPO-11 | LOW | done | 817321c | A test App Store signing key is committed and the server accepts an override of Apple's root certificate with no production guard |
| REPO-12 | LOW | blocked-owner | — | No licence or copyright statement on a public repository; Google Play library notices missing from the licences page |

What stays open after INT-02 (the partial rows):

| ID | Still to do |
|---|---|
| API-1 | Leader's remove-member action (needs a per-Alliance ban list and client UI); blocks should hide system lines that name a blocked player; the member list that join returns |
| API-3 | Discount reporters whose reports were dismissed; tell the author their message was hidden (new text, 50 languages) |
| API-6 | Bulk staff actions; an alert on queue length; complaint queue order |
| FUZ-2 | The rule half: INT-04 |
| RUN-2 | "Courtyard ready in N" line (new text); the simulation's contradicting "Build a Squad Courtyard" refusal; the bubble covering the panel header |
| A11Y-2 | Keyboard selection of buildings, placement tiles and battle deploy (a feature; decide with the EAA position, OWN-05) |
| NAT-8 | Placeholder notification icon: the art session replaces `ic_stat_kagemura.xml` |
| REPO-4, REPO-5, REPO-9 | A backup environment without reviewers and a "no backup in 36 h" alert; `npm ci --ignore-scripts`; a dated audit allowlist |

## 5. New findings: the rules-10 change on `main` (commits `7f9b20b` to `d4ba626`)

This is the only code on `main` that no earlier pass had audited. No exploit and no blocker was found in it. What held: the chain count is integer add and compare at the one place buildings fall (`noteWreck`, `src/gameplay/sim/battle/battle.ts:356-363`), is not read by combat and is not in the state hash; `server/rules/v9` is byte-identical to the rules-9 tree and was archived (`4722ca7`) before the bump; the server pays chain loot from its own re-simulation (`server/core/pvp.ts:820, 908-911`) and `battleEnd` and `settleOnlineAttack` are not player commands, so a server-held village cannot forge a chain; all 13 new strings go through `t()` and exist in 50 languages; rival taunts sit under the "Computer rival" label with no purchase link; shake and slow motion respect calm effects and reduced motion.

### R10-1: a gate the owner has not accepted was switched off

- **Severity:** HIGH (process rule "never loosen a gate to get green"). **Kind:** CODE then OWNER (D13). **Who:** code.
- **Evidence:** commit `89073bb` adds `if (id === 'casual' && keep === 4) continue;` at `tests/gameplay/balance/campaign-gates.test.ts:151`, which skips all three casual Keep 4 assertions. The replacement `it.fails` at `:159` names only stars and share won. Measured in `campaign.json` (41 raids): 0.878 stars, 53.7 % won, and a Wilson lower bound of 0.410 against the 0.5 gate. That third miss is mentioned nowhere (test, commit, `docs/game-theory/REQUESTS.md:7`). The 24-seed "it is noise" run the commit cites is not committed.
- **Fix:** remove the `continue`; express each of the three misses as its own `it.fails` with the measured value, or fix the dip (D13 recommends fixing). Commit the 24-seed evidence under `docs/audit/release-2026-12-06/evidence/` or stop citing it. Re-measure after INT-03, since both rules changes move Keep 4.
- **Test:** `campaign-gates.test.ts` with no exemption branch; a meta-test that fails when a gate loop contains a policy-and-Keep `continue`.
- **Done when:** no assertion is skipped silently; the Keep 4 numbers pass, or the owner's acceptance is quoted in `docs/DECISIONS.md` beside each `it.fails`.

### R10-2: no closure record, no ledger row, protocol field undocumented

- **Severity:** MEDIUM. **Kind:** DOCS. **Who:** code.
- **Evidence:** `docs/store/WORLDWIDE_AUDIT.md` and the ledger have nothing on rules 10; `docs/PROTOCOL.md` does not mention the optional `result.bestChain`.
- **Fix:** with INT-09. Add `bestChain` to `docs/PROTOCOL.md` (optional, absent on rules ≤ 9) and a contract test that an old client's result without it is accepted.
- **Done when:** the record exists and the contract test passes.

### R10-3: "Chain ×N: 6 % more loot carried" is shown when the chain added nothing

- **Severity:** MEDIUM (honesty invariant: a note only when true). **Kind:** CODE. **Who:** code. **Status:** reproduced.
- **Evidence:** `src/app.ts:564-565` and `src/presentation/ui/battleHud.ts:877-881` decide from the multiplier, not from amounts. Scratch run: with full storage both variants banked 1 800; with stake + contract + event the chain added 1 of 879 because `cappedCarry` shrinks the event bonus under the carry cap.
- **Fix:** the simulation's carry result returns the amount the chain actually added per resource (banked with the chain minus banked without it, after caps and storage). Show the line only when that amount is above zero, and show the amount, not the percentage.
- **Test:** unit tests on `raidCarry` for full storage and for the carry-cap corner (line absent); a DOM test for the result screen.
- **Done when:** the chain line never appears with a zero gain, in raids, stakes and events.
- **Don't break:** the carry cap (2.2) and the per-pair daily cap.

### R10-4: chain pay has no test on the paths that pay it

- **Severity:** MEDIUM. **Kind:** CODE. **Who:** code.
- **Evidence:** nothing under `tests/backend` mentions `bestChain`; no test covers `battleEnd`, `settleOnlineAttack` or the server attack path with a chain; the v10 fixture pins hash, stars and destruction only, and the hash excludes the chain. No test for the new result lines, verdicts or taunts.
- **Fix:** add `bestChain` to the rules fixture; a server test where the client reports a higher chain than the re-simulation and is paid the server's; a rules-9 ticket pays no chain share; DOM tests for verdict and taunt.
- **Done when:** removing `chainMultiplier` from `raidCarry` fails a backend test.

### R10-5: the verdict line can contradict the outcome

- **Severity:** LOW. **Kind:** CODE. **Who:** code.
- **Evidence:** a 1-star Trial shows "In and out. Job done." beside "Not cleared" (`starsToClear` is 2); a missed stake gets a praise line.
- **Fix:** choose the verdict from the mode's own success (cleared, stake met), not from raw stars.
- **Test:** DOM test per mode. **Done when:** no praise line on a failed Trial or missed stake.

### R10-6: two untranslatable marks

- **Severity:** LOW. **Kind:** CODE. **Who:** code.
- **Evidence:** the stamp's "×" is hard-coded at `src/presentation/render/BattleScene.ts:1034`; `.rival-taunt` puts English curly quotes around the taunt in CSS for all 50 languages.
- **Fix:** a keyed `{n}` message for the stamp; quotes through the CSS `quotes` property per `lang`, or in the catalog.
- **Done when:** ja, fr, de and ar show their own quotation marks.

### R10-7 and R10-8: accepted risks to record

- **Severity:** LOW. **Kind:** DOCS.
- `bestChain` is stored inside battle records with no `SAVE_VERSION` bump. It is optional and absent-safe and no village field changed, so no migration is needed; say so in `docs/DECISIONS.md`.
- The chain share is added on top of the per-pair daily loot cap, as stake, diversity and contract bonuses already are, bounded by the carry cap. Record it, and re-check the "no free money" stake gate after INT-03.


## 6. New findings: red-team pass over today's `main`

No economy exploit was found: no free resources, no reward claimable twice, no refund above cost. A fuzz of all 34 `PLAYER_COMMANDS` with 27 hostile values per parameter produced zero gain, zero non-finite values and zero unsaveable states; cancel, top-up, dismiss and temper loops on the Keep 15 fixture never ended with more resources; war chest claims are idempotent. Limits: the fuzz village was Keep 1 and the Keep 15 fixture has level-1 buildings, so deep-state loops were thin; server routes were skimmed, not exhaustively audited. Reproducers: `docs/audit/release-2026-12-06/evidence/redteam-*.test.ts.txt` (copy into `tests/` to run).

### 6.1 Regression check of the 2026-11-20 exploits

All 14 fixes still hold and each has a test (the two exploit-audit test files pass 18 of 18; the Gang War chest rule is pinned in `gang-wars.test.ts:131,153`). For exploits 8, 11 and 12 the passing test was relied on without re-reading the guard. Low findings: the unburned ticket is fixed (`server/core/pvp.ts:588`), hedge upgrades no longer count (`sim/village.ts:677`), client seeds are limited to a window of up to 256 seeds (accepted residual, `village.ts:1906, 1941`), referral alts are only delayed (RT-L2, section 7.1).

### RT-2: accepted commands are logged with their whole client body

- **Severity:** MEDIUM-HIGH (storage abuse, cost and outage risk). **Kind:** CODE. **Who:** code (backend). **Status:** reproduced on the memory store; the Postgres insert was read, not run. Not in any earlier ledger.
- **Evidence:** `server/core/village.ts` `commit()` (about line 340) writes each accepted command to `command_log` as sent (`server/stores/pg/villages.ts:78,109`). A no-op `scout { paid: false, junk: <8 KB> }` is always accepted: 93 of 93 in the test, 249 KB stored per request. At the 30 requests a minute `commands` rule that is about 10 GB a day per account, up to about 300 GB before the 30-day prune.
- **Fix:** log a per-type whitelist of fields (the same shape table as blueprint FUZ-6's `commandShapeOk`, which arrives with INT-02 and refuses unknown shapes but does not strip unknown fields); log `{ type }` only for commands that changed nothing; cap the stored size per command and per batch; add a metric and alert on `command_log` growth.
- **Test:** `tests/backend/server/command-log-size.test.ts`: 100 commands with 8 KB junk store under 20 KB in total, memory and Postgres.
- **Done when:** junk fields never reach `command_log`; the replay of logged commands still reproduces `economyHash`.
- **Don't break:** command replay for held villages (it reads the log) and idempotency keys.

### RT-1: battle-end commands save the client's record fields as sent

- **Severity:** LOW-MEDIUM. **Kind:** CODE. **Status:** reproduced on `main`. Same defect as blueprint FUZ-5, fixed on the unmerged branch (`946770b`).
- **Evidence:** `trialEnd`, `bountyEnd`, `rematchEnd` and `drillEnd` build the record as `{ ...rec, ... }` (`src/gameplay/sim/village.ts:2331, 2390, 2421, 2456`). Free empty-army `trialEnd` commands grew a village file from 3.6 KB to 1.86 MB (bounded: the log keeps 10 records). No economy gain: a planted `settlement: 'pending'` with a ticket cannot bank loot.
- **Fix:** INT-02 brings `playedRecord` (a whitelist). After the merge, re-run `redteam-pending.test.ts.txt` and add `bestChain` to the whitelist only as a server-computed value.
- **Done when:** the village file does not grow with junk fields.

### RT-3: prototype keys pass the existence checks

- **Severity:** LOW. **Kind:** CODE. **Status:** reproduced on `main`. Same root as blueprint FUZ-1 (HIGH there, because `abandonBattle` used it to switch off the army size limit) and FUZ-6; fixed on the unmerged branch (`f367ac1`, `77c7aa3`).
- **Evidence:** ids such as `constructor` and `__proto__` pass `data.troops[x]`; `train`, `dismiss`, `research` and `topUp` then throw a TypeError; `checkBattleSetup` accepts `army: { constructor: 50 }`.
- **Fix:** INT-02. Then grep the merged tree for `data.troops[`, `data.buildings[` and `setup.army[` lookups keyed by client strings that the branch could not have covered (the chain code and darwin's `chooseHero`), and use `Object.hasOwn`.
- **Test:** `redteam-fuzz.test.ts.txt` promoted into `tests/gameplay/sim/` and run at Keep 8 and Keep 15 fixtures with built-up villages, not Keep 1.
- **Done when:** zero throws over the fuzz at three Keeps.

### RT-4: the save loader accepts hostile device saves

- **Severity:** LOW (device saves and pasted export codes only; the server import has its own caps). **Kind:** CODE. **Status:** reproduced. Partly covered by blueprint FUZ-3 and TIME-2 on the unmerged branch; the rest is new.
- **Evidence:** three shapes throw a raw TypeError instead of the designed "damaged save" path; resources and trophies of 1e308 load unclamped; `version: -1` and `0.5` are accepted; the training queue costs quadratic time per command (2 000 items 104 ms, 8 000 items 626 ms, 100 000 hangs the tab).
- **Fix:** after INT-02, in `validateVillage`: version must be a whole number from 1 to `SAVE_VERSION`; clamp resources to storage caps and honor to a data-defined ceiling on load (clamping is a repair, tell the player as SAV-03 does); cap the training queue length at the camps' capacity; wrap the three throwing shapes into the damaged-save result.
- **Test:** `redteam-save.test.ts.txt` promoted into `tests/gameplay/sim/save-hostile.test.ts`.
- **Done when:** every hostile save is either loaded with finite, capped values or kept and offered back as damaged; none throws; none hangs.
- **Don't break:** "never drop progress": a clamp is recorded, a damaged save is kept.

### RT-5: the 12-hour backdate window is an unrecorded decision

- **Severity:** note. An idle village can recover one missed daily chest, stipend, calendar or drill day inside the window; it never pays twice for one day. This is owner decision D1; record the answer.


## 7. Carried open items, revalidated against `d4ba626`

IDs are those of `docs/audit/bulletproof-2026-11-21/PROGRESS.md` and `docs/audit/understand-2026-11-16/PROGRESS.md`. Read the ledger row before starting an item. "Code done" rows whose only remainder is a device or the owner are in section 9.

### 7.1 Code items that need no rules bump

| ID | Sev | What remains | Evidence today | Done when |
|---|---|---|---|---|
| N24-UX-3 | LOW | Graphics option "Automatic (now: Sharp)" does not fit at 130 % text on 320 to 360 px | `ui.automatic_now_9549772afc` in `locales/en/messages.json:774`, used at `src/presentation/ui/settingsUi.ts:264`. Fixed on darwin (`e688dbf`): arrives with INT-03 | `npm run ui:surfaces -- --text=1.3` flags nothing in `settings` for en, de, fi |
| N24-UX-4 | LOW | Count messages that are not ICU plurals | About 65 on `main` (heuristic: ui.json 5, messages.json 40, data.json 24, 4 false positives). darwin converts 30 (`e688dbf`); `data.json` (achievement and task texts such as "Win {n} raids") has no ICU plurals on either side | After INT-03, convert the rest (steps L02 and L03 of `docs/localization/README.md`); `tests/locales/count-plurals.test.ts` covers `data.json` |
| P2-12 | HIGH | Server-held villages are never raided unless a real attacker finds them: `src/main.ts:404` has `botRaids: !serverUrl` and no server job exists | Design at `docs/backend/REQUESTS.md:30`. Online defense, shields and the defense log are idle for most players at launch populations | A server job raids held villages with labelled generated attackers at the campaign's rate; contract test; honesty label kept; campaign `regular_online` gate re-run |
| SAV-05 | MEDIUM | No app-level test for "send pending reports before asking for a match" | Guard at `src/app.ts:96-104` | Extract the guard into a pure function with a unit test (pending report → no match call, message `raid.reportPending`) |
| SEC-06 | MEDIUM | Reserved staff and brand words exist for en, es, pt, ru, zh-Hans, zh-Hant, ja, ko only | `src/backend/net/names.ts:80-86`; 42 ready languages have none (ar, hi, th, he, el, bn, ur, am and the Indic scripts get no cover at all) | A reserved-word list per ready language (machine-written, flagged for native review, OWN-26) with `name-skeleton.test.ts` cases |
| RT-L2 | LOW | Referral Jade from alt accounts is only delayed 14 days | `server/core/referrals.ts:71`; device ids are client-sent; no dedicated test | Referral pays only when the referred village is server-held and has reached a Keep and battle count set in data; a test with 5 alts earns 0 |
| ECO-03 | MEDIUM | No Jade supply and sink model for paying players | `tools/balance/playerModel.ts:61` only spends earned Jade on artisans | A model player per spend level (0, $5, $20, $100 a month) in the campaign; Jade in and out by source in `campaign.json`; gate: no spend level reaches Keep 15 more than a recorded factor faster |
| GT-11 (test half) | MEDIUM | The Keep 8 'tanks'/'file' wipe (100 % against a 95 % gate) is recorded only in prose | `tests/gameplay/balance/searched-attacker.test.ts:12-24` searches 'together' unless `SEARCH_FORMATIONS=all` | An explicit `it.fails` for that cell so the gap is machine-visible, re-measured on the merged rules; the fix is in 7.2 |
| GT-11 (telemetry) | MEDIUM | `defense_seen` and `loot_banked` statistics events not built | `docs/backend/REQUESTS.md` | Events added behind the adult opt-in; `stats-events.test.ts` |
| STB-06 | MEDIUM | A restored WebGL context's repaint is unverified | `src/main.ts:694` only logs on restore | Playwright: `loseContext()` then `restoreContext()` in the village and in a battle; screenshot differs from black; no page error |
| STB-07 | MEDIUM | Thumbnails still use `toDataURL` | `src/presentation/render/assets.ts:341` | Thumbnails from `toBlob` or a shared atlas; longest task on the low profile not worse |
| STB-08 | LOW | First contentful paint on the 240 kbps profile not measured | `tools/perf/lowend.mjs:41,57` already has the profile | Run it on the production build; record the number in the ledger; set a budget test if above 5 s |
| SAV-06 | MEDIUM | The 10 KB/s throttled import was not run | — | Playwright with CDP throttling: a Keep 15 village import completes or resumes; recorded |
| OPS-01, SAV-08 | HIGH | First release mechanics: `MIN_CLIENT_BUILD` contract test against two builds; previous-client contract needs a tag | No git tag; `last-release.json` `released: false` | After the first `v*` tag (OWN-32), `previous-client-contract.mjs` runs in CI and passes |
| R3-12, R3-15, SCR-02, SCR-05, SCR-09 | LOW | Rows of the 2026-11-18 review still open (per-achievement server baseline among them) | `docs/audit/understand-2026-11-16/PROGRESS.md` | Each row done with a test or closed "accepted" with the owner's line |
| P2-01, P2-07, P2-13, P3-01, P3-02, P3-05, P3-11, P4-01, P4-03, P4-05, P4-09, P4-11, P6-16, P6-18, P7-17, P7-19, P7-20 | mixed | 17 rows of the 2026-11-16 pass not done (P7-18 is stale: SAV-11 `fbb7556` did it) | Same ledger | Each re-read against the merged tree; done, or moved to 7.2 or section 9 with the reason |
| Backend requests | MEDIUM | Gauntlet board (P5-02); offline dependent-timer queue drop | `docs/backend/REQUESTS.md` | Built with contract tests, or parked in writing |
| Game-theory requests | LOW | Alliance perks (G16); the "Ember" versus "Jade" league naming clash; Rally once per battle | `docs/game-theory/REQUESTS.md` | Decided and recorded; the naming clash fixed in `data/*.json` and 50 languages |
| Art requests | LOW | Squad orders on screen (2026-11-15); final notification icon (NAT-8); Art F23 (icon with a character) | `docs/art/REQUESTS.md` | Art session delivers; manifest registered |

### 7.2 Items that need a rules bump, a design, or an owner answer first

Do these in one bump after INT-03 (rules 12), not one bump each. Each needs `npm run rules:snapshot` first and the full balance suite after.

| ID | Sev | What remains | State of the gate today | Blocked by |
|---|---|---|---|---|
| GT-02 | HIGH | First-week dip. Rules 10 on `main` added a failing gate: casual Keep 4 at 0.88 stars, 54 % won (`campaign-gates.test.ts:159`, with a `continue` exemption at `:151`), "not owner-accepted"; explorer and hires fail the Keeps 3 to 7 lower bound at Keep 7 (0.48, 0.42) | `it.fails` at `campaign-gates.test.ts:159,168` | D13 (accept or fix); re-measure after INT-03 |
| GT-04 | HIGH | Newer warrior tiers below older ones: `TIER_KNOWN_BELOW` has 8 pairs on `main` | darwin measures properly and empties the list: arrives with INT-03; re-measure with chain loot | INT-03 |
| GT-07 | MEDIUM | One army best on every temper profile (`kits-tiers.test.ts:80` `it.fails`) | darwin's Watch lever fixes it at Keep 12: arrives with INT-03 | INT-03 |
| GT-03 | HIGH | Air family: Keep 12 stays under 40 % destruction | recorded, not gated | design |
| GT-05, GT-08 | HIGH | Regular Keep 15 at 1.38 stars against the 1.4 target (`campaign-gates.test.ts:205` or `:213` `it.fails`) | 1.2 gate passes | re-measure after INT-03 |
| GT-09 | MEDIUM | Trial ladder: largest step 50 points against a 15-point target (`trial-ladder.test.ts:19` `it.fails`); on darwin tiers 30 and 44 clear only on the alternate fortress | `it.fails` | design |
| GT-10 | MEDIUM | Optional: `deploySpread`, partial pay at 2 stars | EV < 1 gate passes | owner taste |
| GT-11 (fix half) | MEDIUM | Keep 8 base 0 falls to 'tanks'/'file' through one point. darwin re-measured: 1 of 4 bases, a base-generation lane, not combat | not gated | fix `basegen` for that lane inside the bump |
| GT-01, GT-12 | HIGH | Honor is not zero-sum: a lost defense costs nothing; generated-base wins earn full honor | unchanged (`defenseHonorLossShare` 0) | D2 |
| GT-06, ECO-04 | HIGH | Casual players lose more to raids than they loot (156 % in the 2026-11-20 audit); target proposed: casual ≤ 0.6, explorer ≤ 0.8 stolen per looted | not gated | D3 |
| Planned content | LOW | Twelve counters (about 0 points against their targets: 13 in `COUNTER_KNOWN_BELOW`), the Grand Sensei (needs a redesign), `KIT_KNOWN_BELOW` 21 on `main` (17 on darwin) | `golive-gate.test.ts:18,24` | design; players |

Known-open gates on `main` today, the machine-readable list: exactly 7 `it.fails` (`campaign-gates.test.ts:159, 168, 205, 213`; `kits-tiers.test.ts:80`; `trial-ladder.test.ts:19`; `rating-convergence.test.ts:162`), 0 `it.skip`, 0 `it.todo`, and 45 allow-list entries (`KIT_KNOWN_BELOW` 21, `TIER_KNOWN_BELOW` 8, `COUNTER_KNOWN_BELOW` 13, `HERO_KNOWN_BELOW` 3, army-lab `KNOWN_BELOW` 0). The release target is that each one is either gone or carries an owner-accepted line in `docs/DECISIONS.md`.

## 8. Owner decisions

D1 to D8 are from BEAST MODE section 2.9 and none is recorded in `docs/DECISIONS.md`. D9 to D13 are new.

| # | Decision | Blocks | Default in code until decided | This audit recommends |
|---|---|---|---|---|
| D1 | How far back a time-window claim may be dated while idle | SAV-12, SEC-05 | 12 h | Keep 12 h for launch; build the device heartbeat after soft launch if abuse shows |
| D2 | Should a lost defense cost honor; should generated-base wins earn honor | GT-01, GT-12 | No loss; full honor | A small loss (10 to 20 % of the attacker's gain) and half honor from generated bases, measured in the campaign first |
| D3 | How much of their loot casual players may lose | GT-06, ECO-04 | Unbounded | Casual ≤ 0.6, explorer ≤ 0.8 as proposed |
| D4 | A duplicate Season Scroll receipt: refund, or credit next season | ECO-01 | Refused for support to refund | Keep the refusal |
| D5 | Certificate pinning | SEC-16 | None | None at launch |
| D6 | Under-18 cap currency | ECO-06 | USD with `USD_RATES` | Local money from the store's price where the store reports it |
| D7 | Crash reports opt-in or first-launch ask; Sentry project, region, routing | STB-12, OPS-02 | Opt-in, off | Ask once at first launch in a neutral dialog; without it the crash-free rate cannot be measured at all |
| D8 | `REQUIRE_SERVER_VILLAGE` on at launch or after a window | SEC-01 (the only BLOCKER in the ledger) | Off; production warns | On at launch: there are no existing players to migrate |
| D9 | Which rule set is rules 10 | INT-03 | `main`: chain loot | `main`'s stays 10; the branch's becomes 11 |
| D10 | Music branch: merge or park | INT-06 | Unmerged | Merge if the bundle budget holds |
| D11 | Rampage versus wreck chains | INT-07 | Wreck chains on `main` | One counter; port fires and loot bursts only |
| D12 | Repository public or private; licence | INT-11, REPO-12 | Public, no licence | Private until launch |
| D13 | Casual Keep 4 dip (0.88 stars, 54 % won) under rules 10: accept or fix | GT-02 | Recorded as a failing gate | Fix: the first week decides retention; do not ship a known first-week regression |

One more recorded default to confirm: blueprint NAT-7 chose that a fresh iOS install starts signed out (as on Android). A player without a linked sign-in who deletes the app loses the online account on that phone. Confirm or reverse in `docs/DECISIONS.md`.

## 9. What code cannot close

### 9.1 Device, staging and store evidence for items whose code is done

| Evidence needed | Closes | How |
|---|---|---|
| Both store sandboxes: buy, cancel, pending, restore, refund, reversal, Ask to Buy, interrupted payment, duplicate Scroll, launch replay | ECO-05, ECO-09, N24-ECO-1 to 4, GLOBAL-001, GLOBAL-007, OWN-10, OWN-22 | `docs/store/TESTING.md` "Native checks"; one dated line per case with build and phone |
| Device matrix on a release build: 2 GB Android Go, 3 to 4 GB Android, 2019-class iPhone, current phones; cold start ×50, 30 min memory, thermal, battery, renderer kill, 12 h background | STB-11, OPS-03, STB-04, STB-07, SAV-14, R03, OWN-21 | `docs/store/DEVICE_MATRIX.md` results table |
| Kill, reinstall, restore, second device, storage eviction; link conditioner at 500 ms and 5 to 20 % loss; a real 3G phone | SAV-15, SAV-16, SAV-06, R01, R02, GLOBAL-008 | Test log |
| iOS interruptions (Control Center, call, Siri), pause without `visibilitychange`, audio resume, Larger Text and Android font scale | UX-11, STB-09, UX-05, UX-08 | Device run, then code if anything fails |
| Android debug APK without Firebase ×10 launches; iCloud restore to a second iPhone; sign-in inside the WebViews under the CSP | STB-01, SEC-11, SEC-10 | Device run |
| Staging: forced error shows TypeScript lines in Sentry; live `.map` returns 404; release health shows a crash-free rate; kill-switch drill; load test `--mix` at 10× | OPS-02, STB-02, STB-05, OPS-09, SEC-08, OWN-16, OWN-17 | Staging records in `docs/store/RELEASE.md` and `PVP_ROADMAP` step 46 |
| Rollback and hotfix rehearsal; a second reader of the rollback plan | OPS-05, SEC-09, OWN-31 | Times recorded |
| Xcode archive: privacy report lists the manifest; Swift and Java actually compile (none of the native code written since 2026-11-21 was compiled) | OPS-10, SEC-11, OPS-03, NAT-1 to NAT-8, OWN-13 | First `ios-testflight.yml` run; first signed AAB (OWN-12) |
| Players: silent first-time playtest with 5 strangers; closed beta; soft launch against kill lines; meta watch | GT-14, GT-15, GT-17, OWN-23, OWN-24, OWN-25, every model-player number | `docs/store/PLAYTEST.md`, `SOFT_LAUNCH.md` |

### 9.2 Owner steps

`docs/store/OWNER_CHECKLIST.md` section 6 holds OWN-01 to OWN-35 with what the code already prepared and the evidence that closes each. None is done. The ones that block a first store build, in order:

1. OWN-01 publisher, bank, tax. OWN-02 trademark search for "Kagemura".
2. OWN-03 final bundle id (`APP_ID`): today every build would upload as `com.toadstoolkingdoms.app`, which Google Play never lets change.
3. OWN-04 the 18 empty facts in `public/legal-config.js`; OWN-05 lawyer review, `UNDER13_MODE`, EU positions.
4. OWN-06 domain and hosting; OWN-15 staging and production servers; OWN-30 a real backup and one restore (the nightly "drill" has never made a backup: REPO-4).
5. OWN-07 to OWN-14 store accounts, forms, products, signing keys, OAuth clients; OWN-12 and OWN-13 first signed builds.
6. OWN-17 to OWN-20 Sentry, alerts, on-call, support mailbox, community channel.
7. OWN-21 to OWN-27 devices, sandbox tests, closed testing (Play needs 12 testers for 14 days), playtest, soft-launch plan, native review of 49 machine-translated languages, screenshots.
8. OWN-28, OWN-29, OWN-32 to OWN-35 territories, app links, release tag, offline promise, the old Toadstool Kingdoms site, yearly deadlines.

Still open from the 2026-11-05 worldwide audit, all waiting on the same evidence: GLOBAL-001 (Play Billing in a signed build), GLOBAL-006 (age rules per market), GLOBAL-007 (real storefront prices), GLOBAL-008 (Android recovery sign-in on a device), GLOBAL-015 (live legal pages), GLOBAL-017 (signed Play upload), and risks R01 to R10.

## 10. The Go/No-Go gate today

From the Masterclass. A blank is a no.

| Gate line | Code state on `main` | Evidence state | Today |
|---|---|---|---|
| Crash-free sessions ≥ 99.5 % in beta, symbolicated | Done in code; NAT-3 crash loop fix unmerged | No beta, no Sentry project (D7) | NO |
| Save, kill, reinstall, restore, two devices | Done in code | SAV-15, SAV-16 not run | NO |
| Every purchase path with a real transaction | Done in code | No sandbox run (ECO-05) | NO |
| Receipts server-validated, rewards exactly once | Done in code, tested on Postgres | Sandbox refund and replay not run | NO |
| Release build on the oldest device, stable frame pacing | Low profile exists; emulation only | STB-11 not run | NO |
| First run tested by 5 strangers | Protocol written; RUN-1, RUN-2 unmerged; Keep 4 dip open | Not done | NO |
| Economy model reviewed | Free-player model only (ECO-03) | D3 open | NO |
| Bot or solver completes all content | Trials 1 to 60 cleared; DATA-1 and DATA-2 (two unreachable achievements) unmerged | — | NO until INT-02 |
| No dominant strategy above threshold | GT-04, GT-07 fixed only on a branch; GT-03 open | No beta meta | NO |
| Network failure paths clear and recoverable | Done in code | Link-conditioner runs open | NO |
| Privacy policy, consent, data safety, age rating match behaviour | Manifest fix NAT-1 unmerged | Legal facts empty; forms not filed | NO |
| Store metadata and screenshots accurate | Copy exists in 50 languages | No store-configured build | NO |
| Debug menus and test keys gated | Done; REPO-11 guard unmerged | Release-build check on a device | NO |
| Kill switches tested in production configuration | Done in code | No staging drill | NO |
| Hotfix rehearsed, day-0 patch ready | Workflows exist; CI red at random (CI-01) | No rehearsal | NO |
| Dashboards, alerts, on-call | Rules and runbooks exist; DB-5 (three alerts cannot fire) unmerged | No pager, no rota | NO |
| Retention gates defined, soft launch meets them | Plan written | No launch | NO |
| Support channels and known-issues list | Templates exist | No mailbox | NO |
| Signing keys backed up in two places | — | No keys yet | NO |
| Rollback plan read by a second person | Written | Not read | NO |

After Phases A to D the code column is a yes on every line. The evidence column is the owner's and the testers'.

## 11. Work-item index (machine-readable)

| ID | Sev | Kind | Who | Phase | Depends on | Title |
|---|---|---|---|---|---|---|
| CI-01 | HIGH | CODE | code | A | — | Tutorial timer turns CI red at random |
| INT-01 | BLOCKER | OWNER | owner | A | D9, D10, D11 | Freeze `main`, record the landing order |
| INT-02 | BLOCKER | CODE | code | A | INT-01 | Merge feynman: 62 blueprint fixes, migrations 0050 and 0051 |
| INT-03 | BLOCKER | CODE-RULES | code | A | INT-02, D9 | Merge darwin; its combat change becomes rules 11 |
| INT-04 | HIGH | CODE-RULES | code | A | INT-03 | FUZ-2 touching walls, in the same bump |
| INT-05 | LOW | CODE | code | A | INT-02 | Merge cori: Jade batch labels |
| INT-06 | LOW | CODE | owner, code | A | D10 | Music branch: merge or park |
| INT-07 | MEDIUM | DESIGN | owner, code | A | D11 | Rampage duplicates wreck chains |
| INT-08 | MEDIUM | CODE | code | A | INT-02 to INT-07 | Translate English-only keys; finish API-3 and RUN-2 texts |
| INT-09 | MEDIUM | DOCS | code | A | INT-02 | Closure records; one ledger; `docs/OPEN.md` |
| INT-10 | HIGH | OWNER | owner | A | — | Protect `main` |
| INT-11 | HIGH | OWNER | owner | A | D12 | Repository visibility and licence |
| INT-12 | LOW | DOCS | code, owner | A | — | Review or delete 15 stale branches |
| R10-1 | HIGH | CODE | code | B | D13 | Casual Keep 4 gate switched off without owner acceptance |
| R10-2 | MEDIUM | DOCS | code | B | INT-09 | Rules-10 closure record; `bestChain` in the protocol doc |
| R10-3 | MEDIUM | CODE | code | B | — | Chain loot line shown when the chain added nothing |
| R10-4 | MEDIUM | CODE | code | B | — | No test on the paths that pay chain loot |
| R10-5 | LOW | CODE | code | B | — | Verdict line contradicts a failed Trial or missed stake |
| R10-6 | LOW | CODE | code | B | — | Hard-coded "×" and English quotation marks |
| R10-7, R10-8 | LOW | DOCS | code | B | — | Record two accepted risks |
| RT-2 | MEDIUM | CODE | code | B | INT-02 | Command log stores whole client bodies (about 10 GB a day per account) |
| RT-1 | LOW | CODE | code | A | INT-02 | Battle records keep client fields (FUZ-5 on the branch) |
| RT-3 | LOW | CODE | code | A | INT-02 | Prototype keys pass existence checks (FUZ-1, FUZ-6 on the branch) |
| RT-4 | LOW | CODE | code | B | INT-02 | Hostile device saves: throws, unclamped values, quadratic queue |
| BP-73 | mixed | CODE | code | A | INT-02 | The 73 blueprint findings of section 4.1 (62 fixed on the branch) |
| BP-partial | MEDIUM | CODE | code | B | INT-08 | API-1, API-3, API-6, RUN-2, A11Y-2 remainders |
| P2-12 | HIGH | CODE | code | C | INT-02 | Server bot raids for held villages |
| OPS-01 | HIGH | CODE | code | C | OWN-32 | First-release version mechanics and previous-client contract |
| SEC-06 | MEDIUM | CODE | code | C | — | Reserved words in 42 more languages |
| SAV-05 | MEDIUM | CODE | code | C | — | Test for reports-before-match |
| SAV-06 | MEDIUM | CODE | code | C | — | Throttled import run |
| ECO-03 | MEDIUM | DESIGN | code | C | — | Jade model for paying players |
| GT-11a | MEDIUM | CODE | code | C | INT-03 | Machine-visible Keep 8 gap; telemetry events |
| STB-06 | MEDIUM | CODE | code | C | — | Verify repaint after WebGL restore |
| STB-07 | MEDIUM | CODE | code | C | — | Thumbnails without `toDataURL` |
| STB-08 | LOW | CODE | code | C | — | Measure first paint at 240 kbps |
| N24-UX-3 | LOW | CODE | code | A | INT-03 | Short Graphics label (on darwin) |
| N24-UX-4 | LOW | CODE | code | C | INT-03 | Remaining ICU plurals, `data.json` included |
| RT-L2 | LOW | CODE | code | C | — | Referral reward needs a server-held, progressed village |
| LEDGER-16 | mixed | CODE | code | C | INT-03 | 17 rows of the 2026-11-16 ledger and 5 review rows |
| REQ-B | MEDIUM | CODE | code | C | — | Gauntlet board; offline dependent-timer drop |
| REQ-G | LOW | DESIGN | code | C | — | Alliance perks; Ember/Jade naming; Rally once per battle |
| REQ-A | LOW | CODE | art | C | — | Squad orders art; notification icon; character icon |
| GT-02 | HIGH | DESIGN | code | D | D13, INT-03 | First-week dip, casual Keep 4 |
| GT-03 | HIGH | DESIGN | code | D | INT-03 | Air family at Keep 12 |
| GT-04 | HIGH | CODE-RULES | code | A | INT-03 | Tier order (fixed on darwin) |
| GT-05 | HIGH | DESIGN | code | D | INT-03 | Regular Keep 15 at 1.38 of 1.4 stars |
| GT-07 | MEDIUM | CODE-RULES | code | A | INT-03 | One army wins (fixed on darwin at Keep 12) |
| GT-09 | MEDIUM | DESIGN | code | D | INT-03 | Trial ladder step size |
| GT-11b | MEDIUM | CODE-RULES | code | D | INT-03 | Keep 8 base lane in `basegen` |
| GT-01 | HIGH | DESIGN | owner, code | E | D2 | Honor model |
| GT-06 | HIGH | DESIGN | owner, code | E | D3 | Casual loss versus loot |
| SEC-01 | BLOCKER | OWNER | owner | E | D8 | `REQUIRE_SERVER_VILLAGE` rollout |
| SAV-12 | LOW | DESIGN | owner, code | E | D1 | Idle backdate window |
| STB-12 | MEDIUM | OWNER | owner | E | D7 | Crash-report consent and Sentry setup |
| ECO-05 | HIGH | DEVICE | owner | F | OWN-10, OWN-12, OWN-13 | Store sandbox purchase tests |
| STB-11 | HIGH | DEVICE | owner | F | OWN-12, OWN-13 | Device matrix |
| SAV-15, SAV-16 | LOW | DEVICE | owner | F | signed builds | Reinstall, restore, network handoff |
| UX-11 | LOW | DEVICE | owner | F | signed builds | iOS interruptions |
| OWN-01 to OWN-35 | — | OWNER | owner | F | — | `docs/store/OWNER_CHECKLIST.md` section 6 |
| GLOBAL-001, 006, 007, 008, 015, 017; R01 to R10 | HIGH | OWNER | owner | F | — | `docs/store/WORLDWIDE_AUDIT.md` |

## 12. Process findings (Why Games Fail From Within)

These are causes, not symptoms. Fixing them is cheaper than another audit.

| ID | Failure mode from the book | Evidence here | Antidote |
|---|---|---|---|
| PROC-1 | Integration failure: work that is "done" but not in the game | Six parallel lines from one commit; five unmerged for 6 to 11 days; a later session re-did an unmerged feature (wreck chains after Rampage) and re-used a rules number | One integration session after every work session; no session starts from `main` while a finished branch is unmerged; INT-10 |
| PROC-2 | A trunk that is not kept playable | `main` red 43 % of runs (REPO-1) and red today; "main has not deployed since 2026-11-21" was found once already (N24-OPS-2) | Required checks on `main`; the flake fixed first (CI-01) |
| PROC-3 | Feature creep ahead of blockers | Chains, Rampage, music and warrior frames were built while the only BLOCKER (SEC-01) and every owner step stayed open | A written cut line: until Phase A to D are done, only items in section 11 |
| PROC-4 | Designer blindness: own tests stand in for players | Every balance number comes from model players; no stranger has played; 7 failing gates are carried as "known" | OWN-24 before any further balance pass; D13 |
| PROC-5 | Audit sprawl | Five audit documents and three ledgers; required reading passed 55 000 words (REPO-8); this document is the sixth | After INT-02, `docs/OPEN.md` is the only list; this document's items go into a ledger it parses (INT-09); no new audit until the list is short |
| PROC-6 | Evidence not kept with the claim | BEAST MODE's lane reports and probe scripts were never committed (X-3); 2026-11-20 repro tests were deleted | Reproducers committed under `docs/audit/<pass>/evidence/` with the document that cites them |

## 13. Method and limits

- Read: the five supplied documents in full or by structure (BEAST MODE through its ledger, which is the newer statement of the same items); `CLAUDE.md`, `AGENTS.md`, `docs/STATUS.md`, both ledgers, the tail of `docs/store/WORLDWIDE_AUDIT.md`, `docs/store/OWNER_CHECKLIST.md`; the unmerged branches' ledgers and closure records.
- Ran on `d4ba626`: install, lint, build, server typecheck and build, i18n check, version guard, store preflight, the unit suite; `git merge-tree` trial merges of five branches; GitHub run and log queries.
- Three read-only auditors re-checked today's code: the rules-10 delta, the carried open items, and a fresh red-team pass over the command boundary, server endpoints and save loading. Their scratch tests were removed from the tree; reproducers that matter are in `docs/audit/release-2026-12-06/evidence/`.
- Not done: no file outside this audit's own documents was changed; no branch was merged; nothing ran on a phone, in a store sandbox, against Postgres or Redis, or with a player. The 73 blueprint findings were spot-checked on `main` (6 of them), not all re-reproduced; their branch-side fixes were read from closure records, not re-tested. The 15 stale branches were counted, not read. The conflict counts are from `git merge-tree` and say nothing about semantic conflicts that merge cleanly.
- Nothing in this document establishes release readiness.
