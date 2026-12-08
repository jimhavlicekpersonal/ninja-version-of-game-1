# Money audit (2026-12-08): what stops Kagemura from earning

Audited commit `33eae66` (tip of `main`). Question asked by the owner: what will prevent this game from making money. This is a report, not a fix pass: no game, server or data file was changed, and no finding here is entered in the ledgers behind `docs/OPEN.md` (that is an owner call; section 7 says which rows would be new).

**Method.** Four passes: the purchase pipeline read end to end ([evidence/A_purchases.md](evidence/A_purchases.md)), the economy recomputed from `src/gameplay/data/*.json` ([evidence/B_economy.md](evidence/B_economy.md), scripts `econ.cjs.txt`, `ladder.cjs.txt`), growth, measurement and store readiness ([evidence/C_growth.md](evidence/C_growth.md), including `npm run release:preflight` output), and a production build (`npm run build`, no environment variables, as `deploy.yml` builds it) played on an emulated Pixel 7 in Chromium (scripts `tutorial-autoplay.cjs.txt`, `store-walk.cjs.txt`; three screenshots).

**Limits.** No phone, no store sandbox, no deployed server and no real player were involved. `npm test` was not run for this report. Free-player pace comes from the generated model in `docs/game-theory/CAMPAIGN.md`, not from people. Conversion, retention and ad figures are genre estimates and are labelled so. Store-policy statements are from general knowledge and need checking against the consoles.

Each finding is marked **ran** (seen in the running build), **read** (read in current code or data), **computed**, or **analysis**; and **new** or **known** (`<ledger id>`).

---

## 1. Verdict

The game cannot take a single payment today, and if it could, its own design would talk most players out of paying. Three layers, in order:

1. **Nothing is for sale anywhere.** No publisher, store accounts, products, signed build or server exist; the only build in public hands says "Purchases are not available in this version" (ran).
2. **A free player never needs to pay and is rarely asked.** The model player finishes all 15 Keeps in 104 days with the two starting artisans, spends no Jade and ends with 1,329 in the bank. The first offer of any kind appears on day 3 at the earliest, and only to players who typed a birth year.
3. **The business cannot see or steer itself.** No install attribution, retention only from adults who opt in, revenue only from store consoles, no ad revenue in a game aimed at markets that pay through ads.

The engineering underneath is strong: receipts are verified properly, each transaction is credited once, refunds are clawed back, prices come from the store. The purchase code is not what is losing the money.

---

## 2. Layer one: nothing can be sold today

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| M-01 | BLOCKER | No business exists. `npm run release:preflight`: 27 items open, 7 blocking a store build (operator, support email, deletion URL and terms date empty; Terms a draft; `APP_ID` unset, so the legacy `com.toadstoolkingdoms.app`; `VITE_PUBLIC_URL` unset). Every fact in `public/legal-config.js` is an empty string. | ran (preflight) | known (OWN-01..35, INT-01) |
| M-02 | BLOCKER | No server is deployed and the default build is offline only (`VITE_SERVER_URL` unset): no real opponents, no purchase verification, no cloud save, no statistics. | ran, read `src/main.ts:393` | known (OWN-15, SEC-01) |
| M-03 | BLOCKER | No signed AAB or TestFlight build has ever been produced. The Android workflow's green tick is a debug APK; the release job exits green without keys and has no Play upload step. | read `.github/workflows/android.yml` | known (GLOBAL-017) |
| M-04 | HIGH | **Server release is red on `main` at this commit** (run of 2026-12-07 21:12 UTC, `tests/backend/server/stats-restore.test.ts`; image, staging and production jobs skipped). The same commit is green in the other workflow, so probably an order-dependent test. Not reproduced here. | ran (GitHub Actions API) | **new** |
| M-05 | HIGH | **The only public build is the whole game with no store and no way out.** GitHub Pages serves every feature; `paymentPath` returns `unavailable` on the web; the store URLs are read once, for the native Update button; no app banner, no "get the app". Friend and replay links land here. When a server URL is set, this becomes the full online game free for ever. | ran ([web-build-store.jpg](evidence/web-build-store.jpg)), read `src/backend/payments/select.ts:31-35`, `src/main.ts:410` | new as a funnel finding (role of the web build raised in STATE_OF_THE_GAME 3.10, undecided) |
| M-06 | HIGH | `?sandbox` and `?debug` work on the public build: a free instant store and time skips one query string away. The sandbox village is separate and the server refuses it, so this is an offline cheat, but it is also a free answer to "what would paying get me". | ran ([sandbox-store.jpg](evidence/sandbox-store.jpg)), read `select.ts:13-16` | known behaviour, new as a revenue point |
| M-07 | HIGH | The repository is public with no licence, the exploit catalogues, the anti-cheat code and a factory that builds new games from it. A reskin, or the name, can reach the stores before the owner. No trademark search is recorded for "Kagemura" or "Ninja Clans". | ran (GitHub API: `private:false`, `license:null`) | known (REPO-2, D12, OWN-02) |

