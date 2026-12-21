# 01 Monetization audit (2026-12-14)

Read-only audit at `33eae66`. No game code, data or existing doc was changed. Nothing was run except greps and
small read-only scripts over the data files; no test suite, build or device run. "VERIFIED" = read in the code or
data at the cited line. "SUSPECTED" = inferred, not proven. "NOT CHECKED" = out of budget.

## Executive summary

1. The game earns $0 today and cannot earn anything until the owner finishes store setup. The only build players can reach (the GitHub Pages web/PWA build) has no payment path at all (`src/backend/payments/select.ts:32-36`); `docs/OPEN.md:33` says of the 35 owner steps "none done".
2. The purchase code itself is in good shape: StoreKit 2 and Play Billing plugins exist, the server verifies receipts, handles refunds, duplicate grants, the under-18 cap and sandbox receipts. This is not where the money is lost.
3. The economy gives players almost no reason to pay. The repo's own model players reach max Keep 15 in roughly 100-120 days spending nothing and finish with about 1,300 unspent Jade (`docs/game-theory/CAMPAIGN.md:265-276`).
4. The spending ceiling is low: a full Keep 1-15 rush is 27,204 Jade (about $363 at the best pack rate, `docs/game-theory/TOP_UP.md:27`), all 12 buyable looks are 6,750 Jade (about $90), and recurring products top out at $7.98 a month (Scroll $4.99 + Stipend $2.99).
5. There is no advertising of any kind. For a worldwide cheap-Android audience, opt-in rewarded ads are normally the larger revenue line; here it is absent, not stubbed.
6. Offers pop up on the web build, where nothing can be bought, and the once-per-account Starter Pack is used up there (`controller.ts:348-364`, `offers.ts:47`).
7. Prior-audit claims: free Jade is now about 150-210 a month, not 540 (changed); the Stipend is 2x the $9.99 pack rate, not 3x (changed); the Starter Pack ordering bug is fixed but the offer is still heavily gated; offers still never reach undeclared ages (by design, now with an age prompt after the tutorial); the web build still has no store.
8. The owner cannot see the funnel. Only `offer_shown` and `purchase` are logged, shared only by opted-in adults; there is no store-open, purchase-start, cancel or age-answer event and no revenue report on the admin page.
9. Remote tuning exists (signed balance bundles) but experiment arms may only change offer timing, never prices or Jade amounts (`balanceBundle.ts:137-143`).
10. The fix order is: get a store build live (owner), add a web payment path or a "get the app" funnel, then widen sinks and add rewarded ads and funnel telemetry. All of it fits inside the ethical invariants.

## Catalogue (VERIFIED, `src/gameplay/data/store.json`, `offers.json`, `pass.json`, `cosmetics.json`)

| Product | USD | Gives | Jade per $ | Notes |
|---|---|---|---|---|
| Pinch of Jade | 0.99 | 45 | 45.5 | |
| Pouch | 1.99 | 100 | 50.3 | |
| Bag | 4.99 | 280 | 56.1 | |
| Box | 9.99 | 600 | 60.1 | |
| Chest | 19.99 | 1,300 | 65.0 | |
| Vault | 49.99 | 3,500 | 70.0 | |
| Dragon Hoard | 99.99 | 7,500 | 75.0 | ladder is monotonic, no pack dominated by another pack |
| Clan Stipend | 2.99 | 12 Jade x 30 daily claims = 360 | 120.4 | consumable, one at a time (`store.json` `stipend`) |
| Season Scroll | 4.99 | premium track: 340 Jade, resources, a season look, 20% faster builds | 68 (Jade only) | 30-day seasons, live, not a subscription (`pass.json`) |
| Starter Pack (offer) | 1.99 | 300 Jade + 15,000 Coins + 15,000 Provisions (Keep-scaled) | 151 | once per account, 72 h |
| Artisan's Bundle (offer) | 4.99 | 650 Jade | 130 | returns every 168 h while a hut can still be hired |
| War Supplies (offer) | 2.99 | 150 Jade + 25,000 Provisions | 50 | returns every 144 h |
| Keep Celebration (offer) | 4.99 | 300 Jade + 40,000 + 40,000 | 60 | returns every 72 h, on a new Keep |
| Rebuild Kit | 2.99 | retired (`"retired": true`) | | never shown |

