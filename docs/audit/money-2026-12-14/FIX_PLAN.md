# Money audit and fix plan, 2026-12-14 (audited commit `33eae66`)

Goal set by the owner: **this game needs to make money.** This file is written for an AI coding agent to follow.
It is a snapshot: revalidate every item against current code before acting on it. Nothing here establishes
release readiness. Evidence (four lane reports, 20 screenshots) is in [`evidence/`](evidence/).

## 0. Agent prompt (read this first)

You are fixing Kagemura so that it can earn money. Work through section 3 in order, one work package (WP) per
session and per branch.

1. Read the root `CLAUDE.md`, `AGENTS.md` and `docs/OPEN.md`, then the `CLAUDE.md` of the compartment that owns
   the WP. Stay in that compartment's lane; a need in another lane goes into its `REQUESTS.md`
   (`docs/art/`, `docs/game-theory/`, `docs/backend/`), or the WP is run as an INTEGRATION session.
2. Open the evidence finding named in the WP (for example `evidence/02-playthrough.md` P-01) and re-check its
   file-and-line claims against the current code. If the code has moved, fix what is true now and say so.
3. Never weaken an invariant in `CLAUDE.md`. In particular: nothing random is sold; no offer pops up for minors
   or unknown ages; real prices only in the Store and its confirm step; generated opponents stay labelled; no
   streak or calendar wipes; statistics only from opted-in adults. Every fix below was chosen to fit inside them.
4. Follow the bump rules: state change → `SAVE_VERSION` + migration; combat data or rules →
   `npm run rules:snapshot` **before** bumping `SIM_RULES`, server deployed before the game; protocol change →
   `docs/PROTOCOL.md` + contract tests; database change → a new numbered migration. New interface text goes
   through `t()` with English in `locales/en/ui.json`, then `npm run i18n:extract && npm run i18n:sync`.
5. A WP marked **owner gate** needs the owner's answer from section 2 first. If the answer is not recorded in
   `docs/DECISIONS.md`, do the ungated parts, stop, and report what is waiting. Do not pick the answer yourself.
6. Finish every WP with: `npm test`, `npm run lint`, `npm run build`; for server work also
   `npm run typecheck:server` and `npm run server:build`; for costs, times, loot or combat numbers also
   `npm run test:slow`, `npm run balance:armies`, `npm run balance:campaign`, then `npm run status`.
7. Record the closure in section 6 of this file: WP id, fixing commit, what was verified, what was not (device,
   store, real players). A passing unit test is not a device or store result; say which one you have.

Baseline on 2026-12-14 at `33eae66`: `npm test` 387 files / 2,939 tests passed (25 skipped without Postgres and
Redis, 6 expected failures); `npm run lint`, `npm run build`, `npm run typecheck:server` passed;
`npm audit --omit=dev --audit-level=high` reported 0.

## 1. Verdict

The code is healthy. The business is not there yet. In order of how much money each costs:

1. **No build a player can reach can take a payment.** The only deployed build is the web/PWA, whose Store is one
   red line. Selling needs the owner's store accounts, products, keys and a hosted server (section 4).
   None of the 35 owner steps is done. No code replaces them.
2. **The first raid is a scripted defeat.** The tutorial moves on after one trained warrior of 20; the raid is two
   minutes of watching, ends "Defeat", and takes 14 Honor (`evidence/screens/12-first-raid-result.jpg`). Players
   who quit here never see a price.
3. **Free players have no reason to pay.** Model players reach the top Keep spending nothing and finish with about
   1,300 unspent Jade. The best purchases (third and fourth artisan) are paid by free Jade. The early wall is
   Coins, and a Coin top-up there costs $21–36 while skipping the timer costs 32 Jade.
4. **The first offer and the reminder ask arrive on day 3.5–7.** Both wait for the first 1-hour upgrade. A player
   who leaves in the first three days was never asked for either.