---

## 3. Layer two: the design does not convert

### 3.1 A free player never needs to pay

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| M-08 | BLOCKER (design) | **The free path is complete and fast.** Regular model player (4 sessions a day): Keep 5 on day 3.5, Keep 8 on day 19, Keep 15 on day 103.6, 0 Jade spent, 1,329 banked, about 43 hours of play in total. Day 0 already has four build queues (2 artisans + 2 free garrison-crew slots). | `docs/game-theory/CAMPAIGN.md:13-17`, `economy.json` `garrisonCrew` | known (ECO-03 partial, E19) |
| M-09 | HIGH | **Free Jade is still about the $9.99 pack every month**: roughly 390 / 530 / 605 a month at Keep 3 / 8 / 15, plus 3,706 one-time (start 500, achievements 3,115, obstacles). The streak was cut after the November audit, and the 28-day calendar and league chests gave most of it back. All three paid artisan huts (1,750 Jade) are free within about a month. | computed (B section 0) | known E05, **claimed fixed, not in effect** |
| M-10 | HIGH | **Content ends.** 43 hours and 15 weeks of play reach the last Keep; after that there are the Trials and research. A game that earns from a top few percent needs somewhere for them to be in month 6. | `CAMPAIGN.md`, GT-15 | known (GT-15) |
| M-11 | MEDIUM | **Nothing worth owning.** Everything permanent costs 9,180 Jade ($122): three huts (1,750), twelve recoloured Keep roofs (6,750), decorations (680). 30 of the 42 looks cannot be bought at all. The $99.99 buyer can skip 4.5% of the building timers or buy roofs. There is $7,500 of skip depth on paper and no reason to walk into it. | computed (B section 0), ran (Looks tab) | known (E19) |

### 3.2 Players are rarely asked, and sometimes asked where nothing can be bought

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| M-12 | HIGH | **No offer before day 3** (one visit a day: day 6 or 7). An offer needs a stated adult age, an account 24 hours old and a started timer over one hour; the first Keep timer that long is Keep 4 to 5 (72 minutes), which the model starts around day 3.4. Most installs of any free game are gone by then (estimate). The November fix made the Starter Pack impossible to lose; it did not make it early. | read `src/gameplay/sim/offers.ts:16-18,45`, `offers.json`, buildings data; computed | known E01/E02, **fixed in letter only** |
| M-13 | HIGH | **The Keep Celebration ($4.99, the best repeat offer) almost never fires.** It is raised only from `tick()` when the app is open at the moment the Keep timer ends. A Keep that finishes while the player is away (every multi-day one) or by a Jade skip never raises it. The one test keeps the app open. | read `src/gameplay/control/controller.ts:577` (only caller), `:171`, `:240` | **new** |
| M-14 | HIGH | **Offers fire in builds with no store.** `triggerOffer` never asks `payments.available()`, so on the web build an adult is shown an offer that cannot be bought and the once-per-account Starter Pack is spent for that village. | read `controller.ts:348-360` | **new** |
| M-15 | MEDIUM | War Supplies is lost for the week when its one try is refused (the week is marked before the trigger). One offer per session; no offer above $4.99; no first-purchase bonus; no anchor. | read (B: ECO-M-4, ECO-M-5) | **new** |
| M-16 | MEDIUM | **The Store is merchandised backwards.** Cheapest pack first, the $99.99 pack and the Stipend (the best value in the list) below the fold, identical gem icons, no "most popular" or "best value" marker beyond a percentage. | ran ([sandbox-store.jpg](evidence/sandbox-store.jpg)) | partly known (E04) |
| M-17 | LOW | Running out of Jade mid-action is a four-step detour with no pack sized to the shortfall. | read (B: ECO-M-16) | new |

