# Progress ledger: the 2026-11-16 replayability, game-theory, economy and publishability pass

The agent prompt is `docs/prompts/BEAST_MODE_2026-11-16.md`; this is its section 3.9 ledger. One row per work
item: status (`todo`, `doing`, `done`, `reverted`, `skipped: no longer true`, `open: needs owner`), the commit,
the before and after numbers, new or changed locale keys, and notes for the next session. A session that starts
reads this first; a session that runs out of context writes its state here before stopping.

Branch: `claude/magical-cray-wkpcl1`. It merged `origin/main` at `0c5eeb7` ("Harden game economy and battle
exploit handling", a partial fix of XPL-03/05/06 and the Trial `startDamage` refusal made by another session).

**Release note for every phase of this pass:** until the pass's last stored field has landed, no build of this
branch is released and no server holds villages written by it (section 3.2).

## Baseline (P0-01)

`npm ci` then `npm test` at `bb08e62` (main merged), Node 22.23.4, no Postgres: 204 files passed, 1 failed, 1
skipped; 1,939 tests passed, 1 failed, 19 skipped. The failure was main's `0c5eeb7`: the import refused to
confirm a verified purchase whose save relabelled its product, so the provenance test (written in that same
commit) expected 3,300 Jade and got 2,000. Fixed in Phase 0 (confirmation by transaction id; worth from the
server's own row). The prompt's baseline (205 files, 1,934 tests) predates `0c5eeb7`.

## Items

| Item | Status | Commit | Before → after | Locale keys | Notes |
|---|---|---|---|---|---|
| P0-01 | done | 80d180d | 205 files/1,934 tests at 9bf76af → 204 passed + 1 failed (main's 0c5eeb7) → fixed |  | Baseline above; main's import regression fixed in the Phase 0 commit |
| P0-02 | done | 80d180d | deploy check failed on ar/community.html → passes all 49 translated languages of a local build (vite preview) |  | tools/release/page-language.mjs; test in release-tools.test.ts |
| P0-03 | done | 80d180d | Postgres suites: 3 consecutive runs, 66 files / 692 tests each, 87-94 s, all green (local Postgres 16 + Redis 7, --maxWorkers=2) |  | 30 s test/hook timeout only when TEST_DATABASE_URL is set; --maxWorkers=2 in deploy.yml and server.yml. Not done: a template schema per worker (not needed for green). Not shown here: that the old 5 s limit fails on this machine |
| P0-04 | done (cause not found) | 80d180d | det.ts: Node 22.23.4, Node 24.22.3 (Dockerfile pin; also today's latest 24.x), 24.22.3 --no-turbofan --no-maglev, 24.22.3 --no-turbofan --no-maglev --no-sparkplug, 24.22.3 --jitless (bundled with esbuild) and 22 --jitless: all byte-identical to det-node22.txt (md5 231afcfc…). matched Keep 8 lag 0 = 2.167 |  | No engine fault found on any compiler tier of the pinned Node. .node-version (24.22.3) read by every workflow; Dockerfile pins the same (test). matched.test.ts asserts levels and opponent Keep before stars and prints each battle's hash. New pins tests/gameplay/battle/matchmaking-pins.test.ts, run a second time in CI with --no-turbofan --no-maglev. tk_desyncs_total alerts already existed. Step 6 (the 2.2 gate's one-star margin) is P4-08: not widened. Could not run: the GitHub runner itself (no Actions access from here) |
| P1-01 | done | 12561ca | premium Scroll, 20 tiers unlocked unclaimed, season roll: Jade +0, Coins +0 → every unclaimed free and premium tier granted at the roll, premium recorded on the purchase (refund takes it back), overflow reported, pass.lastSeason shown in the welcome back | ui:welcome.scrollEnded | Introduced the pass's one SAVE_VERSION bump (24). Save v24 also carries stats.timedUpgradesDone (P1-08) and keepReachedAt (P1-21); repairStats fills any STAT_KEYS counter on every load, so later counters need no second bump. NO BUILD OF THIS BRANCH MAY BE RELEASED until the pass's last stored field lands (section 3.2) |
| P1-02 | done | f82f2fd | the same look every season; an owner's look tier granted nothing while the estimate listed it → 8 seasonal looks by season number, repeatJade 60 for an owned one, estimate leaves owned looks out | data:cosmetics.hallSkins.{crimson_maple,snow_pine,indigo_tide,jade_bamboo,plum_blossom,golden_harvest,storm_cloud}.name | docs/store/LISTING.md reworded (no single look named) with a test against pass.json; docs/store/<code>/LISTING.md still name the Lantern Festival look: re-translate in the Phase 1 translation batch. Free Jade added: at most 60 a season, only for a returning Scroll buyer |
| P1-03 | done | c95cb86 | player doing everything reached tier 30 on day 19; 36% of points paid nothing → every 300 points past tier 30 pay 3,000 Coins + 3,000 Provisions × Keep scale, at most 17 a season (51,000 each at scale 1 against the free track's 90,000) | ui:pass.bonus.title, ui:pass.bonus.detail | No Jade; not in passPremiumValue. Not measured with r1.mjs (that harness hard-codes the audit's pass data); the bound against the free track supply is a test |
| P1-04 | done | 4c53e56 | four huts: offer fired for a 1,000-Jade hut with 650 Jade → no offer with four huts; two and three as before |  | canHireArtisan reads the bundle's Jade from offers.json |
| P1-05 | done | 452e090 | second half (after P3-08): supplies as top-ups now 1,696 (K3) to 6,057 (K15) Jade, so the guard is on at Keeps 3, 5, 10, 15: the Scroll shows 260 Jade and lists the supplies by amount (before the re-curve Keep 3 showed 1,407) |  | pass.json estimate {defaultPace 0.6, minDaysForPace 3, guardPackMultiple 6}. Second half after P3-08: re-check the supplies' price and the guard |
| P1-06 | done | 6dae78d | trialcap (raid bots' mix, maxed Keep 15, bot plan, hero; 2+ stars in ≥4 of 8 fortress/seed combos, every 2nd tier): growth 0.06 → last 58 (60: 2/8, 62: 2/8, 64: 1/8, 66: 0/8); 0.03 → 58 (62: 3/8, 64: 2/8); 0.02 → 58 (62: 3/8, 64: 2/8, 66: 0/8). Shipped 0.02; trial_walker [5,25,60,100] → [5,25,40,53]; taskMaxGrowth 1.1236 → 1.0404; rewards past tier 60 +0.3%/tier | messages:ui.an_endless_ladder… (changed) | The ladder's real wall is a maxed Keep 15 fortress at tier 60 (2/8 at zero growth): growth is not what ends it; a stronger Keep 15 army (Phase 4, mastery ranks) would. 'No top' line replaced by a true one reading the numbers from data. Reachability test tests/gameplay/balance/achievements-reachable.test.ts (TRIAL_CAP 58). Script: /tmp/claude-0/scr/trialcap.ts (not committed; same method as scripts/pacing/trialcap.mjs) |
| P1-07 | done | 6dae78d | Ironclad only ever on Open Courtyard (0 walls), doubled with Elite every 10th tier → Ironclad on Walled Keep tiers (offset 2), no tier with two modifiers in 1-120, three rival-temper modifiers | data:trials.modifiers.rival_*.{name,description} | trials.test.ts modifier pins restated (authorised) |
| P1-08 | done | ccc6272 | collect target vs a maxed village's hourly output: Keep 3 8,000 (2.1 h) → 23,000 (5.9 h); Keep 8 23,000 (0.4 h) → 340,000 (6 h); Keep 12 35,000 (0.08 h) → 2,500,000 (5.9 h); Keep 15 44,000 → 11,000,000. Upgrade tasks: 10 wall levels counted → 0 (stat timedUpgradesDone, save v24) |  | ofDailyProduction 0.25 with base/perHall as the floor; targets rounded to 2 significant digits without log10. Not run: scripts/retention/r1.mjs (that harness reads the audit's data shape) |
| P1-09 | done (mostly no longer true) | b0aeb17 | Revalidated: the device already showed the end date translated (de '21.11.2026, 00:00 UTC', ja, ar) through message-parameters kind utcBare; it relied on Date.parse of a truncated English date → read exactly by a regex (utcFragment in locales/runtime.ts), tested with Date.parse disabled |  | No new string. The reminder still carries the canonical English; delivery formats it (the prompt's 'pass the timestamp' was effectively already the design) |
| P1-10 | done | 2949be2 | 14 store products incl. the retired offer_rebuild → 13 (store.json storeProductIds, Products.storekit, SHIPPING table) |  | Confirmed nothing was sold: no store listing exists (SHIPPING section 6, owner steps open) and the offer rule has been retired since the re-audit. The retired offer rule stays in offers.json (grantPurchase of an old test record still works) |
| P1-11 | done | 0a99f87 | Keep 1 village cleared Trial 1-40 with startDamage and no army; a level-9 hero at Keep 1 three-starred Trial 1 → both refused (INVALID_BATTLE), also through replayVillage |  | sanitizeBattleSetup (village.ts): whitelist seed/base/army/levels/reinforcements/mastery, infiltration forced, hero = heroFor at most at its level, startDamage dropped; used in trialEnd, bountyEnd, rematchEnd, groveBattleEnd, abandonBattle, ticketless battleEnd. Trial clear, Bounty step and rematch win need warriors. 8 old tests deployed off the points: moved to pointDeploys (tests/gameplay/sim/helpers.ts) |
| P1-12 | done | 0a99f87 | 20 alternating commands on two old Bounty occurrences paid 700 Jade → refused |  | battleBegan(): record.at bounded below by battle length + raids.battleResumeHours (72; an interrupted Alliance War attack settles after the war, online-authority test). bountyEnd refuses an occurrence older than the stored one. rematchEnd and groveBattleEnd bounded too |
| P1-13 | done | 0a99f87 | forged save: 500 Jade → 280,500 after two commands; 3,000,000 seasons 9.1 s → stipend refused (main 0c5eeb7), topUp/armyPaid stripped, timer cost clamped, at most seasonCatchUpMax (2) chests, season 0 settles in ms |  | ranks.seasonCatchUpMax 2 (honest: a long absence pays the last two seasons, not every month); validateVillage: season integer ≥ 0, grove.settledWeek integer; settleRaids starts near now |
| P1-14 | done | 0a99f87 | Provisions −2,000 + 500 Jade → 0 + 500 Jade via top-up/train/cancel → top-up refused while a needed resource is negative |  |  |
| P1-15 | done | 0a99f87 | hero-only battleEnd was practice (free Next), hero-only abandon kept opponent+seed → both lost attacks (honor, shield, scout) |  | Server attack() forfeit was done in main 0c5eeb7. DZ-3 test restated (authorised: P1-15 changes the rule it pinned) |
| P1-16 | done | adbc983 | client picked tomorrow's chest (57 tries); main's 0c5eeb7 drew server entropy but the game never learned it and the log kept the client's value → outcome carries chestSalt, game applies it (setChestSalt), log keeps the replayed command |  | hello feature chest-entropy; docs/PROTOCOL.md 'Exploit fixes 2026-11-18'; contract test. main's attacks-economy chest test was vacuous (its batch reused seq 1-4, nothing applied): fixed with its own device |
| P1-17 | done | 6dae78d | Math.pow growth and floor(log2) rewards → repeated multiplication, exact log2 for powers of two, floor with 1e-7; rewards at tiers 2/4/16/32/64 pinned (550, 600, 4,900, 82,728, 3,886,154) |  | Trial bases change for tiers past 60 and modifier tiers: the server replays trialEnd with its own trialBase, so server and game deploy together (REQUESTS) |
| P1-18 | done | 0a99f87 | 3 Jade bought 50 Coins that stayed → the top-up buys Provisions for a Provisions-paid action |  |  |
| P1-19 | done | adbc983 | upgrade dated 11 h back started 11 h back → starts at now − 10 min (MAX_TIMER_BACKDATE_MS); other commands keep 12 h |  | Backend decision recorded in REQUESTS.md and PROTOCOL.md: the conservative bound. Cost: a timer command queued offline for hours is corrected on sync. Three tests that pinned the old bound or synced 6 h late restated (authorised: this item changes the rule) |
| P1-20 | done | adbc983 | missed stake shielded the defender 14-16 h and exhausted its stores; lost raids gave unlimited honor → no shield/exhaustion without loot; ≤ 40 honor per attacker per defender per UTC day |  | balance-round2.test.ts |
| P1-21 | done | 989ac53, 87bff7f | setProfile(null) unlocked a minor; donate 1.5 ok; groveBattleEnd trusted base and target → refused / rebuilt from enemyGrove |  | Left for the save bump (Phase 1 honesty batch): bountyEnd's Keep − 1 fortress choice needs the time the Keep finished (a stored field) |
| P1-22 | done | adbc983 | shared replay setup.mastery copied unchecked → dropped unless features.mastery; hero validated |  |  |
| P2-01 | partial | 8b072ca | per raid (typical raider, 24 raids a cell, storages half full; /tmp/claude-0/scr/def_live.ts reads the live record): net K5 lvl1/b0/b50/b100 −58/−37/−58/−71k → −23/−6/−6/−4k; K9 −940/−593/−469/−441k → −940/−482/−25/+33k; K12 −3823/−2032/−1776/−1682k → −3823/−1095/−184/+64k; K15 −22.5/−13.8/−10.7/−9.8M → −22.5/−8.3/−1.2/+0.15M. Full storages: caps base −9/−30/−196/−1077k. Daily (def_daily, one visit, live rules): K9 loss/day 0.90/0.64/0.19/0.16M; K12 3.89/1.75/1.06/0.81M; K15 21.9/8.2/4.0/3.3M (old: maxed K15 lost 29% more than caps−2). Max base reward/day (4 visits) K12 0.41M vs ~6.7M regular raid loot (6%), K15 3.4M vs ~25M (14%) |  | Criteria 1, 2, 4, 5, 6 hold. Criterion 3 NOT met (caps base within ±10% of a hold): half-full storages K5 −38%, K9 +28%, K12 +15%, K15 +5%; full −37..−45%; shareOfRaidLoot 0.15 kept (lowering it pushes the full-storage case further negative). Review 2026-11-18: PvP hold reward now once per attacker per defender per UTC day (e3faea0) |
| P2-02 | done | 8b072ca | raider a point mass at Keep−1's weakest at campaign honor, Keep+1 above 350×Keep honor → strength uniform over Keep−2..Keep−1 at every honor; never above the defender's Keep (test at honor 0/1,500/4,300/6,000, Keeps 5/9/12/15) |  | raids.test 'get stronger as the defender climbs' restated (authorised: this item changes the rule) |
| P2-03 | done | b8791c1 | avg destruction vs caps-1 bases, line/air/shadow-siege: K8 49/29/39%, K12 53/32/29%, K15 67/38/49%; all 20-85%. Air raid without anti-air: K8 29→47%, K12 32→57%, K15 38→97% |  | Keeps 1-6 keep the line only |
| P2-04 | done | 0c27555 | fortress: held K9-15 45%, stolen/looted 0.55x rusher, Keep 12 1.15x rusher (gates 37%, 0.62x, 1.25x) |  | KNOWN FAILING PS-1 replaced. Model keeps its last 10 raid records. CARRIED RED into Phase 3: regular K3 0.83★ + K3 cliff, casual K4 0.86★, defender K7 0.88★, casual K8 3★ 59% |
| P2-05 and P2-06 | done | 64b32b4 | share of stored resources lost (away.ts): 30 days away K9 30% full 96.6% → 24.9%, K12 93.7% → 15.9%; same for 3 and 7 days; full storages 7.5% / 4.8% |  | maxRaidsPerCatchUp 24→3; exhaustion window 24→36 h; round2-rules exhaustion test restated (authorised) |
| P2-07 | partial | ace7673 | 3★ rematch vs a normal raid (lost raids, 30% full): K5 0.33x→0.76-0.81x; K10 0.28x→0.81-1.26x; K12 0.26x→0.73-1.08x; K15 0.46x→1.07-1.96x; at 2.5★ 0.61-1.63x |  | recoverShare 1.0 (not 0.75). 3★ at Keep 5 pays 0.76-0.81x a normal raid with storages 30% full (target: a little more): NOT met at Keep 5; met at 10-15 for the typical case. Review fix e3faea0: Coins/Provisions only, capped at 2x storage loot cap, no future-dated records. Note (review #9): a lost bot raid + 3★ rematch now breaks even minus the army |
| P2-08 | done | 14c8a88 | two-star stake EV (regular, raid-weighted K5-15, bot plan) 0.658→0.777, three-star 0.131→0.184; casual 0.755→0.892; 80% hitter 0.88→1.04 |  | bot plan gains at Keeps 5 and 9 (regular), 5/14/15 (casual) |
| P2-09 | done | 822033b | bonus / avg raid banked, regular: K5 22.3→17.9%, K10 4.8→11.3%, K12 1.6→8.5%, K15 0.7→18.4%; all K5-15 within 6.8-18.4% |  | Keeps 5-15 6.8-18.7% (regular). Casual at Keep 5 (Cedar) 4% < 5%: gate is on the regular model's league. Storm/Ember/Obsidian 0.095 after the final campaign (37cebf3^) |
| P2-10 | done | e4266cd | deliberate-loss strategy (lose four, then raid) loot per army vs straight: K9 0.62x, K12 0.60x, K14 0.51x |  | device only; review fix e3faea0: deployment measured against camp housing (one-warrior armies no longer count); not re-measured per hour |
| P2-11 | done | fc1c03d | fee / mean offer K5 4.82→1.93%, K9 1.56%, K12 1.60%, K15 3.32→1.88% |  | review fix e3faea0: priced from Keep/army/research only (server and device share them); same fees at Keeps 5/9/12/15 |
| P2-12 | open | bb33c72 |  |  | NOT BUILT: design in docs/backend/REQUESTS.md. Online, defense does nothing until it ships |
| P2-13 | skipped | bee66b1 | regular and casual Keep days unchanged (0%) with towers/support payable in Provisions |  | optional; reverted: the model player never pays in Provisions, so the pace could not be measured (review #6) |
| P2-14 | done | 5371905 | fortress Keep 12 day 66 (1.34x rusher) without crew → 57.6-59 (1.15-1.17x) with crew 2; Keep 15 222.6 → 137.6-140.6. Regular Keep 15 day 114 |  | support joins the crew; second builder queue is P6-12 |
| P2-15 | done | 5364aed | first raid (Dojo 1, one role) carried 85% → 100%; one-role army at Keep 5 still 85% |  | result screen reads record.carry; showing the share before the raid is P6-13 |
| P3-01 | partial | 5e40d90 | casual K5→6 26→10.0 days; longest casual stretch ≤K10 18.7 d; casual K15 246→184; regular K15 113.2 |  | final campaign: casual K5→6 10.0 d (at the floor), K6→7 23.7 d > 21: not met with Phases 2+3 together (review #5) |
| P3-02 | partial | 7b180b3 | casual K6 day 16.7 (gate 25) ✓; longest casual stretch ≤K10 23.7 d (gate 21) ✗; casual_hires K15 134.4, casual_queues 111.4 |  | CARRIED RED into Phase 4: casual K6→7 23.7 d, regular K15 1.15★, casual K10 3★ 54.5%, defender K3 0.83★ |
| P3-03 | done | 294182b | regular K15 113.2→101 (4-day cap; 3-day would go under 100); casual K15 184→174.4 |  | collector keeps producing while upgrading |
| P3-04 | done | 00cc1ef | first hour 5→7 raids, Keep 3 at minute 58→44 (firsthour.mjs); browser 360×640 fresh sandbox village: raid step at 163 s, 0 Jade, no page errors (scripts/pacing/tutorial-browser.cjs) |  | browser run sends the commands the taps send (controller.dispatch), not real taps; 10 Shinobi as the +1 ring suggests; 'Nothing to collect yet' cannot occur by construction (bubble and collect share minCollectAmount during the tutorial) |
| P3-05 | partial |  | re-measured after P3-04: regular K3 0.83→2.00★ avg, first K3 raid 1★ (firsthour), casual K3 1.25★ |  | regular K3 2.00★, first K3 raid wins; casual K10 3★ 54.5% > 50%: the farming gate fails (review #5) |
| P3-06 | done | 5b12be4 | Keep 10 village with nothing cleared: next attemptable tier 1 → 29 (first of Keep 8), pays tiers 1-29 once | trials.caughtUp | review fix c3488c8: alternates follow the failed (catch-up) tier |
| P3-07 | done | ae7b59f | a village with camps but no warriors: no paying action → the drill (full camp, nothing spent) pays once per local day | drill.* | review fix c3488c8: paid day from now (backdated records paid past days); no task template uses drillsDone |
| P3-08 | done | 452e090 | 1h income K5-15 92-207 J (K15 550→171); rush 1→15 27,204 J; Keep Celebration 1.0-2.4 h (K15 0.34→1.23 h); Starter Pack 5k→15k each (~1 h at K3-5) |  | P1-05 second half still to finish |
| P3-09 | done | b63a8ce | objective chip skipped the rushed Keep; tested | keep.armyBehind | 1 string |
| P3-10 | done | 033b03e | PROGRESSION_MODEL.md pacing targets from the campaign |  |  |
| P3-11 | partial | b63a8ce | objective: storage ≥90% → Keep/storage upgrade before chest (tested); scout line; tutorial end points at Keep | scout.lootWontFit | NOT done: the scripted three-raid first session with zero overflow was not run; Keep 1-2 storage not raised |
| P3-12 | done | f40c0de | first attack ended the 24 h new-player shield → keeps it (sim + server, tested) | scout.shieldEnds | review fix c3488c8: server rule uses any earlier used pvp ticket; abandons count |
| P4-01 | partial | bc96431 | support family 27.2/22.0/37.8 → 36.8/34.8/51.8 (K7/8/15); light support K6 85.7/50%, K10 83.2/50% | Drum Monk text 25%→12% | support kits still negative vs kit-off in t7 (−0.2..−8.2): known gap |
| P4-02 | done | bc96431 | Rally vs 0: −0.7/−1.0/+4.1 → +7.9/+3.8/+5.9; main vs first +1.6/+3.2/+8.0 (mean 4.3) | battle.json/roster.json shadow_captain text | B shipped; REQUESTS Rally question closed by this |
| P4-03 | open |  | smoke gain under Rally B (bot mix 86% baseline): live +4.3/+2.2, r4 +3.7/+0.9, r5 +7.2/+3.0 at K10/15 (before Rally B r4 was +6.2/+7.8) |  | not shipped: no measured gain once Rally B lifts the baseline; radius unchanged |
| P4-04 | done | 2a31490 | siege@8 25.5→40.7, @7 38.5→42.5, @15 33.8→38.8; KNOWN_BELOW empty; K4/K6 home-ground gates pass |  |  |
| P4-05 | partial | 6e81fe0 | Shuriken kit +0.9→+4.2 (K15); Thousand Needle 73.4→89.5; Bombardier 0.5→0.4, Volcano 1.1 |  | gates added (slow test) with 17 kits and 13 tier pairs listed as known gaps; tier-5 mystic not changed |
| P4-06 | done | 597b86a | Eclipse ×180 96.8→76.4%, Dragon Kite ×90 83.2→67.3%, Thunder Kite 88.7→83.3%; answering offers 50-66→74-83%, Next presses 1.0-1.9→2.9-4.7 |  | Keep 12 one-army-best gap listed (it.todo) |
| P4-07 | done | a029142 | layout gap via opponentForRank: K8 11.8, K12 13.4, K15 7.2 (unbalanced layouts 35/23/16) |  | matched-raid and campaign gates checked at the bump |
| P4-08 | done | effa676 | lab outcome cells 6→12 battles; campaign per-Keep bounds on adjacent pairs | Drum Monk card 12%→10% | melee@8 27.3 and support@8 27.6 listed KNOWN_BELOW |
| P4-09 | partial | 8f36d57 | explorer gate 0.55/0.75 (K12/15 wins per raid; target 0.9 not met: 0.80 measured) | - | slack K8 0.5, K9-10 0.25, K12 0.5, K7 0; economy buildCap 5 days; fees K9 16000 K12 59000; campaign 18/18 gates pass (fac1ceb) |
| P4-10 | done | 1eb5747,70044d7 | golive gate + PREVIEW_BALANCE on rules 8: only the Lightning Rod passes; nothing made live | - | golive-gate slow test 2/2 (2191 s) |
| P4-11 | open | 887a612 |  |  | stretch: design in docs/game-theory/REQUESTS.md, not built |
| P5-01 | done | a52a64c | 28-day loop: 13 windows / 10 names + 5 festivals; a year: 18 names (>=12), no two weeks alike, 45.8% of hours with an event (<=50%) | events.json names/descriptions (~30), events.fixed/look/lookEarned, festival 3 | progress per occurrence (save v24 goalEvents, repaired on every load d7cc5d7); goal events settle at most a battle + 30 min after they end (review M5); festival review is an owner step (SHIPPING 3k) |
| P5-02 | done | a52a64c | Gauntlet weekly (Sat-Sun), base from key + Keep only: identical for two seeds at one Keep, different next week (tested) | events.gauntlet.* 3 | board between friends: design in backend REQUESTS, not built |
| P5-03 | done | 96f90c9,d7cc5d7,fac1ceb | carry cap 2.2 over two years of events; campaign effect 102.6 vs 103.6 regular K15 day (1.0%) | 6 contracts + contract.* 3 | online contract time is the server's (contractAt) |
| P5-04 | done | 5eeb444 | r1: same 3 daily tasks as the day before 0.3% (gate <1%), 2 of 3 10.8% (gate <15%, was 28%); weekly 0.8% / 18.5% | 8 templates | r1 assumes every template eligible (review): with taskEligible filtering repeats rise; stars-denied template left out (P2-12) |
| P5-05 | done | a10cff6 | 12 achievements, +575 Jade once (2,540 -> 3,115); every tier reachable | 24 data strings | raids held added: fortress holds 42.7% (>=40%) |
| P5-06 | done | bbd6ed8 | 15 earned looks (3 league, 3 Trial, 5 calendar cycles, 4 chest milestones); calendar Jade -200 over cycles 2-6 | 15 names + store.looksCollected | Trial 60 -> 55 (ceiling 58); chestsOpened starts at 0 for old villages |
| P5-07 | done | d8d606b | ranks, maxBonus 0, xpBase 1500: rank 5 ~40 raids (quarter of a Keep 12 army), ~10 after a month, <40 after a year; no setup carries mastery (tested) | mastery.rank, mastery.gained | stat bonus open (DECISIONS); XP for raids and first Trial clears only |
| P5-08 | done | fba4856 | seal when every allowed building (builders excluded, review H1) is at the Keep cap; 30k/30k at Keep 5, scaled; once per Keep | seal.* 4 |  |
| P5-09 | done | af1cea6 | chest, skip week, stipend on the local day; the switch never gives a second chest in a UTC day (UTC+10, UTC-8 tested) | 1 sim message | west of UTC the switch may wait up to one more local day (review M2 fix d7cc5d7) |
| P5-10 | done | c81e9f6 | 12 season names; recap at every Scroll rollover (league at season end, raids, stars, tiers) with a Share button | 12 names + season.* 4 |  |
| P5-11 | done | 403372d | 6 Jade looks at 450/650/900 (Keeps 6-14): 13 looks for Jade, 3,900 Jade more | 6 names | open ideas recorded (queuedArmies 2, raider forecast, real-player revenge) |
| P6-01 | done | c22a42d,c2552db | squad orders: no screen -> row with formations, cycling order (Tanks first, Rush), Hold; reserve not offered (best alone 1/3/0 of 10 at K9/12/15) | squad.* 10 (squad.reserve kept, unused) | squad.dom 3/3; surfaces --battle 4 sizes en/ar/de |
| P6-02 | done | 8e84cf0,d1db84a | no way to learn the entry point -> what-if review per point, real battle numbers; low-end longest task 129 ms (low) at CPU x6 | review.* 5 | what-if 2/2; result-screen DOM 4/4; lowend run recorded (emulation) |
| P6-03 | done | bee88b5 | a held raid read 'took X' -> kept %, denied, entry, first to fall, reward; defendSide objective | defense.* 5, objective.defendSide | defense-report sim 4/4, DOM 3/3 |
| P6-04 | done | 42e67a4 | no way to test a layout -> test raid replay + practice against a past raider's army | defense.test/testName/yourVillage/practiceAgainst | test-defense 1/1; DOM 4/4 |
| P6-05 | done | 8adc9be | chip cut, no camera move, dead ends -> 5 new kinds, cost chips, 2 lines, camera focus | objective.claim | return-hooks 12/12 |
| P6-06 | done | 246ebc3 | one tier shown, 'replay any' offered one -> ladder of 10 + stepper | trials.ladder, trials.cleared | trials-ladder DOM 1/1 |
| P6-07 | done | 7a3268d | Watch replay / Return home only; missed stake 'no loot' under loot; 85% on 0 carried -> progress block + next actions; contradictions gone | result.leagueBonus | result-progress 2/2; result-screen DOM 4/4 |
| P6-08 | done | 44ca965 | league/Keep/hero/tempering silent, no village haptics -> milestone card, offer waits, hero cards, callouts, pill count-up + haptics | milestone.* 4 | milestones DOM 3/3 |
| P6-09 | done | 83c139a,ab4be0e | skip w/o confirm; ring through sheet; Upgrade off-box; raw ids; folded kind; stale Build; empty collect in News; 8 N/A cards -> fixed; en/ar/de pass at 4 sizes | kind.*,tutorial.skipAsk,sheet.unlocksWarriors | DOM 10/10; surfaces en/ar/de 4 sizes |
| P6-10 | done | 19db200 | 5 leaks (pill English, raw Alliance War, replace('Needs '), dead plural args, dialogs by translated text) -> 0 | - | text-leaks 5/5 |
| P6-11 | done | 1f9fc30 | zoom 0.14 whole fight; no speed live -> 0.25-0.36 action frame; speed after all deployed | - | speed.test 2/2 same hash; action-frame 3/3; surfaces --battle 4 sizes |
| P6-12 | done | b5b9d1a | crew invisible -> builder panel with two queues, badge, first-build line | builders.* 3 | builders DOM 2/2; surfaces 320/844 village+builders |
| P6-13 | done | 0e57e25 | stake downside in closed drawer, star not marked, share only after raid -> help under chips, drawer once, ring, preview | carry.preview | stake.dom 3/3 |
| P6-14 | done | aeccadf | icon-only silent rail, shared icon, Events badge 0, rematch unadvertised, calendar buried, div pill -> fixed | - | discoverability DOM 3/3 |
| P6-15 | done | 457f047,6ea0f13 | no test built the HUD -> harness + 70+ DOM tests (panels, tutorial, results x6, objective x11) + Playwright surfaces driver | - | tests/presentation/dom/* |
| P6-16 | partial | 19c5f5a | disabled Attack/Next with no route, title-only help, no Esc/focus/hotkeys -> fixed | - | keyboard DOM 3/3; the other ~24 titles in village panels not reviewed one by one |
| P6-17 | done | a474f99 | empty camps: Attack scouted an unwinnable raid -> drill / Try / next tier + countdown / bounty | battle.scoutAnyway | empty-camp DOM 3/3 |
| P6-18 | partial | d06934f | no sentence on rival answers, exhaustion, counters -> Codex page; 5 of 18 live counter pairs confirmed in battle and shown | codex.* 5 | codex-rules DOM 1/1; counter check one-warrior armies: 13 pairs unconfirmed (effect never triggered), mixed-army check open |
| P7-01 | done | b6845eb | a test required the publisher facts to be empty; nothing stopped a store build with 'not published yet' pages → facts must be empty or well formed (values parsed); npm run release:preflight lists 23 open items (6 blocking) and fails the signed Android/TestFlight jobs on blocking ones; notice on the web build |  | tools/release/check-store-ready.mjs, legal-config.mjs; test in release-tools.test.ts |
| P7-02 | done | 7b6e7a4 | id in 5 places, signed Android job would upload com.toadstoolkingdoms.app → one APP_ID variable; signed jobs stop while unset/legacy unless ALLOW_LEGACY_APP_ID=1 |  | Not run: a Gradle build or Xcode (no Android SDK / Mac here). strings.xml and Xcode identifier stay legacy until the owner changes the id (SHIPPING 6) |
| P7-03 | done | b6845eb | native lists lacked @capacitor/haptics and @capacitor-community/in-app-review → npx cap sync output committed; test checks every plugin dependency in the three native files |  | Not built with Gradle/Xcode here |
| P7-04 | done | 2627bf6 | Contests None → Frequent; age assurance No → present; parental controls No (reasoning beside each) |  | Apple page re-read 2026-11-18 by a web-fetch helper whose read of the two sections came from a page summary (the body text was cut off): an owner must re-read the page in App Store Connect before submitting. No closure record for C05 yet: in the Phase 7 record |
| P7-05 | done | 5ee0825 | no notices -> licenses.html: 11 shipped packages (eventemitter3 included, server-only fastify/pg left out), 3 Apache-2.0 native libraries with the licence text, 2 fonts with OFL | pages.support.28 | licenses 4/4; localized support pages link ../licenses.html |
| P7-06 | done | c6750da | macos-15 + warning -> macos-26 + error below SDK 26 | - | release-config; workflow never run (owner) |
| P7-07 | done | 30eb4a4,96eea7d | 30 English words -> + 10 language lists; review removed cross-language hits (puta, pute, 死ね, ガイジ; hell, dick) | - | profanity-lists 18/18 (corpus 16 languages); not native-reviewed |
| P7-08 | done | 2627bf6 | policyUpdated 2026-11-05 (page changed 2026-11-14) → 2026-11-14; test ties it to a hash of the English privacy strings |  |  |
| P7-09 | done | e8a9147 | relative og:image, no screenshots -> absolute tags with VITE_PUBLIC_URL; 2 screenshots in manifests, not precached | - | release-config 24/24; build checked both ways |
| P7-10 | done (docs) | b6845eb | REQUESTS 'Open' listed 9 backend + 7 game-theory entries, most answered → backend 2 open / 7 done, game theory 4 open / 3 done; dated reassessment table in WORLDWIDE_AUDIT |  | docs/art/REQUESTS.md left as is: its re-audit table is reference and the squad-orders ask is genuinely open (P6-01) |
| P7-11 | done | ad7f0b4 | unset in every workflow -> repository variable, default 0, in 3 workflows | - | release-config 20/20 |
| P7-12 | done | 12f24e1 | no way to play preview on a build -> manual workflow (artifact only), tester checklist | - | verification-client 8/8 |
| P7-13 | done | 8914a1e,8b803af | listing sold an older game -> English + 49 listings name squad orders, review, defense report, drill, events, contract, achievements, seals, looks; claims tied to data/tests | 49 listings | store:storekit run; keywords castle/samurai flagged for the owner (OWNER_CHECKLIST) |
| P7-14 | done | 1489b99 | no what's new -> shown in News until seen once, never to a new player; = release notes | whatsNew.0_1_0 | whats-new 1/1, DOM 2/2 |
| P7-15 | done | 0e53a6c | audio category + marketing version set in text; privacy manifest and achievements plugin written down | - | release-config; nothing compiled or run on a device |
| P7-16 | done | b6845eb,d93c404 | no single owner list -> OWNER_CHECKLIST.md: identity, legal, stores, hosting, devices, decisions; preflight checks the machine-checkable lines | - | every line says what it blocks and how to tell it is done |
| P7-17 | open: needs owner | | not taken: an accessibility statement page (owner decision, C21) | | An accessibility statement page: owner decision C21 (2026-12-08: still open) |
| P7-18 | carried | | not taken: a clearer message for a late raid report (R02) | | 2026-12-08: tracked as SAV-11 in `docs/audit/bulletproof-2026-11-21/PROGRESS.md` (fbb7556: the late report is told once) |
| P7-19 | done | 941beed8 | going-away send with plain fetch → `Connection.flushLeaving`: writes up to 60,000 bytes sent with `keepalive` while the app leaves | | tests/backend/net/keepalive.test.ts, tests/backend/lifecycle.test.ts. Limits: a larger write (a big battle batch) still goes without keepalive (the browser allows 64 KiB in flight); not checked on a device |
| P7-20 | carried | | not taken: release tags, so the previous-client contract test has something to test | | 2026-12-08: tracked as OPS-01 and SAV-08 in `docs/audit/bulletproof-2026-11-21/PROGRESS.md` (last-release.json; the first tag is a release step) |

## New and changed locale keys (for section 13)

| Key | Phase | What it is for (screen, placeholders) |
|---|---|---|
| `ui:welcome.scrollEnded` | 1 | Welcome-back dialog list item (P1-01): followed by resource chips of what an ended Season Scroll auto-granted. No placeholders. |
| `data:cosmetics.hallSkins.crimson_maple.name` | 1 | Name of a Season Scroll Keep look (P1-02), shown in the Store, the Scroll panel and the looks grid; a short label, Japanese-inspired nature theme |
| `data:cosmetics.hallSkins.snow_pine.name` | 1 | Name of a Season Scroll Keep look (P1-02), shown in the Store, the Scroll panel and the looks grid; a short label, Japanese-inspired nature theme |
| `data:cosmetics.hallSkins.indigo_tide.name` | 1 | Name of a Season Scroll Keep look (P1-02), shown in the Store, the Scroll panel and the looks grid; a short label, Japanese-inspired nature theme |
| `data:cosmetics.hallSkins.jade_bamboo.name` | 1 | Name of a Season Scroll Keep look (P1-02), shown in the Store, the Scroll panel and the looks grid; a short label, Japanese-inspired nature theme |
| `data:cosmetics.hallSkins.plum_blossom.name` | 1 | Name of a Season Scroll Keep look (P1-02), shown in the Store, the Scroll panel and the looks grid; a short label, Japanese-inspired nature theme |
| `data:cosmetics.hallSkins.golden_harvest.name` | 1 | Name of a Season Scroll Keep look (P1-02), shown in the Store, the Scroll panel and the looks grid; a short label, Japanese-inspired nature theme |
| `data:cosmetics.hallSkins.storm_cloud.name` | 1 | Name of a Season Scroll Keep look (P1-02), shown in the Store, the Scroll panel and the looks grid; a short label, Japanese-inspired nature theme |
| `ui:pass.bonus.title` | 1 | Season Scroll panel, heading of the row shown after the last tier (P1-03). One word: Bonus. |
| `ui:pass.bonus.detail` | 1 | Season Scroll panel, under 'Bonus' (P1-03): tasks keep paying after tier 30. {left} = task points to the next bonus (plural; =0 when all are collected), {got} = bonuses collected this season, {max} = the season's limit. Followed by resource chips of one bonus. |
| `data:trials.modifiers.rival_crimson_lotus.name/.description` | 1 | Shadow Trials panel: name and one-line description of a fortress modifier (P1-07): the fortress's towers carry that rival clan's tempers (clan name as in names.rivalClans) |
| `data:trials.modifiers.rival_iron_tide.name/.description` | 1 | Shadow Trials panel: name and one-line description of a fortress modifier (P1-07): the fortress's towers carry that rival clan's tempers (clan name as in names.rivalClans) |
| `data:trials.modifiers.rival_moon_veil.name/.description` | 1 | Shadow Trials panel: name and one-line description of a fortress modifier (P1-07): the fortress's towers carry that rival clan's tempers (clan name as in names.rivalClans) |
| `messages:ui.an_endless_ladder_of_practice_fortress_5c41313067 (changed)` | 1 | Shadow Trials panel intro (P1-06): was 'endless … no top'; now {tier} = the last tier of the Keep ladder (60), {pct} = how much stronger defenses get per tier past it (2) |

## Open ideas and items left open on purpose

## Section 14: final checks (2026-11-18, from a clean install at cf05cf9 plus the two fixes in the next commit)

| Check | Result |
|---|---|
| `npm ci` | exit 0 |
| `npm test` | first run 2 failures (the social test still used 'hell', removed from the list by P7-07 review H1; `whatsNewUnseen` exported but unused): both fixed; second run 251 files passed, 1 skipped; 2,228 tests passed, 19 skipped |
| `npm run test:slow` | exit 0 (2,230 s, includes the go-live gate) |
| `npm run lint`, `build`, `typecheck:server`, `server:build` | exit 0 each |
| `npm run balance:campaign` | exit 0 (1,020 s); campaign.json and CAMPAIGN.md byte-identical to the committed ones |
| `npm run status`, `balance:armies`, `docs:progression`, `store:storekit`, `i18n:status` | regenerated, no change; all languages complete |
| `npm run balance:preview` | NOT re-run to the end: stopped by the 30-minute background limit. Last regenerated at 70044d7 on rules 8; since then no combat data changed (only codex.json text and social.json word lists), and the go-live gate in test:slow passed |
| Postgres and Redis suites | NOT run at the end (no TEST_DATABASE_URL / TEST_REDIS_URL here); last run in P0-03 with a local Postgres 16 and Redis 7 |
| Perf scripts | `perf:lowend` run in Phase 6 (headless Chromium at CPU ×6, longest task 129 ms on the low profile); headless Chromium is not a phone |

## Parallel ledger (branch `claude/gracious-meitner-4k0h0d`, merged 2026-11-20)

The same audit was worked on a second branch at the same time. Its ledger follows as it was; where it and the
rows above describe the same item, the merge record in `docs/store/WORLDWIDE_AUDIT.md` (2026-11-20 merge) says
which implementation was kept.

### Progress ledger for `docs/prompts/BEAST_MODE_2026-11-16.md`

One row per work item that has been started (prompt section 3.9). An item not listed is `todo`. A session that
starts reads this first and **revalidates a `done` row against the code before building on it**; a session that
runs out of context writes its state here before stopping.

Statuses: `todo`, `doing`, `done`, `partly done`, `reverted`, `skipped: no longer true`, `open: needs owner`.

## Session of 2026-11-17 (before the prompt was handed to a coding session)

The owner asked for five findings to be fixed at once. They are parts of five items of the prompt. Nothing else in
the prompt has been started. No `SIM_RULES`, `SAVE_VERSION` or protocol change was made, and no new English string:
the notices reuse labels the catalog already has in every language.

On 2026-11-18 three independent reviewers were set against those commits, and what they found was fixed in
`0e836f2`, `dc89fc6` and `d888c7e` (section "Review of 2026-11-17" below). The rows here describe the code
after both rounds.

| Item | Status | Commits | What was done | What is left of the item |
|---|---|---|---|---|
| P1-11 (XPL-01) | partly done | `656d169` | `trustedSetup` in `sim/village.ts`: `trialEnd`, `bountyEnd` and `rematchEnd` rebuild the setup from the record's seed, army, levels, reinforcements, own hero (id and level checked against `heroFor`) and mastery; `infiltration` always on; `startDamage` and every other field dropped. A Trial clear, a Bounty step and a rematch win need `foughtWithWarriors`. These three are the only battle commands a server-held village may send that pay anything, so the server-side mint is closed. | The same setup is not yet used in `groveBattleEnd`, `abandonBattle` and the ticketless `battleEnd` (none is a paying player command on a server-held village: `battleEnd` and `groveBattleEnd` are not in `PLAYER_COMMANDS`, `abandonBattle` wins nothing). The eleven test files the item lists were therefore not touched. `checkBattleSetup` itself still returns a message, not a sanitized setup. |
| P1-12 (XPL-02) | partly done | `656d169` | `battleBegan`: a record's own time counts only inside `raids.battleResumeHours` (72) after a battle's length; older is refused in `bountyEnd` and `rematchEnd`. `bountyEnd` refuses an occurrence earlier than the one stored in `state.goalEvent`. | `groveBattleEnd` (device only) still uses `min(now, record.at)`. |
| P1-13 (XPL-03) | partly done | `656d169` | `ranks.json` `settleSeasonsMax` 6 (`rollSeasons` softens honor for the skipped seasons and pays at most six chests); `settleRaids` computes the last ended war week instead of counting; `validateVillage` refuses a fractional `season` or `settledWeek`. Import (`checkProvenance`): unconfirmed Clan Stipend Jade goes to the import hold, `topUp` shares are stripped from timers, the season is never behind the server's clock. | `armyPaid` is not stripped and a timer's `cost` is not clamped to the catalog on import. `validateVillage` does not bound `season` and `settledWeek` against `createdAt` and `lastSeenAt` (the catch-up caps limit the payout instead). |
| P1-01 (RET-03, ECO-02) | done, differently | `b9f8f09` | `settlePassSeason` in `advance`, before `rollPeriods` at both call sites: every unlocked, unclaimed tier is paid through `grantReward` at its `passTierKeep`; premium grants are recorded on the purchase, so a refund takes them back. `advance` returns `rewards`; `applyCommand` reports them with the command that first crossed the season end; `GameController.tick` emits them; `OfflineSummary.scroll` lists them. The paid events carry the source `pass_end:<track>:<tier>`. | The item asked for a saved `pass.lastSeason` and about two new strings. Neither was added: the summary is carried by the events (no save change), and the toast and the welcome-back line are built from three existing labels ("Season Scroll · Rewards · Claimed"). A written sentence is a Phase 6 string. |
| P2-01 (DEF-01, DEF-02, ECO-01) | partly done | `4f62f7f`, `d888c7e` | `raids.json` `carryByStars` `[0.2, 0.5, 0.8, 1]` and `defenseWin` `{ shareOfRaidLoot: 0.10, perStar: true }`, typed in `RaidsDef`; the carried amount is floored (no fractional resources); simulated raids only. A raid that brought no warrior moves no honor and pays nothing. The battle log calls a reward "Held!" only when no star was lost, otherwise "Reward:". Measurements below. | The slow gate test the item asks for (net per raid never falls with build quality at Keeps 9, 12, 15; loss per day never rises) is not written: `tests/gameplay/sim/defense-loot.test.ts` covers the rule and one Keep 9 comparison only. Real-player raids pay honor only (the three limits are not built; the ask is in `docs/backend/REQUESTS.md`). The "kept X of Y" log line is Phase 6. |

### P2-01 measurements (from the raid records: `result.loot` taken, `banked` reward), share 0.10

Per raid, 24 raids a cell, generated layouts, the raider the game sends today, 6 hours in the collectors
(`scripts/defense-raids/hold_live.ts`, outputs `hold_live_30.out` and `hold_live_100.out`). "Before" is the rule
until 2026-11-17 (the raider carries everything, a full hold pays 5%). Net is reward minus loss, Coins and
Provisions together.

| Keep | Build | Stars 0/1/2/3 | Before: net | Now: loss | Now: reward | Now: net | Now: net with storages full |
|---|---|---|---|---|---|---|---|
| 5 | level 1, no walls | 88/13/0/0% | −46 k | 12 k | 7 k | −6 k | −15 k |
| 5 | bottom of the Keep's range | 88/8/4/0% | −32 k | 9 k | 7 k | −2 k | −11 k |
| 5 | middle | 88/13/0/0% | −47 k | 12 k | 7 k | −6 k | −14 k |
| 5 | caps | 96/4/0/0% | −68 k | 15 k | 7 k | −8 k | −13 k |
| 9 | level 1, no walls | 0/0/0/100% | −940 k | 940 k | 0 | −940 k | −940 k |
| 9 | bottom | 21/25/42/13% | −561 k | 377 k | 41 k | −336 k | −360 k |
| 9 | middle | 79/4/17/0% | −469 k | 167 k | 69 k | −98 k | −114 k |
| 9 | caps | 100/0/0/0% | −441 k | 96 k | 79 k | −17 k | −39 k |
| 12 | level 1, no walls | 0/0/0/100% | −3.82 M | 3.82 M | 0 | −3.82 M | −3.82 M |
| 12 | bottom | 50/17/29/4% | −2.03 M | 1.10 M | 206 k | −891 k | −926 k |
| 12 | middle | 83/13/4/0% | −1.78 M | 533 k | 271 k | −262 k | −326 k |
| 12 | caps | 96/4/0/0% | −1.68 M | 396 k | 287 k | −108 k | −211 k |
| 15 | level 1, no walls | 0/0/0/100% | −22.25 M | 22.25 M | 0 | −22.25 M | −22.50 M |
| 15 | bottom | 17/29/50/4% | −13.55 M | 8.90 M | 1.01 M | −7.88 M | −8.30 M |
| 15 | middle | 75/13/13/0% | −10.68 M | 3.62 M | 1.68 M | −1.94 M | −2.39 M |
| 15 | caps | 92/4/4/0% | −9.79 M | 2.63 M | 1.84 M | −794 k | −1.51 M |

Per day, three villages a cell, 20 days each, through the real raid schedule (`scripts/defense-raids/daily_live.ts`
with `SEEDS=11,22,33`; outputs `daily_live_30.out`, stores 30% full at each visit, and `daily_live_0.out`, stores
emptied before logging off):

| Keep | Build | Visits a day | Raids a day | Held | Lost a day (30% full) | Reward a day | Net a day (30% full) | Net a day (stores emptied) |
|---|---|---|---|---|---|---|---|---|
| 9 | caps | 1 | 1.43 | 86% | 0.17 M | 0.10 M | −0.07 M | +0.03 M |
| 9 | caps | 4 | 1.98 | 87% | 0.19 M | 0.14 M | −0.04 M | +0.10 M |
| 9 | middle | 1 | 1.17 | 60% | 0.21 M | 0.07 M | −0.14 M | 0.00 M |
| 9 | middle | 4 | 1.92 | 57% | 0.29 M | 0.12 M | −0.17 M | +0.07 M |
| 12 | caps | 1 | 1.32 | 96% | 0.55 M | 0.38 M | −0.17 M | +0.12 M |
| 12 | caps | 4 | 2.10 | 98% | 0.60 M | 0.61 M | +0.01 M | +0.44 M |
| 12 | middle | 1 | 1.23 | 54% | 0.95 M | 0.28 M | −0.68 M | −0.08 M |
| 12 | middle | 4 | 1.97 | 50% | 1.33 M | 0.43 M | −0.90 M | +0.16 M |
| 15 | caps | 1 | 1.75 | 100% | 3.47 M | 3.36 M | −0.11 M | +2.45 M |
| 15 | caps | 4 | 2.18 | 100% | 3.76 M | 4.19 M | +0.43 M | +3.68 M |
| 15 | middle | 1 | 1.38 | 80% | 4.30 M | 2.44 M | −1.85 M | +1.62 M |
| 15 | middle | 4 | 2.05 | 80% | 5.72 M | 3.62 M | −2.10 M | +3.07 M |

Against the item's results:

1. Net per raid improves with every step of build quality at Keeps 9, 12 and 15. At Keep 5 it does not (−6 k,
   −2 k, −6 k, −8 k): every build there holds about nine raids in ten, the amounts are a few thousand, and the
   harness fills the bigger storages of a better build with more to lose. Recorded, not tuned.
2. Loss per day for a one-visit player falls from middle to caps at all three Keeps (0.21 M to 0.17 M, 0.95 M to
   0.55 M, 4.30 M to 3.47 M). The one-village sample of 2026-11-17 showed a rise at Keep 15; with three villages
   it does not. A caps base is still raided more often (1.75 a day against 1.38) because it earns no shield
   (DEF-06, P2-05).
3. A base at caps with room in storage nets −22%, −37% and −41% of one full hold's reward a raid at Keeps 9, 12
   and 15: under the +35% bound, and not a profit.
4. A level-1 village at Keeps 9, 12 and 15 loses exactly what it lost (940 k, 3.82 M, 22.25 M).
5. Rewards per day for a base at caps, four visits a day: 0.14 M, 0.61 M and 4.19 M at Keeps 9, 12 and 15. The
   regular campaign player loots about 2.7 M, 6.7 M and 24.9 M a day there (about four raids a day times the loot
   per raid in `docs/game-theory/CAMPAIGN.md`), so 5%, 9% and 17%: under 20%. The share was 0.12 on 2026-11-17 on
   a one-village reading of 18.5%; three villages gave 20% (the reviewer's `def-farm2-B15.out`), so it is 0.10.
6. Nobody is worse off in any cell.

Not a result of the item, and worth knowing: a player who empties the stores before logging off loses little
and keeps the reward (last column). At Keep 15 that is 2.5 to 3.7 M a day for a caps base, which is 40 to 60% of
the loot of one regular raid there (6.2 M). It is bounded by result 5 and is the intended pay for a maxed
defense, but it is the largest number here and the first to re-check if raid loot or the raider changes.

Limits: one layout generator, scripted raiders, 24 raids a cell per raid and three villages of 20 days a cell
per day. No person defended anything.

### Harness changes

- `scripts/defense-raids/hold_live.ts` (new): per-raid loss, reward and net for four build qualities, read from the
  records, comparing the rule before the change with a candidate given on the command line. Outputs:
  `hold_live_30.out`, `hold_live_100.out`.
- `scripts/defense-raids/daily_live.ts` (new): the per-day version of the same, through the real raid schedule.
- `scripts/defense-raids/review-2026-11-17/` (new): the defense reviewer's probes as left (`def-lib.ts`,
  `def-farm1.ts` with its packer of a village no raider can enter, `def-farm2.ts`) and their outputs at a share of
  0.12, before the entry-room rule. The packed village of `def-farm1.ts` is the one
  `tests/gameplay/sim/entry-room.test.ts` builds: a raid on it now moves no honor and pays nothing.
- `def_econ.ts` and `def_daily.ts` are unchanged and now misreport, as the prompt warns: their "proposed" columns
  apply the carry a second time.

## Review of 2026-11-17 (2026-11-18)

Three reviewers attacked the three commits above; the closure record of 2026-11-18 in
`docs/store/WORLDWIDE_AUDIT.md` lists every finding and what was done. What a later session needs:

**Fixed** (`0e836f2`, `dc89fc6`, `d888c7e`): R3-01 to R3-12 except the achievement counters, SCR-01, SCR-03,
SCR-04, SCR-06, SCR-07, SCR-08, a village no raider can enter (the entry-room rule), and the hold reward's share
(0.12 to 0.10).

**Open, with the reproduction to start from** (the reviewers' probe files are in the session scratchpad and are
not kept in the repository, except the defense probes under `scripts/defense-raids/review-2026-11-17/`):

| Id | Status | What | Why it is open | Where to start |
|---|---|---|---|---|
| R3-12 (part) | open | A forged file with achievement counters one step under a tier pays on the first real action after a move: at most 840 Jade, once per account | Needs a baseline per achievement kept by the server, so only progress made there counts (a field in the village, so a save change, or a server table) | `checkProvenance`, the achievements loop |
| R3-13 | open | The free hero with one Shinobi clears low Trial tiers (5 at Keep 7, 8 at Keep 10, 21 at Keep 15), each paid once | A design question: `foughtWithWarriors` asks for one warrior. A share of housing or of damage would be a rule the player must be told | `trialEnd`; P1-15 of the prompt touches the same rule |
| R3-14 | open: needs owner (2026-12-10: a design choice between an interrupted rematch that is still paid and a window that cannot stretch past 72 h; it pays once per raid either way) | A rematch counts for up to 144 hours after the raid when its record is backdated inside `battleResumeHours` | Pays once per raid either way; tighten together with P2-09 | `rematchEnd`, `rematchStatus` |
| R3-15 | done (938dbeac, 2026-12-10: a village batch from older battle rules is `426 version_mismatch`; tests/backend/server/village-rules-version.test.ts. Limit: a game that sends no rules header is not checked) | A game older than `656d169` counts a hero-only Trial clear the server no longer counts, stays a tier ahead, and has later tiers refused | `trials.best` is not in the economy a correction carries; asked of BACKEND | `docs/backend/REQUESTS.md` 2026-11-18, open ask 2 |
| SCR-02 | open: needs a save bump (2026-12-10: the old season's tier Keeps are reset at the rollover, so a reinstate after it cannot price the unclaimed premium tiers without a stored field) | A Scroll refunded before its season ends and reinstated after it never pays its unclaimed premium tiers (180 Jade, 1,080 Coins and 900 Provisions in the reproduction) | Needs the unclaimed tiers stored on the refunded purchase: a save change with a migration | `revokePurchase`, `reinstatePurchase`; do it with the pass's one save bump |
| SCR-05 | done (c288fa0b, 2026-12-10: `settleSeasonEnds` pays the earlier end first; tests/gameplay/sim/season-ends-order.test.ts fails before the fix) | One advance across the Scroll's end and the league's end pays the league chest first, so what a later refund takes back depends on whether the game ticked in between (resources and the economy hash end equal) | Needs both boundaries on `advance`'s timeline in time order | `advance` in `sim/village.ts` |
| SCR-09 | done (50b7acc1, 2026-12-10: `commandLedger` writes `pass_end:<season>`, then `settle`, then `command:<type>`; tests/backend/server/scroll-ledger.test.ts, memory and Postgres. Limit: one line per season and resource, not per tier) | The server's ledger merges the Scroll payout into whatever command crossed the season's end | Server change in `villageReplay.ts`, asked of BACKEND | `docs/backend/REQUESTS.md` 2026-11-17, correction |
| R3-ENTRY | done (941beed8: "That would block too many ways into your village. Try another spot.", 50 languages; tests/gameplay/sim/entry-room.test.ts) | The place and move refusal for the entry-room rule says "That spot isn't free." | Its own sentence needs every language (Phase 6) | `closesEntry` in `sim/village.ts` |
| R3-DEFREVIEW | open | The defense reviewer did not finish: the record and replay checks of its brief (points 3 and 6) were not run by anyone | Stopped on a usage limit | its brief is in the session's workflow script; re-run before the next defense change |

### Things the next session must know

- `advance` now returns `rewards`. Any new caller that settles time for a player should surface them.
- `tests/architecture/unused-exports.test.ts`: `goalEventByKey` and `raidWeek` left the allow-list (both are used).
- The campaign was re-run after these changes (`docs/game-theory/CAMPAIGN.md`). The model player still never
  upgrades a defense, so its "0% held" and its pace are unchanged by P2-01; P2-04 is what makes the campaign see it.