5. **There is one revenue stream.** No ads, no subscription, no cosmetics for money, no web checkout. Recurring
   spend is capped at $7.98 a month. New content ends at about day 104.
6. **Money can leak.** A forged device save brings up to 6,000 Jade (about $80) to a fresh account; cash-style
   Google payments that clear while the game is closed are refunded after three days; staff cannot find or
   re-deliver a purchase; the owner cannot see revenue or the purchase funnel.

What is sound and should not be reworked: receipt verification and refunds on the server, the under-18 cap, save
safety, battle replay, the deploy shape (one container plus Postgres, about $20–60 a month), robustness under
reload, offline and rotation, and first-load size (745 KB).

Limits of this audit: no real phone, no store sandbox, no deployed server, no real player. Retention and pace
figures are model-player results (`docs/game-theory/campaign.json`), never observed behaviour. Frame rates come
from headless Chromium with software rendering.

## 2. Owner decisions (answer these; the plan's defaults are recommendations)

| # | Decision | Recommended answer | Gates |
|---|---|---|---|
| O1 | Web build: app-only, or add a web checkout later | App-only at launch with "Get the app" links; web checkout through a merchant of record after store revenue exists | WP-12, WP-33 |
| O2 | `REQUIRE_SERVER_VILLAGE` at launch (existing D8) | On from day one | WP-08, WP-10 |
| O3 | Import Jade allowance for device saves | Starting 500 + about 10 a day of account age + a small Keep term; excess held for support, not destroyed | WP-08 |
| O4 | Artisan prices | 500 / 1,000 / 2,000 (today 250 / 500 / 1,000), starting Jade stays 500 | WP-17 |
| O5 | Early Coin top-up price | One Keep upgrade's shortfall for 150–350 Jade at Keeps 3–7 | WP-18 |
| O6 | Starter Pack on day 0 | Yes: `minAccountHours` 0 for the Starter Pack only (still stated adults only) | WP-06 |
| O7 | Casual loot loss (existing D3) | At most 50 % of looted for casual, 60 % for explorer; built defenses hold 30–40 % | WP-23 |
| O8 | Honor from generated bases (existing D2) | Lost defenses cost no Honor; generated-base wins earn about half | WP-25 |
| O9 | Rewarded ads | Yes: opt-in, stated adults only, fixed reward shown first, daily cap, never a pop-up | WP-30 |
| O10 | Higher Season Scroll tier and larger Stipend | Yes, as two new store products | WP-21 |
| O11 | Sandbox purchases on production | TestFlight builds point at staging; production credits Sandbox only for fresh accounts | WP-14 |
| O12 | Crash reports (existing D7) | Ask once at first launch | — (owner + existing STB-12) |
| O13 | Repository visibility (existing D12) | Private before launch: this folder and the older exploit notes are readable by cheaters | — |
| O14 | Content runway | Commit to a content drop every 6–8 weeks and hero progression before a wide launch | WP-31, WP-32 |

## 3. Work packages, in order

Sizes: S under a day of agent work, M a few sessions, L a project. "Lane" is the session type in `AGENTS.md`.

### Phase 1: the first ten minutes (do first; no owner gate)