Thirteen store products. No subscription, no remove-ads (there are no ads), no cosmetic sold for money. Looks are
bought with Jade only: 12 buyable Keep looks at 200-900 Jade, total 6,750 (`cosmetics.json` `hallSkins`); the rest
are calendar-only or Scroll-only.

Jade sinks (VERIFIED): Artisan's Huts 250 / 500 / 1,000 (`economy.json` `builderHutCosts`; the game starts with two
artisans and 500 Jade); timer skips (`skipCurve`: 1 h = 15, 1 day = 180, 7 days = 720); training skips
(`trainingSkipCurve`, Keep-scaled); one-action resource top-ups (`topUpCurve`, Keep-scaled); looks.

Free Jade (model, `docs/game-theory/CAMPAIGN.md:265-276`): the regular player earns about 830 Jade over the run
(631 settled league/season chests + 198 daily chest) on top of the 500 start; the casual player about 930. Run
length is my inference from the file's play-time lines (50.8 h at 25.3 min/day = about 120 days; 19.6 h at
6.1 min/day = about 193 days), giving about 7 Jade/day (210/month) regular and 4.8/day (145/month) casual. Gang War
chests and referrals (online only) are not in the model.

## Findings

### M-01 No build that players can reach can take money - BLOCKER
- Status vs prior audits: "public web build has no store" is STILL TRUE; owner steps still all open.
- Evidence (VERIFIED): `src/backend/payments/select.ts:32-36` returns `unavailable` for everything except iOS, or Android built with `VITE_PLAY_BILLING=1`. `src/main.ts:377` uses it. The Store on web shows only a note (`economyUi.ts:324-325`). `.github/workflows/android.yml:214` sets the flag only in the release job. `docs/OPEN.md:33`: "OWN-01..35 ... none done". `docs/store/OWNER_CHECKLIST.md:83-97`: payee/bank/tax, final bundle id, 13 products with regional prices, signed builds, production server and secrets are all owner steps. No Stripe, Paddle or other web payment code exists (grep over `src`, `server`, `package.json`: no hits).
- Why it costs money: revenue is exactly zero until this closes, and the web/PWA build stays a complete free copy of the game even after.
- Fix: (a) Owner: OWN-01, 03, 10, 12, 15 first; nothing an agent can do replaces them. (b) Code, BACKEND + INTEGRATION: a web checkout provider (`src/backend/payments/webCheckout.ts`, a new `PaymentPath`, `server/payments/<processor>.ts`, a webhook route, a numbered migration, `docs/PROTOCOL.md` + contract tests). It needs a signed-in account and a server-held village so the grant is not device-trusted. Owner decisions: processor (a merchant-of-record such as Paddle removes the worldwide tax work), and whether minors may buy on web without a store age signal. (c) Cheaper interim, PRESENTATION: on the web Store, replace the dead-end note with store links (`VITE_APP_STORE_URL` / `VITE_PLAY_STORE_URL` already exist at `main.ts:410`).

### M-02 Almost nothing in the economy needs Jade - HIGH
- Status: prior "free Jade (~540/month) equals the $9.99 pack" is CHANGED: free Jade is now about 150-210/month against 600 in the pack. The underlying problem (no need to buy) is STILL TRUE.
- Evidence (VERIFIED in the generated table, not re-run): `CAMPAIGN.md:265-276`: regular, defender, rusher, casual all "Spent 0" and end at 1,303-1,430 Jade; only the two hire policies spend (750). Keep 15 comes at about day 100 (`CLAUDE.md` gate 100-140, `CAMPAIGN.md:298-300`). `TOP_UP.md:27`: a full Keep 1-15 rush is 27,204 Jade. Hut costs total 1,750 against 500 starting Jade.
- Why it costs money: a payer's lifetime ceiling is roughly $360 (rush) + $90 (looks), and the typical player has a Jade surplus at every point. No sink exists after Keep 15 except looks.
- Fix (GAME THEORY, `src/gameplay/data` + `sim`): add permanent, non-random sinks that respect the invariants: a fourth and fifth research lane or a second army-queue slot priced in Jade; more looks and new look classes (walls, warriors, banners: ART request in `docs/art/REQUESTS.md`); a Jade price on re-rolling the daily contract is NOT allowed if it is random - keep everything deterministic. Lower the free surplus: the 631 Jade of settled chests is the biggest faucet. Rerun `npm run balance:campaign` and the campaign gates. Owner decision: how much slower the free path may get.

