# Kagemura: proposed changes to make the game earn

Companion to `docs/audit/money-2026-12-08/MONEY_AUDIT.md` (audited commit `33eae66`, 2026-12-08). The audit says what is wrong; this document says what to change, where, how to prove it worked, and in what order. Finding ids (M-01 to M-36) refer to the audit.

Nothing here has been implemented. Every number marked (proposed) is a starting point to be checked with the campaign model and then with real players; none is a measured result. Effort: **S** under a day, **M** one to three days, **L** a week or more, for one focused session of work.

## 1. The order that matters

| # | What | Who | Why first |
|---|---|---|---|
| 0 | Two decisions: the market plan and the web build's role | Owner | Phases 2 to 4 are different work depending on the answer |
| 1 | Existence: entity, store accounts, products, server, private repository | Owner | Nothing can be charged without it |
| 2 | Quick code fixes that are right under either plan (C-01 to C-09) | Code | Small, safe, no balance change |
| 3 | Economy: make someone need the Store (E-01 to E-08) | Code + owner sign-off | The largest revenue lever; needs a balance re-run |
| 4 | Measurement and acquisition plumbing (G-01 to G-06) | Code + owner | Must be in place before any money is spent on installs |
| 5 | Soft launch in a few markets, then tune from real numbers | Owner | The model is not players |

## 2. Phase 0: two decisions only the owner can make

### D-A. Market plan (audit M-22, M-23, M-24)

The game is built for one audience and priced for another. Pick one.

| | Plan 1: purchase game, tier-1 markets | Plan 2: worldwide, ads plus purchases |
|---|---|---|
| Launch languages | 6 or 7 with human review (en, de, fr, es, pt-BR, ja, ko) | All 50, long-tail ones machine-checked |
| Revenue | Purchases only | Rewarded video first, purchases second |
| Listing promise "no ads" | Kept | Dropped, replaced by "ads only when you choose" |
| Prices | Store tiers per country | Store tiers per country, lower floor in low-income markets |
| New work | Art, video, paid installs with attribution | Ad SDK, consent flow, age-gated ad rules, privacy updates |
| Conflict with current rules | None | "No ads" in the listing and the privacy labels; minors need a non-personalised, limited setup |

**Recommendation: Plan 1 for the soft launch.** It needs no new SDK, keeps the game's honest identity as a selling point, and gives a clean read on whether the core game holds players. Revisit Plan 2 with soft-launch data; rewarded ads can be added later, but a broken reputation for "no ads" cannot be undone.

### D-B. Role of the web build (audit M-05, M-06)

| Option | Effect |
|---|---|
| **Demo (recommended)** | Web plays to Keep 4 offline, then shows store badges and a link code that carries the village into the app. Friend and replay links open the app when installed |
| Full paid web game | Needs a web payment provider, tax handling and a second purchase path on the server. Large; only worth it after launch |
| Leave as is | The whole online game stays free with no store. Not viable once a server is live |

Also under this decision: remove `?sandbox` and `?debug` from the public build (C-08).

## 3. Phase 1: existence (owner)

All known and listed in `docs/store/OWNER_CHECKLIST.md`; repeated here because nothing else earns until they are done.

| # | Change | Audit |
|---|---|---|
| O-1 | Make the repository private, or add a licence that forbids reuse. Today it is public with the exploit catalogues and a tool that clones the game | M-07 |
| O-2 | Trademark search for "Kagemura" and "Ninja Clans" (classes 9 and 41) and a fallback name, before any listing | M-07 |
| O-3 | Legal entity, bank and tax details, Apple and Google developer accounts | M-01 |
| O-4 | New bundle id; fill the publisher facts in `public/legal-config.js`; final Terms | M-01 |
| O-5 | Create the 13 products. Decide first whether the Season Scroll and Clan Stipend are consumables or subscriptions (E-08): App Store product ids cannot be reused | M-21 |
| O-6 | Host the server (measured cost is small: an estimated $20 to $60 a month under 5,000 daily players), set `VITE_SERVER_URL`, deploy the server before the game | M-02 |
| O-7 | Upload key and App Store Connect key so CI produces a signed build | M-03 |
| O-8 | Store page assets: screenshot sets (phone and iPad), feature graphic, a 15 to 30 second video, and an icon test with a character face | M-35 |

## 4. Phase 2: quick code fixes (no balance change)

Each is small, independent and correct under either market plan.