| WP | Fix | Evidence | Lane | Notes and acceptance |
|---|---|---|---|---|
| WP-01 (S–M) | **The first raid is a win.** Ring the suggested-army Train (or a fill button) instead of +1; keep the `train` and `finishTrain` steps open until the Courtyard is full (or a set minimum, e.g. 10). The tutorial target is a base that army always three-stars; the tutorial raid never costs Honor; a battle ends at once when no warrior is alive or deployable. | P-01 | GUI (`ui/tutorial.ts:90-106`) + GAME THEORY (target, Honor rule, early end) | A weaker scripted base is data, not a rules change; the early-end rule is a battle rule → `SIM_RULES` procedure. Test: a tutorial driven with one +1 tap does not advance; a scripted first raid with the suggested army returns 3 stars and Honor ≥ 0. |
| WP-02 (S) | **No dead rings.** Ring Collect only when something can be collected; ring a build card only when an artisan is free; no ring on Army while the Courtyard is at level 0. Better: first Mint holds coins at once, Courtyard placed first, first Courtyard build about 5 s. Closes RUN-2. | P-05 | GUI + GAME THEORY (the 5 s build time) | DOM test per step: the ringed element accepts the tap. Update RUN-2 in its ledger and run `npm run status`. |
| WP-03 (S) | **One interruption at a time after the tutorial.** Queue: daily chest → age question → storage banner → tips. Hide the lesson bubble while a dialog is open unless its target is inside it. Rename to "Tips", drop "1 of 18". | P-04 | GUI (`tutorial.ts:115-127`, `:430`, `styles.css:584`, `main.ts:1003-1016`) + INTEGRATION for `main.ts` | DOM test: the chest's Claim and Open buttons are not covered at 412×915 and 320×568. |
| WP-04 (S) | **No banner over battle controls.** Never show or keep the storage banner while the battle HUD is up. | P-08 | INTEGRATION (`main.ts:97`, `:1012-1016`) | DOM test. |
| WP-05 (S) | **Clear result screen.** For the tutorial and first few raids: one primary button (Return home, or Train and raid again), the rest under "More"; rename "Try"; the empty-camp Attack dialog gets a primary "Train warriors". | P-09 | GUI (`battleHud.ts`) + INTEGRATION (`app.ts:321`) | New text through `t()`. |
| WP-06 (S) | **Ask early.** Move the long-wait threshold into data and set it to 600 s: the reminder ask (`hud.ts:230`) and the Starter Pack trigger (`sim/village.ts:743`) both fire in session 1. With O6: `minAccountHours` 0 for `starter_pack`. | G-01, M-06 | GAME THEORY + GUI | No save bump (`longWaitSeen` exists). The reminder change needs no owner gate; the `minAccountHours` change does (O6). Offers tests + HUD DOM test. |
| WP-07 (S) | **Purchase confirm cannot be double-tapped into a second purchase.** About 800 ms lockout on all buy buttons after a purchase or a closed confirm; one confirm at a time; the confirm's button enabled 400 ms after it appears. | P-02 | GUI (`economyUi.ts:170-230`) | happy-dom test: four clicks at one point buy exactly one pack. |

### Phase 2: able to take money, and keep it