### M-03 No advertising revenue at all - HIGH
- Status: not raised as absent before, as far as I read; ABSENT.
- Evidence (VERIFIED by grep): no AdMob, AppLovin, ironSource, Unity Ads or "rewarded"/"interstitial" ad code in `src`, `server`, `android/app`, `ios/App/App`, `package.json`.
- Why it costs money: with cheap Android phones worldwide as the stated target, most players will never buy; opt-in rewarded video is the usual way those players pay.
- Fix: BACKEND owns `src/backend/platform` (a rewarded-ad provider behind an interface, like `PaymentProvider`), GAME THEORY owns the reward command and daily caps, PRESENTATION the button. Keep it inside the invariants: opt-in only, never a pop-up, fixed non-random reward shown before watching (for example one free 30-minute skip, capped per day), off for under-18 and unknown ages, consent flow per market. Owner decisions: ad network, whether minors ever see ads (I recommend no), store data-safety forms. Note the web build could carry this too.

### M-04 Offers fire where nothing can be bought, and the Starter Pack is burned there - HIGH
- Status: NEW.
- Evidence (VERIFIED): `controller.ts:348-364` `triggerOffer` and `sim/offers.ts:39-57` never look at `payments.available()`. `offers.ts:54` sets `lastShown`, and `offers.json` marks `starter_pack` `oncePerAccount: true`, so `offerCanStillShow` (`offers.ts:20-24`) is false afterwards. The pop-up button opens the Store (`economyUi.ts:543-556`), which on web says purchases are unavailable.
- Why it costs money: an adult who starts on the web (today, everyone) uses up the best-converting offer before a store build exists; if the village later moves to an app, the Starter Pack never returns.
- Fix (GAME THEORY, `control/controller.ts`): skip `triggerOffer` when `!this.payments.available()` and the provider is not the mock; add a test in `tests/gameplay/control/`. Optional save migration to clear `offers.lastShown.starter_pack` for villages with no purchases (needs `SAVE_VERSION` bump - owner call whether it is worth it before launch; before any store build ships it is nearly free).

### M-05 The owner cannot measure the funnel or revenue - HIGH
- Status: NEW in this form.
- Evidence (VERIFIED): `src/backend/analytics/events.ts:5-28` has `offer_shown` and `purchase` only; no store-open, purchase-start, cancel/fail, age-prompt or pass-view event. `src/backend/net/stats.ts:1-14` shares events only from adults who opt in, under a random id, so paying minors and non-sharers are invisible there. `server/core/stats.ts:63-71` reports `payers7` per install day; `server/adminPage.ts` shows purchases per player only. The only server-wide purchase figure is the counter `tk_purchases_total` (a count, not money: `server/observability.ts:47`). No revenue-by-day or by-product endpoint (grep for revenue/aggregate found none; SUSPECTED complete, the repo layer was not read line by line).
- Why it costs money: no price, offer or sink can be tuned on evidence.
- Fix: BACKEND: `GET /admin/v1/revenue` over the purchases table (cents by day, product, store, storefront, refunds) - this needs no player consent since it is the server's own sales ledger. BACKEND + GAME THEORY: add `store_open {tab}`, `purchase_start {productId}`, `purchase_end {productId, result}`, `age_prompt {answered}` to `AnalyticsEventName` and `STATS_EVENTS` (privacy invariant holds: still opt-in adults only).