### 3.3 A payer has reasons to stop

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| M-18 | HIGH | **The cheapest big purchase makes the buyer's game worse.** Rushing Keeps 1 to 15 costs 27,204 Jade ($363). The model rusher then loses 63% of its loot to raids and holds none of them; the only guard is a warning line. | computed, `CAMPAIGN.md` rusher rows | known (E06, ECO-08) |
| M-19 | MEDIUM | **Bought resources can be raided away within the hour** (20% a hit) and no shield is sold. That is the classic refund and one-star review. | read (B: ECO-M-12) | **new** |
| M-20 | MEDIUM | **A rational payer stops at $7.98 a month.** The Season Scroll (462 to 1,378 Jade-equivalent per dollar plus 20% faster builds) and the Stipend (120) dwarf every pack (45 to 75). The weekly Artisan's Bundle (130 per dollar) beats the best pack at nearly twice the rate for as long as the fourth hut is left unhired. | computed (B section 0, ECO-M-13, ECO-M-14) | partly known (E03, E07); the Bundle inversion is **new** |
| M-21 | MEDIUM | **No recurring revenue.** Nothing auto-renews; the Stipend and the Scroll are consumables bought by hand each month. Typing them as consumables is also an App Review risk for restore, and App Store product ids cannot be reused once created: decide before creating them. | read (A: PAY-6, PAY-7) | known decision |

### 3.4 The model and the market point in opposite directions

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| M-22 | HIGH | **No ads of any kind**, and "no ads" is a listing promise, in a game whose stated target is cheap Android phones worldwide in 50 languages including Hausa, Yoruba, Amharic and Odia. Those markets pay through rewarded video, not through a $0.99 to $99.99 dollar ladder. | read (grep: no ad SDK in `src`, `android`, `ios`); analysis | **new** |
| M-23 | MEDIUM | One USD ladder, no regional price plan. Vietnamese and Indonesian are shipped languages for territories the checklist says to exclude until licensed. Several listing languages are not store metadata locales (to verify in the consoles). | read; analysis (C: GRO-7, GRO-26, GRO-28) | known (GLOBAL-007, OWN-28), GRO-7 new |
| M-24 | MEDIUM | The ethics rules (no random sales, no ads, no pop-up offers for minors or unknown ages, no streak loss) remove most of the genre's revenue levers at once. They are a legitimate brand choice and several are legally prudent; the forecast has to be built on what is left, and nothing in the repository does that. | analysis (C: GRO-27) | new |

---

## 4. Layer three: purchases that are paid for and then go wrong

The main path holds (product ids match in `store.json`, `Products.storekit` and `SHIPPING.md`; both native plugins are present; finish and consume run only after the grant; a replayed receipt gets 409; refunds are clawed back). These are the edges. All read in code; none exercised on a device.

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| M-25 | HIGH | **Nothing proves the live server can verify purchases.** No CI or preflight check looks for the `purchases-apple` / `purchases-google` capability; `server/config.ts` builds no Google verifier if either variable is missing and reports nothing. Players on a server-held village are then told purchases are not set up; device-held villages buy unverified with no refund clawback. | read `server/config.ts:268`, `tools/release/check-store-ready.mjs` | **new** |
| M-26 | HIGH | **App Review will probably hit the sandbox credit cap.** On production, sandbox purchases are credited up to $10 per buyer by default. A reviewer who buys a $19.99 pack, or a third $4.99 item, is charged in the sandbox and refused. That reads as a broken purchase and is a likely first rejection. | read `server/config.ts:280-282`, `server/core/purchases.ts:407-417` | new angle on SEC-12 / ECO-07 |
| M-27 | MEDIUM | **A failed store attempt locks the Starter Pack, offers, Scroll and Stipend for the length of the intent hold.** The intent is released only when the store says cancelled or pending; any other failure leaves it open and the one-open-intent rule refuses the retry. | read `controller.ts:403-408`, `purchases.ts:234-241` | **new** |
| M-28 | MEDIUM | **With a server built in, every purchase needs the full online state**: accepted terms, an age band and a compatible build. Decline the terms, run an outdated build or meet an outage, and the game says "Connect to the internet to buy". | read `src/backend/net/connection.ts:305-306` | **new** (an earlier audit marked offline purchase PASS) |
| M-29 | MEDIUM | **A paid receipt the server permanently refuses is retried silently at every start.** Over-cap, duplicate one-time product, another player's receipt: the player is charged and never told. On iOS nothing refunds it automatically. This is where chargebacks come from. | read `controller.ts:494-501`, `src/main.ts:488-492` | **new** |
| M-30 | LOW | The under-18 cap refusal is English with a dollar figure; the cap is counted at catalogue USD; where a store demands age verification the purchase ends in a text box with no link. | read (A: PAY-8..10) | partly known (C01) |

---