| WP | Fix | Evidence | Lane | Notes and acceptance |
|---|---|---|---|---|
| WP-08 (S) | **Import allowance tied to what a free player can hold.** **Owner gate O3.** | B-01 | BACKEND (`server/core/villageImport.ts:63-65`, `:158-160`) | Test in `tests/backend/server/villageImport.test.ts`: a fresh account with 6,000 Jade keeps about 500, the rest is held. No migration. |
| WP-09 (S) | **Google product id fails closed.** Refuse when the answer has no `productId`, or move to the `productsv2` endpoint that takes only the token. | B-03 (suspected) | BACKEND (`server/payments/google.ts:130`) | Test with a fake answer lacking `productId`. Confirming against a real licence-tester purchase is an owner/staging step: record it as not done. |
| WP-10 (S) | **No unverified purchases in a build that has a server.** Online play off → the Store says "Go online to buy". `tools/release/check-store-ready.mjs` blocks a store build without `VITE_SERVER_URL`. | B-05, M-11 | INTEGRATION + BACKEND client | Text in 50 languages. Purchase tests in `tests/gameplay/control`, DOM test for the message. |
| WP-11 (M) | **Credit Google purchases from server notifications.** Handle the purchased one-time-product notification: find the player through the purchase intent, run the same credit path as `redeem`, acknowledge. | B-02 | BACKEND (`google.ts:212-216`, `purchases.ts:621-631`) | No protocol bump, no migration. Tests in `tests/backend/server/`. Needs the owner's Pub/Sub subscription to work live. |
| WP-12 (S) | **Stop burning offers where nothing can be sold; give the web Store an exit.** `triggerOffer` returns null when payments are unavailable (not the mock). Web Store: greyed packs with "Get the app" links (`VITE_APP_STORE_URL`, `VITE_PLAY_STORE_URL`), no red error, hide the Jade "+". Optional migration clearing `offers.lastShown.starter_pack` for villages with no purchases (`SAVE_VERSION` bump). | M-04, P-03, M-01 | GAME THEORY (`control/controller.ts:348-364`) + GUI (`economyUi.ts`) | Follows O1. Test: no `offer_shown` when the provider is unavailable. |
| WP-13 (M) | **Support can find and re-deliver a purchase.** Lookup by store order or transaction id; idempotent re-delivery; a staff "grant product" with a required note; admin page section. | B-04 | BACKEND (`server/routes/staff.ts`, `server/core/admin.ts`, `server/adminPage.ts`) | No migration (index exists). Staff-logged. |
| WP-14 (S) | **Refund and review safety.** Production warning and a metric when no Apple notification has ever arrived; count test credit per environment and (O11) credit Sandbox in production only for fresh accounts. | B-08, B-07 | BACKEND | Alert rule added beside the existing ones; `docs/ops/RUNBOOK.md` section. |
| WP-15 (M) | **Revenue and funnel the owner can read.** `GET /admin/v1/revenue` over the purchases table (cents by day, product, store, storefront, refunds). New events `store_open`, `purchase_start`, `purchase_end`, `age_prompt` in `analytics/events.ts` and the server's accepted list. | M-05 | BACKEND + GAME THEORY | Privacy invariant unchanged: events still only from opted-in adults; the revenue report is the server's own sales ledger. Contract file change → INTEGRATION. |
| WP-16 (S–M) | **Compile iOS in CI.** A macOS job on pull requests touching `ios/` or `capacitor.config.ts`: `npx cap sync ios`, `xcodebuild build -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO`. Then fix what it finds. | B-06 | BACKEND (`.github/`, `ios/`) | The five Swift plugins have never been compiled; expect errors. |

### Phase 3: reasons to pay (balance work; re-run the campaign after each)

| WP | Fix | Evidence | Lane | Notes and acceptance |
|---|---|---|---|---|
| WP-17 (S) | **Artisans become the first purchase.** **Owner gate O4.** `builderHutCosts` [500, 1000, 2000]; the tutorial's Jade lesson points at hiring the third with the starting 500; the Artisan's Bundle is sized to the next hut (two tiers). | G-05 | GAME THEORY (`economy.json`, offer rule) + GUI (lesson text) | Existing huts stay: no save bump. Server replays `place`: deploy the server first. Campaign gates must still hold (Keep 15 inside its day band). |
| WP-18 (S) | **A Coin top-up a person would buy.** **Owner gate O5.** Re-curve `topUpScaleByHall` for Keeps 3–7 with `tools/balance/topup.mjs`; size the Keep Celebration to 25–30 % of the next Keep upgrade. | G-02 | GAME THEORY (`store.json`) | Still a top-up for one action. `tests/gameplay/economy/topup.test.ts` has a "rush costs more at every Keep" guard to re-decide. Server first. |
| WP-19 (S) | **A Store worth opening.** Starter Pack visible inside the Store for stated adults after the first won raid. Season Scroll card: when reachable tiers are 0 show the full track ("up to N Jade and the look"), one day count. Unknown-age players get a button to the age screen on the Offers tab. Request distinct pack art from ART. | P-07, M-06 | GUI + GAME THEORY (`sim/pass.ts:110-149`) | No pop-up is added: everything is inside a screen the player opened. |
| WP-20 (S–M) | **Sell the next raid.** "Finish training" with its Jade price as the visible button on the empty-army screen; a second queued army as a Season Scroll benefit. | G-10 | GAME THEORY + GUI | `SAVE_VERSION` bump only if the entitlement is stored per village. |
| WP-21 (M) | **More recurring value.** **Owner gate O10.** A higher Scroll tier and a 2× Stipend as new products; a returning-adult offer on `welcomeBack` after 7+ days (never after a loss, never for minors or unknown ages). | M-07, M-10 | GAME THEORY + BACKEND (product ids) | Owner creates the store products; `npm run store:storekit`; `npm run status` (product count changes). |
| WP-22 (M–L) | **Cosmetics shelf.** New look classes (walls, banners, warriors, heroes), seasonal looks with real end dates, a few looks sold directly for money. | M-08, G-12 | ART + GAME THEORY | Art requests in `docs/art/REQUESTS.md`. Not random, so inside the invariants. |