| # | Change | Where | How to prove it | Effort | Audit |
|---|---|---|---|---|---|
| C-01 | **Tutorial step 3**: when step 2 completes, close the open building sheet so the Keep is visible and ringed | `src/presentation/ui/tutorial.ts` | Re-run `evidence/tutorial-autoplay.cjs.txt`: all nine steps finish unattended | S | audit section 6 |
| C-02 | **Never raise an offer where nothing can be bought**: `triggerOffer` returns early when `payments.available()` is false, before the once-only flag is spent | `src/gameplay/control/controller.ts` | Unit test: unavailable provider, long wait started, `offers.lastShown` stays empty | S | M-14 |
| C-03 | **Keep Celebration fires when the Keep is really reached**: also raise `keep_reached` when a Keep finished during offline catch-up in `start()` and after a Jade skip of the Keep | `controller.ts` | Tests: Keep finishes offline, then load; Keep skipped with Jade. Offer shown in both, still once per session | S | M-13 |
| C-04 | **War Supplies**: mark the week only when the offer is actually shown | `controller.ts` (`checkPrepOffer`) | Test: refused once, shown on the next eligible tick | S | M-15 |
| C-05 | **Release the purchase intent on every failed store attempt**, not only on cancelled or pending | `controller.ts` (`purchaseOnce`) | Test: store returns a failure, immediate retry is accepted | S | M-27 |
| C-06 | **Tell the player when a paid receipt is permanently refused**: one message with the reason and a support link, stop the silent retry, record it for support | `controller.ts`, `src/main.ts`, text in `locales/en/ui.json` | Test per refusal code; text goes through `t()` and `npm run i18n:sync` | M | M-29 |
| C-07 | **Prove the server can verify purchases before release**: preflight and the deploy check fail unless the server's hello lists `purchases-apple` and `purchases-google`; the server logs an error at start when a verifier is half-configured | `tools/release/check-store-ready.mjs`, `tools/release/check-server-rules.mjs`, `server/config.ts` | CI red on a server without the capability | S | M-25 |
| C-08 | **Remove `?sandbox` and `?debug` from the public build**: honour them only in dev builds or builds made with an explicit flag | `src/backend/payments/select.ts`, `src/main.ts` | Built bundle ignores the query string; existing sandbox tests run with the flag | S | M-06 |
| C-09 | **Fix the red Server release workflow** (`tests/backend/server/stats-restore.test.ts`, probably order-dependent with Redis) | `tests/backend/server/` | Workflow green on `main` three runs in a row | S to M | M-04 |

Two more that need a short owner answer first:

| # | Change | Question for the owner | Audit |
|---|---|---|---|
| C-10 | Raise the default sandbox credit on production from $10 to cover one of every product, or document the exact value for the review build | What cap is acceptable while App Review is testing? | M-26 |
| C-11 | Let a player whose game is not fully online (terms not yet accepted, outage) see why they cannot buy and what to do, instead of "Connect to the internet" | Accept the terms inside the purchase flow, or only at first connection? | M-28 |

## 5. Phase 3: economy changes (the main lever)

These change costs and rewards. By the project's own rules each needs `npm run test:slow`, the balance tests and `npm run balance:campaign` afterwards, and none of it touches combat numbers, so no battle-rules bump. Where saved state changes, bump `SAVE_VERSION` with a migration and never take away what a player already holds.

| # | Change | Proposed numbers | Where | Audit |
|---|---|---|---|---|
| E-01 | **Cut recurring free Jade** to about a quarter of today, and pay the difference in Coins and Provisions so the daily gifts still feel generous | From about 390 to 605 a month down to 100 to 150 (proposed). Free Scroll track 150 to 40 Jade; computer Alliance War chest Jade to resources; league chest 175 to 60 at the top; calendar and streak unchanged | `pass.json`, `social.json`, `ranks.json`, `events.json` | M-09 |
| E-02 | **Spread the one-time Jade** so it does not pay for all three artisan huts in the first month | Start 500 to 250 (proposed); move about half of the 3,115 achievement Jade to tiers reached after Keep 8 | `economy.json`, `achievements.json` | M-08, M-09 |
| E-03 | **Free build queues**: keep the two artisans, make the two garrison-crew slots do what their name says (walls and traps only) so paid artisans are worth having | Check against the casual Keep 4 to 7 dip (D13) before shipping | `economy.json`, `sim/village.ts` | M-08 |
| E-04 | **Starter Pack in the first session**: trigger on the first timer over 10 minutes, no 24-hour account wait, still adults only and still never a pop-up for minors or unknown ages | `minAccountHours` 24 to 0; trigger threshold 3,600 s to 600 s (proposed) | `offers.json`, `sim/village.ts` | M-12 |
| E-05 | **An offer ladder above $4.99** and one best-value anchor in the Store; show the most expensive packs and the Stipend first | Add $9.99 and $19.99 Keep-sized bundles from Keep 8 (proposed); reorder the Jade tab; one "best value" badge | `offers.json`, `store.json`, `src/presentation/ui/economyUi.ts` | M-15, M-16, M-20 |
| E-06 | **Sell protection**: a shield bought with Jade (never real money directly, never random), and purchased resources protected from raids for a short time after purchase | 1 day 100 Jade, 2 days 150, 7 days 400, with a cooldown (proposed); 24 h protection on bought resources | `raids.json`, `sim/shield.ts`, server replay, `docs/PROTOCOL.md` | M-18, M-19 |
| E-07 | **A sink that scales after the huts**: something a month-6 player wants every week and that is not power for sale. Candidates: Keep and wall looks with real silhouettes (not recolours), village decorations with a visible effect, a fifth artisan at a high price, war banners for Alliances | Design pass first; target 300 to 600 Jade of wanted spend per engaged player per month (proposed) | `cosmetics.json`, art requests in `docs/art/REQUESTS.md` | M-10, M-11 |
| E-08 | **Recurring revenue**: turn the Clan Stipend into a monthly auto-renewing subscription (the Season Scroll can follow), with the cancellation and under-18 rules the stores require | $2.99 a month keeps the current value; the Artisan's Bundle is capped so it no longer beats every pack for ever | `store.json`, `src/backend/payments/`, `server/payments/`, new migration, `docs/PROTOCOL.md` | M-20, M-21 |