## 5. Layer four: it cannot be measured, found or brought back

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| M-31 | BLOCKER for paid installs | **No attribution at all**: no Install Referrer, SKAdNetwork / AdAttributionKit, measurement partner or `utm` field anywhere. Money spent on installs cannot be traced to a campaign. | read (grep over `src`, `server`, `android`, `ios`: no match) | **new** |
| M-32 | HIGH | **Day-1 retention and revenue per player cannot be answered on launch day.** Statistics come only from adults who tap Share on a one-time banner, under a random id that cannot be joined to accounts or purchases. Revenue is "the store consoles". The soft-launch kill line (day-1 under 25%) runs on that sample. | read `src/main.ts:445,520-548`, `docs/store/SOFT_LAUNCH.md:29` | **new** as a finding |
| M-33 | HIGH | **The reminder ask has one trigger and one shot ever** (an upgrade over an hour), and Android push is off unless a flag and Firebase are set. Reminders are the cheapest retention there is. | read `src/presentation/ui/hud.ts:230,484-492` | **new** |
| M-34 | MEDIUM | Crash reports are off twice (no DSN; opt-in when set). Remote balance bundles and experiment arms exist and are switched off (no public key in the deploy). | read, preflight | known (STB-12, D7) |
| M-35 | MEDIUM | Store page: no screenshot sets, feature graphic or video committed; the icon is a building where the genre sells a face; iOS ships universal so iPad screenshots are required; Vietnamese keywords are 101 characters (limit 100). | read, script (C: GRO-6, GRO-8, GRO-22) | mostly new, small |
| M-36 | MEDIUM | Referral is close to inert: 20 Jade a side, adults only, a code typed by hand, five a month. Cold start: every ladder and alliance is generated opponents on day one, labelled as such by rule. | read (C: GRO-21, GRO-25) | known (GT-14, RT-L2) |

---

## 6. The first five minutes (ran, emulated Pixel 7, production build)

- **Tutorial step 3 stalls** ([tutorial-step3-stall.jpg](evidence/tutorial-step3-stall.jpg)). Step 2 ends with "tap it, then Collect", which leaves the Coin Mint sheet open. Step 3 then says "tap the castle, then Upgrade" with no ring (the ring is suppressed under an open sheet), the sheet covers the Keep, and the largest button on screen is the Coin Mint's own green "Upgrade to Lv 2". A new player's obvious tap upgrades the wrong building and stops its production. A scripted player sat here for four minutes; a person would find the close button, but this is step 3 of 9 in the first minute. **New.** Related: RUN-2 (step 6).
- **Step 2 waits about 30 seconds** for a coin to float before anything can be tapped.
- **Skipping the tutorial lands on two stacked prompts**: "enter your year of birth" and "this browser may delete your village". The age prompt is what gates every offer (M-12); "Not now" leaves the player without offers until they find it again.
- First paint to a playable village took 6 to 12 seconds in the emulator. Emulator timing proves nothing about a phone; noted, not a finding.

---

## 7. What to do, in order

Frank version: fixing layer three or four before layer one is polishing a shop with no door.

1. **Owner, this month (no code can do it):** legal entity, developer accounts, bundle id, the 13 products, a domain, a hosted server, a trademark search. Make the repository private or license it (M-07). Decide the web build's role: a demo that hands off to the app, or a paid web game (M-05).
2. **Choose one market plan (M-22 to M-24).** Either a tier-1 purchase game (six or seven reviewed languages, art and paid installs with attribution), or a worldwide game with rewarded ads and regional prices. The current plan is the second audience with the first model.
3. **Make someone need the Store (M-08, M-09, M-11).** Cut recurring free Jade to roughly 100 to 150 a month and move daily gifts to resources; add a sink that scales (something a month-6 player wants every week); sell a shield (M-19).
4. **Ask earlier and reliably (M-12 to M-16).** Starter Pack inside the first session's first real wait; raise the Keep Celebration on load and after a skip; never trigger an offer where nothing can be bought; reorder the Store with an anchor.
5. **Close the paid-then-broken edges before review (M-25 to M-29)**, starting with the sandbox credit cap and a CI check that the deployed server advertises purchase verification.
6. **Measure before spending (M-31, M-32):** attribution and a server-side cohort and revenue report that does not depend on opt-in.
7. **Fix tutorial step 3** (close the sheet when step 2 completes). Smallest change on this list, and it is in every player's first minute.

**Rows that would be new in the ledgers** if the owner wants them tracked: M-04, M-05, M-13, M-14, M-15, M-19, M-22, M-25, M-26, M-27, M-28, M-29, M-31, M-32, M-33, the Bundle inversion in M-20, and tutorial step 3.

**Claimed fixed in November, not holding in effect:** E05 (free Jade, M-09) and E01/E02 (first offer, M-12). The code changes are present; the outcome they were meant to produce is not.