### Phase 4: reasons to stay

| WP | Fix | Evidence | Lane | Notes and acceptance |
|---|---|---|---|---|
| WP-23 (M) | **Defending means something.** **Owner gate O7.** In `raids.json`: raiders one Keep lower down to Keep 4, more new-player raids, lower raidable share until casual loss ≤ 0.5 of looted and capped defenses hold 30–40 %. Add lower-bound gates. | G-04 (GT-06, ECO-04) | GAME THEORY | Check the rules fingerprint test; bump `SIM_RULES` only if it moves, snapshot first. |
| WP-24 (M) | **New unlocks win.** Lift air, then tier 3–5 shadow and siege, until each composition in `ARMY_BALANCE.md` reaches 55 % destruction and the explorer player 0.9 stars. Raise the Keep 12 slack (`ranks.json`) and add a Keep 12 floor to the gates. | G-06, G-11 (GT-03, GT-08) | GAME THEORY | `SIM_RULES` bump, snapshot first, server first. Full balance suite. |
| WP-25 (L) | **Someone attacks the player at launch.** The server schedules labelled computer raids on held villages while real raids are under a target rate, fading as real raids rise. With O8, generated-base wins earn reduced Honor. | G-08 (GT-01) | BACKEND + GAME THEORY | Protocol change + contract tests; migration if state is stored. Labels stay ("computer rival"). |
| WP-26 (M) | **Battles you can see.** After the first deployment glide to the action shot; hold-to-deploy by default; flash the nearest free ring when one fills; minimum on-screen warrior size. | P-06 | GUI (`render/cameraFrame.ts:81-90`, `BattleScene`) | Screenshot check at 412×915; store screenshots regenerate (`npm run store:screenshots`). |
| WP-27 (M) | **Overnight timers by day 2–4, same days-to-Keep.** Only after WP-06. Lengthen Keep 4→5 to about 4 h and 5→6 to about 8 h, cut their Coin prices to compensate. | G-03 | GAME THEORY (`buildings.json`) | `npm run test:slow`, campaign gates. |
| WP-28 (M) | **Menus with pictures.** Icon or portrait per event, tier and warrior; reward first, rules behind an "i"; one-sentence tutorial lines; Events leads with the running thing. | P-10 | GUI + ART | Text changes ripple to 50 languages. |
| WP-29 (S–M) | **Runtime hygiene.** Find and release what keeps each battle HUD alive (about 153 detached nodes and 12 listeners per visit); Playwright check that node count is flat over five switches. 44 px hit areas for the small targets; true shield line for practice targets. Idle-village CPU needs a real low-end device before any code. | P-11, P-13, P-12 | GUI | P-12 stays a device item until measured. |

### Phase 5: new revenue lines (large; after the game sells at all)