Two cautions, stated plainly:

- **E-01 and E-02 will be felt.** No live players exist yet, so this is the one moment they cost nothing. After launch the same cut is a review-bombing event.
- **E-06 must stay honest.** A shield for Jade is standard in the genre and fits the game's rules (nothing random, clear price). Selling it for real money in the moment a player is being raided would not fit them and is not proposed.

## 6. Phase 4: measurement and growth plumbing

| # | Change | Where | Effort | Audit |
|---|---|---|---|---|
| G-01 | **Server-side cohort and revenue report** from data the server already holds (account created, last seen, verified purchases): day-1, day-7 and day-30 retention, payer share, revenue per daily player, by country and build. Aggregates only; no new personal data | `server/core/stats.ts`, admin route | M | M-32 |
| G-02 | **Install attribution**: Play Install Referrer and Apple's AdAttributionKit, recorded once per install as campaign only. Needs a privacy-policy line and store-label update | `android/`, `ios/`, `src/backend/analytics/`, `docs/store/PRIVACY.md` | M | M-31 |
| G-03 | **Ask for reminders at moments of value**, up to three times, never twice in a week: first long upgrade, first raid on the village, first Alliance War. Still off until the player says yes | `src/presentation/ui/hud.ts` | S | M-33 |
| G-04 | **Android push on by default in store builds** once Firebase is configured (owner supplies the project) | `android/`, build flags | S | M-33 |
| G-05 | **Web to app hand-off**: store badges and an app banner on the web build, App Links and Universal Links so friend and replay links open the app | `index.html`, `public/.well-known/`, `android/`, `ios/` | M | M-05 |
| G-06 | **Switch on what already exists**: the balance-bundle public key (remote tuning and experiment arms) and a crash-report DSN, with the opt-in question decided (D7) | deploy workflow variables | S | M-34 |
| G-07 | Listing clean-up: Vietnamese keywords to 100 characters; drop listing folders for languages the stores do not accept; remove territories the checklist says need a licence | `docs/store/` | S | M-23, M-35 |

## 7. What success looks like

Targets for a soft launch, to be written into `docs/store/SOFT_LAUNCH.md` before any spend. These are common genre thresholds, not predictions.

| Measure | Pause and fix below | Healthy |
|---|---|---|
| Tutorial completion | 60% | 80% |
| Day-1 retention | 25% | 35% or more |
| Day-7 retention | 8% | 12% or more |
| Payer share by day 7 | 1% | 2 to 3% |
| First offer seen in session 1 (adults) | 50% | 80% |
| Free model player's Jade at Keep 15 | above 500 banked | near 0, with huts still unbought |

The last row can be checked today with `npm run balance:campaign`: it is the one target that does not need players.

## 8. What I would not change

- Receipt verification, single crediting, refund clawback and the under-18 cap. They are correct and are the part most games get wrong.
- No random paid items, real countdowns, no streak wipes. These cost little revenue compared with the items above and are a real selling point in the listing.
- The low-end rendering work and the 50-language text pipeline. Under Plan 1 most languages wait, but nothing needs removing.

## 9. Suggested first two weeks

1. Owner: decisions D-A and D-B; O-1 (private repository) the same day; start O-2 and O-3, which have waiting times.
2. Code, week 1: C-01 to C-09 as one reviewed branch.
3. Code, week 2: E-01, E-02 and E-04 with a campaign re-run, then E-05. Owner signs off the numbers.
4. In parallel: G-01, so the first tester sessions are already measured.

E-06 to E-08 and G-02 to G-05 follow once the store accounts exist, because each needs a product, a console setting or a key that only the owner can create.