### M-06 Conversion funnel is narrow by construction - MEDIUM
- Status: "first-purchase offer usually lost" is FIXED in ordering (`offers.ts:49-51` `afterOffer`, `village.ts:743` re-arm) but CHANGED into a gating problem. "Offers never reach undeclared-age players" is STILL TRUE by design.
- Evidence (VERIFIED): the Starter Pack needs all of: stated adult (`offers.ts:16-18`), account at least 24 h old (`minAccountHours: 24` on every rule), an upgrade longer than 1 h started (`village.ts:743`), and no other offer this session (`maxPerSession: 1`). The age question comes after the tutorial, at most 3 times, 3 days apart (`ui/askAgain.ts`, `hud.ts:213-215, 527-546`); a purchase also asks (`economyUi.ts:233`). Unknown ages cannot buy anything (`monetization.ts:132`) until they answer. The Store button and Jade pill are visible from the first session (`hud.ts:334, 428, 725`). The fraction of players who never state an age is unknown and unmeasured (M-05).
- Why it costs money: day-0 players, the highest-intent cohort, can never see an offer; three dismissals end the age prompt for good.
- Fix (GAME THEORY data, owner decision on values): `minAccountHours` 24 -> 0 for `starter_pack` only (it still needs the long wait and a stated adult, so no invariant moves). PRESENTATION: when an unknown-age player opens the Offers tab, the existing `offers.noAge` line could carry a button to the age screen instead of a Settings path (a player-initiated step, not a pop-up).

### M-07 Offer pricing undercuts the pack ladder; recurring revenue is capped at $7.98/month - MEDIUM
- Status: "the $2.99 stipend is 3x better than any pack" is CHANGED: 360 Jade (120/$) against 45-75/$ for packs, so 1.6x the best pack and 2x the $9.99 one. It is one-at-a-time, so it is an entry product as its comment says.
- Evidence (VERIFIED): Artisan's Bundle 650 Jade for $4.99 = 130/$, returning weekly, beats the $99.99 pack's 75/$; it stops once all huts are hired (`village.ts:565, 746`). Scroll: one $4.99 tier, sale closed in the last 4 days unless 15 tiers are unlocked (`pass.json` `noSaleLastDays`, `noSaleUnlessTiers`). No auto-renewing product anywhere (`store.json` stipend comment: "not auto-renewing").
- Why it costs money: an engaged payer who wants recurring value can spend at most $7.98 a month; rational spenders skip mid packs while the Bundle is up.
- Fix (GAME THEORY data + BACKEND product ids, owner creates store products): a higher Scroll tier (for example $9.99 with extra looks and a second queue slot for the season), a 2x Stipend tier; consider a real subscription only after launch (new server notification handling: BACKEND, L). Leave the Bundle alone: it is self-limiting.

### M-08 Cosmetics are a thin, Jade-only shelf - MEDIUM
- Evidence (VERIFIED): `cosmetics.json` has one class (Keep looks), 12 buyable, 6,750 Jade in total; none is a store product (`store.json` `storeProductIds` has no look).
- Fix: ART + GAME THEORY: more classes and seasonal limited looks with real end dates (the "event countdowns are real" invariant). Selling a look directly for money is allowed by the invariants (nothing random) and gives a non-pay-to-win spend for minors within their cap.