| WP | Fix | Evidence | Lane | Notes |
|---|---|---|---|---|
| WP-30 (M–L) | **Opt-in rewarded ads.** **Owner gate O9.** A rewarded-ad provider behind an interface (like `PaymentProvider`); a reward command with a daily cap; a button, never a pop-up; fixed reward shown before watching; off for under-18 and unknown ages; per-market consent. | M-03 | BACKEND + GAME THEORY + GUI | Adds an SDK: privacy manifest, data-safety form, `docs/store/PRIVACY.md`, tracking prompt rules. For the cheap-Android audience this is likely the largest line after packs. |
| WP-31 (L) | **Hero progression.** Hero levels bought with Shadow Ink on a timer, an Ink collector from Keep 5–6, the Shadow Captain from Keep 3, hero looks. | G-07 | GAME THEORY + GUI + BACKEND | `SAVE_VERSION`, `SIM_RULES` and protocol bumps. Existing heroes start at their Keep's level so nobody loses power. |
| WP-32 (L, recurring) | **Content train.** Tune the 12 planned buildings and the fourth hero until each passes `golive-gate.test.ts`; ship two or three every 6–8 weeks. Event tokens with a fixed-price token shop. | G-09, G-12 | GAME THEORY + ART | Each drop is a `SIM_RULES` bump. |
| WP-33 (L) | **Web checkout.** **Owner gate O1.** A merchant-of-record provider, webhook route, migration, protocol entry; signed-in account and server-held village required. | M-01 | BACKEND + INTEGRATION | Only after store revenue exists. |
| WP-34 (M) | **Tunable offers.** Let experiment arms vary offer contents inside a signed range; report payers and revenue per arm (needs WP-15). | M-09 | BACKEND | Owner call on whether players may get different Jade for one price. |

Existing ledger items worth doing alongside (already in `docs/OPEN.md`; close them in their own ledgers): API-1
remainder (leader remove-member), API-3 remainder (reporter age), SEC-13 and SEC-14 (run the Postgres test
variants and record them), ECO-03 (paying-player Jade model: needed before WP-17/18 numbers are final). Most other
"partial" code items there have no code left and wait on a staging run, a device or an owner value
(`evidence/03-backend-release.md`, "Open code items revalidated").

## 4. Owner-only path to the first dollar (no agent can do these)

1. Legal entity; Apple Developer and Google Play accounts with bank and tax details.
2. Final bundle id (`APP_ID`; today still `com.toadstoolkingdoms.app`, and Play never lets it change).
3. Domain; fill the 18 empty facts in `public/legal-config.js`; live privacy and terms pages.
4. Host the server: one container plus managed Postgres, production variables, `REQUIRE_SERVER_VILLAGE=1`.
5. Create the 13 products in both consoles with the ids in `store.json` (multi-quantity off on Play).
6. Keys: Sign in with Apple, push, App Store Server API, Google service account, Pub/Sub; set **both** stores'
   server-notification URLs.
7. GitHub secrets: Android upload keystore, App Store Connect key, team id, deploy hook, `VITE_SERVER_URL`.
8. Run the TestFlight and AAB jobs; on a real device do one sandbox purchase, refund and restore per store.
9. Listings, age rating, privacy labels, data-safety form, screenshots; submit to a small soft-launch market
   (`docs/store/SOFT_LAUNCH.md`).
10. Make the repository private (O13).

Full list: `docs/store/OWNER_CHECKLIST.md`. Steps 1–8 can run in parallel with phases 1 and 2.

## 5. What "done" looks like

- A stranger on a cheap Android phone wins the first raid inside five minutes, with no dead tap on the way.
- A stated adult sees the Starter Pack in session 1, inside the Store, and can buy it with one clear confirm.
- A purchase on either store is verified, delivered, visible to staff by order id, counted in a revenue report,
  and clawed back on refund.
- A fresh account cannot bring more Jade through a device save than a free player could hold.
- The model campaign still lands Keep 15 inside its day band, and the paying path is shorter by a margin a
  person would notice: third artisan, early top-up.
- Soft-launch numbers (`SOFT_LAUNCH.md`): tutorial ≥ 70 %, day-1 ≥ 35 %, day-7 ≥ 15 %. These need real players;
  no test in this repository can show them.

## 6. Closure records

| WP | Commit | Verified by | Not verified |
|---|---|---|---|
| | | | |
