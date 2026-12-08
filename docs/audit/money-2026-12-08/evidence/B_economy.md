# B — Economy and monetization audit: why Kagemura will not make money (current code, 2026-12-08)

Read-only. No repo file changed. Arithmetic scripts (plain node, read `src/gameplay/data/*.json` directly; `node_modules` is absent so no TypeScript was run):
`evidence/econ.cjs` (timers, skip and top-up totals per Keep) and `evidence/ladder.cjs` (Jade per USD of every product).
Baseline compared against: `docs/audit/areas/03-04-economy-monetization-game-theory.md` (E01–E31), `docs/audit/STATE_OF_THE_GAME.md` section 5 step 6, `docs/OPEN.md`, `docs/audit/bulletproof-2026-11-21/PROGRESS.md` (ECO-01..09), `docs/audit/release-2026-12-06/PROGRESS.md`, `docs/game-theory/CAMPAIGN.md`, `docs/game-theory/TOP_UP.md`.

Status tags: NEW = not in any ledger I searched; KNOWN-OPEN(id); CLAIMED-FIXED-BUT-NOT(id); VERIFIED = computed or read in current code; SUSPECTED = reasoned, not run.
Not run: the game itself, the test suite, any device or store. All retention/conversion percentages are genre rules of thumb and are labelled as estimates.

---

## 0. The numbers everything else rests on (VERIFIED, computed)

**Packs** (`store.json`): $0.99→45 (45.5 J/$), $1.99→100 (50.3), $4.99→280 (56.1), $9.99→600 (60.1), $19.99→1,300 (65.0), $49.99→3,500 (70.0), $99.99→7,500 (75.0).