### M-09 Remote tuning cannot test what matters for revenue - MEDIUM
- Evidence (VERIFIED): `src/backend/net/balanceBundle.ts:137-143`: an experiment arm may change only paths under `offers`, "Prices, rewards and timers stay the same for everyone in an experiment"; arms are picked by the statistics id, so only opted-in adults are ever in one (`balance.ts:29`). Real prices come from the stores (`economyUi.ts:126-137`), so price tests are a store-console job. Whether the everyone-bundle may change `store.json` Jade amounts and stay consistent with the server's own `ctx.data.store` was NOT CHECKED.
- Fix: BACKEND: allow arms to vary offer contents within a signed range, and report `payers7` and revenue per arm (M-05). Owner decision: whether different players may get different Jade for the same price (fairness and some markets' consumer law).

### M-10 Missing streams, one line each - MEDIUM/LOW
| Stream | State (VERIFIED by grep/data unless noted) |
|---|---|
| Rewarded ads, interstitials, mediation | absent |
| Subscription | absent (Stipend is a consumable) |
| Season pass | present, live, one $4.99 tier |
| Cosmetics for money | absent (Jade only) |
| Regional pricing / price localisation | present in code (store-formatted prices, `provider.ts` `StorePrice`); the regional price templates are owner step OWN-10 |
| Win-back offer | absent (`OfferTrigger` has five triggers, `types.ts:1097`; the after-loss Rebuild Kit is retired on purpose) |
| Limited-time event offers | absent (events in `events.json` carry no product) |
| Keep-level bundle | present (`keep_pack`, Keep-scaled) |
| Web payments | absent |

A win-back offer must not be a pop-up for minors/unknown ages and must not follow a loss; a returning-adult offer on
`welcomeBack` after 7+ days away fits the rules (GAME THEORY, S).

### M-11 Money already earned: mostly safe, three soft spots - LOW/MEDIUM
- VERIFIED solid (outline read, not line by line): `server/core/purchases.ts` refuses refunded receipts before redeem (`:351-366`), dedupes one-time products (`:471-477`), re-checks the under-18 cap at redeem including a dearer product than the intent reserved (`:436-440`), pauses buyers after 3 refunds in 90 days (`:42-44, 196-205`), revokes and reinstates on Apple notifications (`:550-584`). The client grants only after the server confirms when a verifier exists (`controller.ts:407, 432-452`) and finishes the store transaction after the save lands.
- Soft spot 1 (VERIFIED): with no server verifier the device trusts the receipt itself (`controller.ts:468`, "trusted on this device"). Any store build shipped without `VITE_SERVER_URL` and server store keys grants on unverified receipts.
- Soft spot 2 (VERIFIED config, impact SUSPECTED): `REQUIRE_SERVER_VILLAGE` is off by default (`server/config.ts:196`, checklist D8), so device-held villages keep their own Jade balance; a modified client can mint Jade instead of buying it.
- Soft spot 3 (VERIFIED, deliberate): Sandbox/TestFlight receipts are credited in production up to `SANDBOX_CREDIT_CAP_USD` (default $10) per buyer with a required daily cap (`server/config.ts:194, 279-281`; `purchases.ts:421-428`). Open item RT-L2 (`docs/OPEN.md:73`): referral Jade from alt accounts is only delayed.
- Fix: owner: decide D8 before launch (I recommend on at launch for new installs). BACKEND: make the store build refuse to sell when no verifier is configured (S).

## Top 10 revenue levers (ranked)

1. Finish the owner store steps and ship a billing-enabled Android and iOS build (OWN-01, 03, 10, 12, 15). Owner, L. Nothing else earns before this.
2. Stop offers on builds that cannot sell, and stop burning the Starter Pack there (M-04). S.
3. Web Store: link to the apps now (S); add a web checkout through a merchant of record later (M-01). L.
4. Revenue report and funnel events (M-05). M.
5. Opt-in rewarded ads for stated adults, fixed rewards, daily cap (M-03). M-L, owner picks the network.
6. More Jade sinks and a smaller free surplus, retested with the campaign gates (M-02). M.
7. Starter Pack available from the first long wait instead of after 24 h; age button on the Offers tab (M-06). S.
8. A higher Scroll tier and a larger Stipend tier (M-07). M.
9. Wider cosmetics shelf, including direct-purchase and seasonal looks (M-08). M-L (art).
10. Server-held villages on at launch and no selling without a receipt verifier (M-11). S code, owner decision.

## Not checked

Native plugin registration and the Swift/Java purchase code; server purchase routes and the Google verifier line by
line; whether an everyone-bundle can change `store.json`; any device or store-console behaviour; no tests were run.