**Other products, Jade-equivalent per USD** (resources valued at the buyer's own top-up price, which is how `productGrantsFor` scales them; identical at every Keep by construction):

| Product | USD | Jade | Resources as Jade | J/$ | Repeat |
|---|---|---|---|---|---|
| Starter Pack | 1.99 | 300 | 170 | 236 | once per account |
| Keep Celebration | 4.99 | 300 | 414 | 143 | per Keep level (see ECO-M-1: almost never fires) |
| Artisan's Bundle | 4.99 | 650 | 0 | 130 | weekly while a hut ≤ 650 Jade is unhired |
| Clan Stipend | 2.99 | 360 | 0 | 120 | one at a time, 30 claims |
| War Supplies | 2.99 | 150 | 134 | 95 | weekly, Alliance members |
| Season Scroll premium | 4.99 | 340 | 1,966 (Keep 4) / 2,539 (Keep 8) / 6,534 (Keep 15) | 462 / 577 / 1,378 | once per 30-day season, plus 20% faster builds |
| Best pack ($99.99) | 99.99 | 7,500 | 0 | 75 | unlimited |

**Skip prices** (`skipCurve`, building and research): 1 h 15, 8 h 66, 24 h 180, 2 d 270, 5 d 540, 7 d 720 Jade. In dollars at the $9.99 rate (60 J/$): 24 h = $3.00, 7 d = $12.00 ($1.71/day); at the $99.99 rate: $2.40 and $9.60 ($1.37/day). Clash of Clans is about $2.2 for a day, so this is now in the genre band (the 40% cut after E05 landed). Army finishing (`trainingSkipCurve` × `trainingSkipScaleByHall`): a 2 h army costs 37 Jade at Keeps 1–5, 89 at Keep 8, 114 at Keep 10, 185 at Keep 15 ($2.47–3.08 per army).

**Timers and what a whale can spend** (sum over every building level each Keep unlocks, `hall.json` × `buildings.json`):

| Keep | Timed builds | Timer hours | Longest timer | Skip-all Jade | Top-up-all Jade | Next Keep upgrade |
|---|---|---|---|---|---|---|
| 1–3 | 89 | 3 | 0.1 h | 146 | 8,651 | 0–0.5 h |
| 4 | 62 | 16 | 0.8 h | 299 | 14,854 | 1.2 h |
| 5 | 63 | 67 | 3.7 h | 777 | 19,277 | 3.3 h |
| 6 | 98 | 161 | 8 h | 1,630 | 29,178 | 8.8 h |
| 7 | 50 | 329 | 17.6 h | 2,763 | 29,009 | 23.7 h |
| 8 | 51 | 1,879 | 85 h | 10,477 | 30,960 | 64 h |
| 10 | 56 | 3,938 | 120 h | 18,652 | 32,958 | 108 h |
| 12 | 61 | 4,807 | 120 h | 23,005 | 44,189 | 132 h |
| 14 | 76 | 7,707 | 168 h | 35,518 | 65,213 | 156 h |
| 15 | 57 | 6,283 | 168 h | 28,603 | 44,759 | – |
| **All 1–15** | | **34,274 h (1,428 builder-days)** | | **165,185 ($2,202)** | **399,945 ($5,333)** | |

Keep-only rush 1→15: 4,016 Jade of skips + 23,188 of top-ups = 27,204 Jade = $363 at 75 J/$ (matches `TOP_UP.md`'s 27,204; the older audit's $635 is stale).
So spend depth exists on paper (about $7,500 to buy the whole building tree, research on top). The problem is not the ceiling; it is that nothing pushes anyone toward it (sections 1–3).

**Free player pace** (`docs/game-theory/CAMPAIGN.md`, generated model, not observed players): regular (4 sessions/day) Keep 5 on day 3.5, Keep 8 on day 19, Keep 15 on day 103.6, with the two starting artisans, **0 Jade spent, 1,329 Jade banked at the end**. Casual (1 visit/day): Keep 5 on day 7.1, Keep 8 on day 49. Free queues on day 0: 2 artisans + 2 garrison-crew slots (`economy.json garrisonCrew: 2`, "Free, never sold").

**Free Jade per 30 days for a daily player** (all sources where `moonstones` is credited: `village.ts:366,1475,1619`, `daily.ts:109-121`, `calendar.ts:72-75`, `trials.ts:115`, `net.ts:80,107`, `social/groveRaid.ts:186`, `stipend.ts:67`, plus `ranks.json`, `events.json`, `pass.json`, server `referrals.ts`):

| Source | Keep 3 | Keep 8 | Keep 15 | Note |
|---|---|---|---|---|
| Streak (5 Jade per 7 days) | 21 | 21 | 21 | was 5/day before the E05 fix |
| Daily chest (15% × 3 + 5% × 10) | 28 | 28 | 28 | EV 0.95/day |
| 28-day calendar (10+15+20) | 48 | 48 | 48 | added after the E05 audit |
| Season Scroll free track | 150 | 150 | 150 | all 30 tiers; about 45 if only 15 tiers |
| League chest (monthly, by honor in CAMPAIGN.md) | 10 | 100 | 175 | Bamboo / Obsidian / Shadow |
| Computer Alliance War (weekly, needs 1 attack) | 107 | 107 | 107 | EV of 40/25/10 |
| Bounty Hunts (2 per 28 days, 10+25 each) | ~20 | 75 | 75 | |
| Trials (5 per 10 tiers) | 3 | 3 | 1 | |
| **Recurring total** | **≈ 390** | **≈ 530** | **≈ 605** | disengaged floor (no Alliance, half pass): ≈ 150 |
| Gang Wars vs real Gangs (15/8/3 a day) | – | up to 450 | up to 450 | online with friends only |
| Referrals (20 × 5 a month) | up to 100 | | | RT-L2 open |
| One-time: start 500, achievements 3,115 (21 achievements), obstacles ≈ 91 | 3,706 | | | about 1,300 of the achievement Jade lands by Keep 10 (estimate from tier thresholds) |

Compare: the $9.99 Box is 600 Jade, the $2.99 Stipend is 360. The earlier "≈ 540/month" is now ≈ 390–605 for an engaged player: the streak cut (−129) was largely given back by the calendar (+48) and Keep-rising league chests.

**Everything permanent a player can buy with Jade:** 3 Artisan's Huts 250 + 500 + 1,000 = 1,750; 12 buyable Keep looks = 6,750 (of 42 looks; the other 30 are earned or Scroll-only); decorations 10 × 20 + 4 × 60 + 2 × 120 = 680. **Total 9,180 Jade = $122 at 75 J/$.** The only permanents with gameplay value (the huts, 1,750 Jade) are covered by the 500 starting Jade plus about a month of free Jade.

---

## 1. Findings: offers that do not fire, or fire where nothing can be bought

### ECO-M-1 — HIGH — NEW — VERIFIED (read) — The Keep Celebration offer almost never fires
- `src/gameplay/control/controller.ts:577`: `keep_reached` is raised only inside `tick()`, from the `finished` list of an `advance` that ran while the app was open.
- A Keep that finishes while the app is closed is settled at start-up by `computeOfflineProgress` (`controller.ts:171`); nothing raises the trigger there.
- A Keep finished with Jade goes through `dispatch`, which forwards only `trigger` events from the command (`controller.ts:240`); `skipUpgrade` emits none for the Keep, and the next `tick` finds nothing finished. So the player who just paid to rush a Keep — the best possible buyer — does not get the offer either.
- Keep upgrade timers are 1.2 h (4→5), 8.8 h (6→7), 64 h (8→9), up to 156 h (14→15). A phone app is not in the foreground at the second a 3-day timer ends; on cheap Android the process is killed long before.
- The only test (`tests/gameplay/economy/funnel-faucets.test.ts:152-155`) starts the upgrade, advances the clock 8 days and calls `tick()` on the same live controller, the one path that works.
- This is the only repeatable resource offer and the best recurring value in the catalogue (143 J/$, up to 14 times per account = $69.86 a player).
- Fix: raise `keep_reached` from the sim (an event from `advance`/`skipUpgrade` when a hall level completes, read in `start()` as well as `tick()` and `dispatch`), and add a cold-start test and a Jade-skip test.

### ECO-M-2 — HIGH — NEW — VERIFIED (read) — Offers pop up, and the once-only Starter Pack is burned, in builds with no store
- `GameController.triggerOffer` (`controller.ts:348-360`) and `sim/offers.ts:37-55` never look at `payments.available()`; `hud.ts:224` shows whatever fires. The only availability check is at purchase (`controller.ts:392`).
- The public web build has no store (`src/backend/payments/select.ts:31-35`: path `unavailable` unless iOS or an Android build with `VITE_PLAY_BILLING=1`). There the Starter Pack dialog appears, "See offer in the Store" leads to a "Not available" button, `offers.lastShown.starter_pack` is set (`offers.ts:52`), and `oncePerAccount` (`offers.ts:47`) means that village never sees it again — including after it moves to the native app through its online account or a save code.
- The web build is the only build deployed today (`.github/workflows/deploy.yml`), so every current tester and early player loses the first-purchase offer before a store exists.
- Fix: do not raise any offer while `payments.available()` is false (pass a flag into the controller), and do not count a showing in a store-less build toward `oncePerAccount`.

### ECO-M-3 — HIGH — KNOWN, CLAIMED-FIXED-BUT-NOT in effect (E01/E02, report section 5 step 6) — VERIFIED (read + computed) — The first offer still arrives after most players have left
What a new adult player who never opens Settings experiences on current code:
1. Tutorial ends → 1.5 s later the birth-year screen (`hud.ts:215,527-546`). "Not now" → asked again at most 3 times, 3 days apart (`askAgain.ts:33-36`); after that never, and `offersAllowed` (`offers.ts:16`) stays false for ever. Under-18 bands: never any offer. In US states with a store age law the game shows "verify your age" and returns null (`hud.ts:510-519`): no band, no offers.
2. Even as a stated adult, nothing can show for 24 h (`minAccountHours: 24` on every rule).
3. The Starter Pack needs a building or upgrade timer longer than 1 h to be *started* (`village.ts:743`, `upgrade_start` events only; research and training do not count). The first such timer in the data is the Keep 4→5 upgrade (1.2 h; the longest Keep 4 building is 0.8 h). Model pace: day ≈ 3 for a regular player, day ≈ 6–7 for a once-a-day player.
4. The Artisan's Bundle and the Keep Celebration are held behind the Starter (`afterOffer`), so nothing else shows first except War Supplies (Alliance members, weekly).
- Consequence: no player sees any offer on day 0, 1 or 2, and a casual player sees none in week 1. With genre retention of roughly 35% D1 / 12% D7 (estimate), about 80–90% of installs churn before the game has shown them a single thing to buy. The re-arm fix made the Starter impossible to *lose*; it did not make it *early*.
- Fix: show the Starter Pack as a standing Store card from the end of the tutorial for stated adults (no popup needed), drop `minAccountHours` to 0 for it, and trigger the popup on the first wait over about 10 minutes (Keep 3).

### ECO-M-4 — MEDIUM — NEW — VERIFIED (read) — War Supplies is lost for the week whenever its one try is refused
`controller.ts:290-303`: `markPrepOffer` records the week before `triggerOffer` runs. If the try is refused (session slot already used by `maxPerSession: 1`, account under 24 h, age not stated), the week is marked and the offer does not come back until the next war. This is the E01 pattern again on the only weekly offer. Fix: mark the week only when `triggerOffer` returns a rule.

### ECO-M-5 — MEDIUM — NEW — VERIFIED (read) — One offer per session, and the offer ladder stops at $4.99
- `offers.json maxPerSession: 1`; every rule is $1.99–$4.99. A player who buys every deal available in a month spends about $19.94 (Scroll 4.99 + Stipend 2.99 + four War Supplies 11.96), plus a Keep Celebration if ECO-M-1 lets one through.
- After that the next Jade costs 45–75 J/$ against the 95–236 J/$ they were just paying: a 2–3× price cliff with no $9.99/$19.99/$49.99 bundle to bridge it. In this genre the top few percent of payers make most of the revenue, and there is no product aimed at them except raw packs.
- No first-purchase bonus exists (no "double Jade on first buy of each pack"; nothing in `monetization.ts` or `economyUi.ts`), and no "best value"/"most popular" tag — only a "+N% value" chip relative to the $0.99 pack (`economyUi.ts:385-392`). KNOWN-OPEN for the tag (E04, never closed in a ledger).
- Fix: add Keep-scaled $9.99 and $19.99 offers (per-Keep "builder week" bundles), a first-purchase doubling on packs, and mark one mid pack as the anchor.

---

## 2. Findings: reasons a player never needs to pay

### ECO-M-6 — BLOCKER (design) — KNOWN-OPEN(ECO-03 partial; E19, E23) — VERIFIED (generated model + computed) — The free path is complete, fast and never short of Jade
- `CAMPAIGN.md`: a regular free player reaches the last Keep in 104 days with two artisans, spends no Jade and banks 1,329. No campaign policy ever *needed* Jade.
- Day 0 already has four build queues (2 artisans + 2 free garrison-crew slots), and the third hut costs 250 against 500 starting Jade. In the genre the third/fourth builder is the single strongest first purchase; here it is free on day 0, and the fourth (500) and fifth (1,000) are covered by ≈ 1,300 achievement Jade by Keep 10 plus 390–605 a month.
- Timers through Keep 6 total 247 hours across 4 queues and no single one exceeds 8 h; the first 9 days (Keeps 1–6 for a regular player) contain 2,852 Jade of skips in total. The window where most conversions happen has almost nothing worth skipping.
- ECO-03's own ledger line says it: "Supply/sink model for paying players not built."
- Fix: decide the paying player's model first (what a $5, $20 and $100/month player gets), then price huts 3–5 above the free supply of the first month (for example 500/1,000/2,000 with 250 starting Jade) and stop the garrison crew at 1.

### ECO-M-7 — HIGH — CLAIMED-FIXED-BUT-NOT(E05) — VERIFIED (computed) — Free Jade for an engaged player is still about the $9.99 pack every month
Table in section 0: ≈ 390 (Keep 3), ≈ 530 (Keep 8), ≈ 605 (Keep 15) Jade a month, against 600 for $9.99 and 360 for the $2.99 Stipend, plus 3,706 one-time. Over the 104 days to Keep 15 that is roughly 500 + 2,500 + 91 + 1,800 ≈ 4,900 Jade, i.e. $65–80 of packs given away, more than half of everything permanent in the game (9,180). The streak was cut but the 28-day calendar and league chests replaced it. Fix: keep the visible daily gifts but move them to resources; keep Jade for one-time achievements only, and target a recurring free supply of about 100–150 a month.

### ECO-M-8 — HIGH — NEW — VERIFIED (grep) — No ad revenue at all, in a game whose stated market barely buys IAP
- No ad SDK, no rewarded video, nothing (`grep -ri "rewarded|admob|interstitial"` over `src`, `server`, `package.json`: only referral "rewarded" fields). `docs/store/LISTING.md:54,89` makes "no ads" a listing promise.
- Stated target: cheap Android phones worldwide (`CLAUDE.md` device targets). Rough, clearly labelled estimate: in India, Southeast Asia, Latin America and Africa, payer conversion for mid-core strategy is about 0.5–1.5% with low ticket sizes, and one USD ladder with no regional SKU (E09, open) makes it worse; opt-in rewarded video in the same markets reaches 30–50% of daily players at roughly $1–5 eCPM, about $0.005–0.02 per daily player per day. For this audience that is plausibly the majority of achievable revenue, and the game collects none of it.
- The game already has the perfect non-paid placements (daily chest double, 30-minute builder speed-up, streak repair, one extra drill) that would not break the "nothing random is sold" rule.
- Fix: an owner decision — either add opt-in rewarded video for stated adults (speed up one timer by 30 minutes, capped per day) or accept IAP-only revenue and retarget marketing at tier-1 iOS.

### ECO-M-9 — HIGH — NEW as a revenue finding (the mechanism is documented behaviour) — VERIFIED (read) — The public web build is the whole game for free, with a free unlimited-Jade mode one query string away
- `select.ts:13-16`: `?sandbox` or `?debug` works in the production bundle; `paymentPath` then returns the instant mock store (`select.ts:32`) and Settings offers time skips (`settingsUi.ts:377-381`). The sandbox has its own save and never goes online — but the ordinary web build (no query string) goes online, plays ranked PvP, wars and Gangs, and has **no store and no ads**: zero revenue per player, for the same game the store builds sell Jade in. An Android player in the target market can install the PWA instead of the Play build.
- Leak into a real install: Settings → save code. `settingsUi.ts:356-374` loads any code into the live village; `GameController.marked` (`controller.ts:115-118`) only ever *sets* `flags.sandbox`, and a sandbox village keeps playing offline in a normal build with everything the mock store bought. The server refuses it on import (`villageImport.ts:344-380`, `sandboxEvidence`), and the code's only integrity check is an FNV-1a sum (`save.ts:640-642`), so the flag and the `mock:` purchase ids can be edited out; what then remains is the account-age gate (`server/core/accountAge.ts:19-22`) and the Jade-balance hold (`freeJadeAllowance`, `villageImport.ts:63`: 2,000–16,000). Jade already turned into huts, looks, buildings and research is not checked. KNOWN-OPEN for the import side (E11/E21, GLOBAL-002 partly mitigated); the web-cannibalisation side is not recorded.
- Fix: compile the sandbox out of production bundles (`import.meta.env.DEV` or a build flag, as `previewAllowed` already does for `?preview`), refuse save codes carrying `flags.sandbox` in a non-sandbox build, and decide whether the web build is a demo (cap at some Keep, link to the stores) or a product (then it needs web payments).

### ECO-M-10 — MEDIUM — KNOWN-OPEN(E11, partly mitigated by TIME-1 and the import age gate) — VERIFIED (read) — Moving the phone clock forward finishes every timer on a device-held village
`controller.ts:164-171`: only a clock that went *backward* is repaired (`repairClockAhead`); a forward jump is ordinary offline progress. For any player who has not gone online (declined the age screen, plays offline) the entire $2,202 skip economy is free. Server-held villages run on server time and are sound. Fix: on a forward jump larger than real elapsed monotonic time since last session (or beyond a server time check when a network exists), cap offline progress.

---

## 3. Findings: reasons a payer stops paying

### ECO-M-11 — HIGH — KNOWN-OPEN(E06; ECO-08 added only a warning line) — VERIFIED (read) — The cheapest big purchase makes the buyer's game worse
Rushing Keeps is the best Jade-per-progress buy (27,204 Jade, $363 for 1→15) and nothing gates the Keep on other buildings. Matchmaking then pairs by Keep with a research floor (`src/gameplay/CLAUDE.md` matchmaking notes: strength capped at own Keep, `powerSlackByKeep`), loot is cut when attacking down (`lootPenaltyByHallDiff`), and CAMPAIGN.md's rusher loses 63% of what it loots to raids against 39% for the regular player and holds 0% of raids. The only protection added is a note under the spend (`economyUi.ts:296-299`, ECO-08). A payer who follows the game's own "Finish now" buttons ends up weaker than a free player and learns that paying hurts. Fix: gate each Keep upgrade on a share of the previous Keep's buildings (genre standard), which also turns the top-ups for those buildings into the main sink.

### ECO-M-12 — MEDIUM — NEW — VERIFIED (read + generated table) — Nothing lets a payer protect what they bought; there is no shield product
- No shield purchase exists anywhere (`grep -i shield` in `village.ts`: only attack/defense settlement; no product in `store.json`/`offers.json`). Shields come only from being raided (`raids.json shieldTiers`: 16/20/24 h).
- Offer resources (Starter, War Supplies, Keep Celebration) land in storage, where a raid takes 20% up to `storageLootCapByHall` (`economy.json raidableStoredFraction: 0.2`); the model village is raided about twice a day (244 raids in 121 days) and loses 39% of everything it loots. Top-ups are safe (spent in the same command), offers are not.
- Fix: sell a 1-day and 7-day shield for Jade with a cooldown (a classic, repeatable, non-pay-to-win sink), and give offer resources a short "protected" window or deliver them as a claimable chest.

### ECO-M-13 — MEDIUM — KNOWN-OPEN(E03/E07 residue) — VERIFIED (computed) — The two cheapest products are so much better than everything else that a rational payer stops at $7.98 a month
Season Scroll: 462–1,378 J/$ equivalent plus 20% faster builds; with four queues that speed alone is up to 24 builder-days a season = 4,320 Jade of skips ($58–72) for $4.99. Stipend: 120 J/$. Packs: 45–75. Both are capped at one per period, so they are a ceiling, not a ladder; and the Scroll is off sale in the last 4 days of a season for anyone under 15 tiers (`pass.json noSaleLastDays/noSaleUnlessTiers`, `monetization.ts:135-138`), 13% of all days. Fix: keep both but add a second Scroll tier ($9.99, more queues' worth of speed or a builder potion) and let the Stipend stack to 90 days.

### ECO-M-14 — MEDIUM — NEW — VERIFIED (computed) — Value inversion: the weekly Artisan's Bundle beats every pack at twice the rate
650 Jade for $4.99 (130 J/$) every 168 h for as long as a hut costing ≤ 650 remains unhired (`village.ts:558-567 canHireArtisan`, `offers.json builder_pack`). A player who simply does not hire the fourth hut gets 2,600 Jade a month for $19.96; the $19.99 Chest gives 1,300, and the $99.99 Hoard's rate is 75 J/$. Nothing forces the Jade to be spent on the hut. Conversely, once four huts are owned the offer is gone for good because the fifth costs 1,000 (`village.ts:563-566`), so the player most likely to want a builder deal never gets one. Fix: make it once per hut (deliver the hut, not Jade), and add a $9.99 version for the fifth.

### ECO-M-15 — MEDIUM — KNOWN-OPEN(E19) — VERIFIED (computed) — After the huts there is nothing a mid spender wants
Permanent catalogue = 9,180 Jade ($122), of which 7,430 is palette-swap looks and decorations. The $99.99 buyer has 7,500 Jade and can: hire the huts (1,750, if free Jade has not already), then either buy colours or skip 4.5% of the building timers (7,500 of 165,185). No research lane, no extra army queue, no loot cart, no training boost, no shield, no hero skin with presence, no Alliance gift. Whale depth exists only as timer and top-up skipping (about $7,500 in total), which ECO-M-11 turns against the buyer. Fix: add two or three utility sinks that scale (training boost per hour, shield, third research lane rental) before adding more looks.

### ECO-M-16 — LOW — NEW — VERIFIED (read) — Running out of Jade is a four-step detour with no sized suggestion
`economyUi.ts:289-294`: "Not enough Jade" → "Visit the Store" opens the generic Jade tab; then birth year if unknown (`:233`), then a confirm with the withdrawal notice (`:246-262`), then the store sheet, and the player must come back and tap the action again. No pack is preselected for the shortfall and the action is not resumed after the purchase. Fix: highlight the smallest pack that covers the shortfall and re-run the pending action when the grant lands.

### ECO-M-17 — LOW — KNOWN-OPEN(E09; GLOBAL-007 owner) — One USD ladder, no regional tiers. Already recorded; it compounds ECO-M-8 for the stated market.

### ECO-M-18 — LOW — KNOWN-OPEN(RT-L2) — Referral Jade (20 per side, 5 a month) from alt accounts is only delayed. Small (100 Jade a month).

---

## 4. Checked and sound (no finding)
- Skip price level: now within the genre band (section 0); E05's "2× genre" part is fixed.
- Stipend repriced to 360 (E03 fixed as written); refund debt, one purchase per offer showing (`village.ts:1306-1307`), under-18 cap, Jade-only skips confirm.
- Starter Pack can no longer be lost to the Bundle or to a refused try (`offers.ts:50-53`, `village.ts:741-743`): E01 fixed as written (but see ECO-M-2 and ECO-M-3).
- Computer Alliance War needs an attack and settles a bounded number of weeks; generated Gang Wars pay no Jade (E12/E13 fixed).
- Top-ups cannot be turned into a free-standing exchange; army-finish price keeps skip-and-raid 4.5× cheaper than a top-up but not free.
- Balance bundles never carry combat numbers and are signature-checked (`main.ts:397`); not re-tested here.

## 5. Not verified
- Nothing was executed against the game: `node_modules` is missing, so no test or sim ran; all sim behaviour is from reading the code, all model numbers are from the generated `CAMPAIGN.md`.
- Achievement Jade by Keep 10 (≈ 1,300) is an estimate from tier thresholds, not a simulation.
- ECO-M-1's skip path was read, not run: `skip()` (`village.ts:1093-1104`) settles the Keep inside the command and returns only a `skip_used` event, and `keep_reached` appears nowhere but `controller.ts:577`.
- Retention, conversion and eCPM figures are genre estimates, not data from this game (it has no players).

---

## Why this won't make money (10 lines)
1. A free player finishes the game in 104 days with two artisans, spends zero Jade and ends with 1,329 in the bank; nothing in the design ever requires or strongly rewards paying (ECO-M-6).
2. Free Jade is still about 390–605 a month plus 3,706 one-time, the $9.99 pack every month; all three paid builders are free within the first month (ECO-M-7).
3. No player sees any offer before day 3 (casual: day 6–7), and only after typing a birth year; roughly 80–90% of installs are gone by then (ECO-M-3, estimate).
4. The best recurring offer, the $4.99 Keep Celebration, fires only if the app is open at the second a multi-day Keep timer ends, and never after a Jade skip (ECO-M-1, new).
5. In builds without a store (all of today's deployed builds) offers still pop up and the once-per-account Starter Pack is consumed (ECO-M-2, new).
6. There are no ads of any kind in a game aimed at cheap Android phones worldwide, where ad revenue would plausibly exceed IAP (ECO-M-8, estimate).
7. The public web build is the full online game with no store and no ads, and `?sandbox` gives unlimited free Jade whose village loads into a normal install by save code (ECO-M-9).
8. Offers stop at $4.99 and one per session; a player buying every deal spends about $20 a month, then hits a 2–3× price cliff with no first-purchase bonus or anchor pack (ECO-M-5, ECO-M-13, ECO-M-14).
9. The cheapest large purchase (rushing Keeps, $363) leaves the buyer weaker than a free player, and bought resources are raided at 20% a hit with no shield for sale (ECO-M-11, ECO-M-12).
10. Beyond three huts, the $99.99 buyer can only buy colour swaps or skip 4.5% of the timers; there is no scaling utility sink for the top spenders who carry this genre (ECO-M-15).
