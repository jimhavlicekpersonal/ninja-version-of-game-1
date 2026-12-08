# A: Real-money purchase pipeline audit (Kagemura: Ninja Clans)

Read-only code trace, 2026-12-08. `node_modules` is absent, so no test was run; every VERIFIED item below was read in code, none was run. Nothing was exercised on a device, a store sandbox or a deployed server. No repo file was edited.

Verdict: the pipeline is structurally complete and unusually careful (server-verified receipts, finish-after-save, store-localized prices, refunds clawed back). I found no code defect that loses a correctly paid purchase on the main path. The revenue risks are (1) release gates that let a build ship against a server that cannot verify purchases, (2) dead ends where an eligible buyer is refused or told the wrong thing, (3) App Review exposure from the sandbox credit default and product typing, (4) no web sales and no recurring product.

## What holds (VERIFIED by reading)
- Ids: the 13 `storeProductIds` in `src/gameplay/data/store.json` equal the 13 Consumables in `ios/App/Products.storekit` and the table in `docs/SHIPPING.md:170-182` (prices match too). Retired `offer_rebuild` has no store id.
- iOS: `TkStorePlugin.swift` is in the Xcode target (`project.pbxproj:20,290`) and registered (`TkViewController.swift:7`); methods and payload fields match `src/backend/payments/storekit.ts:11-20`. Transactions are never finished natively at purchase; `finish` runs only after a save holding the grant landed (`controller.ts:429-433`, `754-757`) or the server village holds it (`controller.ts:455-458`). Unfinished ones are re-delivered at start, on reconnect and on resume (`main.ts:483-561`).
- Android: `TkBillingPlugin` registered (`MainActivity.java:41`), Billing 9.1.0 (`android/variables.gradle:17`), pending purchases enabled, PENDING never delivered (`TkBillingPlugin.java:283-287`, `308`). Server acknowledges a device-held purchase (no 3-day auto-refund) and consumes a server-held one (`server/core/purchases.ts:316`, `server/payments/google.ts:160-175`); the device consumes after its save. Release AAB sets `VITE_PLAY_BILLING=1` (`.github/workflows/android.yml:214`).
- Prices: real-money buttons and the confirm step show only the store's formatted price (`economyUi.ts:126-137`, `253-266`); no price means not buyable. Catalog USD appears only in the sandbox mock, the spending summary ("list prices") and the minor-cap text.
- Server: Apple JWS chain pinned to Apple Root CA G3 with OID/issuer/curve checks, bundle and environment (`apple.ts:128-170`); Apple price milli-units converted correctly (`apple.ts:213`). Google token checked for product, state, test/promo (`google.ts:128-150`). One row per store transaction; another player's receipt is 409 (`purchases.ts:357-360`). Refunds: ASSN v2 deduplicated and ordered, Google RTDN, hourly Voided Purchases, refund-before-redeem notices, 3-refunds-in-90-days pause. Village import cannot launder unpaid Jade (`villageImport.ts:157-160`).
- Under-18: cap reserved under a lock at intent and re-checked at redeem (`purchases.ts:209-216`, `337-345`, `420-426`); under 18 is sticky. Unknown age cannot buy; the Store asks the age first (`economyUi.ts:186-192`), so a first purchase is: age screen, confirm, (minor: second confirm), store sheet.
- Web/PWA and the Android debug APK: `UnavailablePaymentProvider`; nothing is sold.
- Subscriptions: none. All 13 products are consumables.

## Findings

### PAY-1 — HIGH — VERIFIED — NEW
No release gate checks that the server can verify purchases; a missing server variable silently turns sales off for server-held villages.
- Evidence: `tools/release/check-server-rules.mjs:35-44` reads only `supportedRules` from `/v1/hello`; `tools/release/check-store-ready.mjs:31` treats a missing `VITE_SERVER_URL` as non-blocking and never looks for `purchases-apple` / `purchases-google`. `server/config.ts:268` builds the Google verifier only when both `GOOGLE_PLAY_PACKAGE` and `GOOGLE_SERVICE_ACCOUNT_JSON` are set, and `checkConfig` (`config.ts:185-199`) raises no error or warning when store checks are absent in production. Client: `connection.ts:302-305` — a server-held village on such a server gets "Purchases are not set up on this server yet"; a device-held village is trusted with no receipt check at all.
- Scenario: the owner ships the AAB with one Google variable missing or mistyped. Villages auto-move to the server (`connection.ts` `autoMoveVillage`), so most online players cannot buy anything, and the rest buy unverified with no refund clawback. CI stays green.
- Fix: make the Android/iOS store jobs fail unless `/v1/hello.features` lists the platform's `purchases-<store>`, and make production `checkConfig` error when a store is half-configured.

### PAY-2 — HIGH (App Review) — VERIFIED — NEW angle on KNOWN(SEC-12/ECO-07, WORLDWIDE_AUDIT "Sandbox purchases credited on production: fixed")
The default sandbox credit of $10 per buyer makes App Review purchases fail after payment.
- Evidence: `server/config.ts:280-281` (`SANDBOX_CREDIT_CAP_USD` default 10, production only); `purchases.ts:407-417` refuses with `purchase.test_limited` ("Test purchases are limited on the live server.") when lifetime sandbox credit + price > cap. App Review buys in Sandbox against production. Three products cost more than $10 (`jade_chest` 19.99, `jade_vault` 49.99, `jade_hoard` 99.99), and any three $4.99 purchases exceed it. `docs/SHIPPING.md:252` warns only about a daily cap of 0.
- Scenario: the reviewer taps a large pack, the sandbox sheet succeeds, the game shows an error and delivers nothing: a 2.1 rejection ("in-app purchase did not work").
- Fix: for the review window set `SANDBOX_CREDIT_CAP_USD` to at least the dearest product several times over (e.g. 250) with a matching daily cap, and document that in SHIPPING 3 and the review notes.

### PAY-3 — MEDIUM — VERIFIED — NEW (the cancel case was GLOBAL-005; the failure case was introduced by ECO-01)
A failed or unavailable store attempt locks the Starter Pack, offers, Season Scroll and Clan Stipend for 30 minutes.
- Evidence: `controller.ts:403-408` releases the intent only for `cancelled` and `pending`; `releaseIntent` accepts only those (`purchases.ts:254`); `purchaseIntent` refuses a one-time product while any unused intent is open (`purchases.ts:236-241`, `INTENT_HOLD_MS` 30 min, `stores/pg/ops.ts:106-107`). A lost intent answer has the same effect (noted in `bulletproof-2026-11-21/SAV.md:207` without this consequence).
- Scenario: StoreKit throws (network blip, product not loaded), Play returns a billing error, or the app is killed with the sheet open. The player retries and reads "A purchase of this item is already in progress" for half an hour; offers last 24-72 h and the Starter Pack is the highest-converting product.
- Fix: release the intent on `failed`/`unavailable` too (the redeem-time cap re-check already covers a late receipt), or have a new intent for the same product replace the player's older unused one.

### PAY-4 — MEDIUM — VERIFIED — NEW (ECO audit marks "Offline purchase: PASS")
Whenever the build has a server, every purchase needs the connection state `online`, which also requires the online terms, an age band and a compatible build; the refusal says "Connect to the internet to buy."
- Evidence: `connection.ts:306` (`!this.online` → that message); `online` is reached only after `ensureAge`, `ensureTerms`, registration and the version check (`connection.ts:1166-1211`); `incompatible` and `suspended` stop syncing (`:1147`).
- Scenario: a player who declined the terms of service for online play, or whose build the server no longer checks, has working internet, taps Buy, and is told to connect to the internet. They cannot pay and nothing tells them the real step (Settings → Online play → Connect now, or update). Likewise any server outage stops all sales for all players, including villages kept on the device.
- Fix: return the real reason (`terms`, `update needed`, `server unreachable`) with a button to it, and decide whether a device-held village may fall back to the trusted path when the server is down.

### PAY-5 — MEDIUM — VERIFIED — NEW (the refusals themselves are KNOWN: ledger A4, ECO-01 D4, ECO-02)
A paid receipt the server permanently refuses is retried silently at every start; the player is charged and never told.
- Evidence: `controller.ts:494-501` counts only `PENDING`/unsaved as `left`; `main.ts:488-492` toasts only deliveries. Permanent refusals: `purchase.over_cap_held` (`purchases.ts:343`), `purchase.already_owned` (`:466`), `purchase.needs_support` (`:386`), `purchase.other_player` (`:358`, `:420`), `purchase.unavailable` for a Scroll/offer/stipend receipt without its own intent on a server-held village (`:432-435`: App Store offer codes, promoted purchases).
- Scenario: Ask to Buy is approved days later, or the redeem answer was lost and the retry hits one of these. On iOS the transaction stays unfinished forever and Apple does not auto-refund; the player sees money gone and nothing in the game. Result: chargebacks and store complaints.
- Fix: show the server's message once per stuck receipt (and in News) with the support/refund route.

### PAY-6 — MEDIUM — SUSPECTED (store-side judgement) — KNOWN(decision 2026-11-05, SHIPPING.md:177-182)
Season Scroll (a 30-day premium track with restore) and Clan Stipend (30 daily payments) are sold as consumables.
- Evidence: `Products.storekit` types; `controller.ts:510-524` restores the Scroll from server history only.
- Scenario: App Review may require a non-renewing subscription or non-consumable for a time-limited entitlement (3.1.1/3.1.2), and a Scroll bought on a device-only village with no server history cannot be restored on a new device, which is the usual restore-rejection trigger.
- Fix: state the typing and the restore path in the review notes, and be ready to retype `season_scroll` before the first submission (ids cannot be reused later).

### PAY-7 — MEDIUM (commercial) — VERIFIED — KNOWN by design
No auto-renewing product and no web sales.
- Evidence: all 13 products are consumables; `select.ts:35-39` gives the web build no provider; `deploy.yml` publishes that build to GitHub Pages.
- Consequence: no recurring revenue (the stipend must be bought again by hand after 30 claims, and only when all are claimed: `monetization.ts` `stipendStatus().canBuy`), and the PWA, the default published surface, earns nothing.
- Fix: owner decision: an auto-renewing stipend/Scroll subscription on the stores, and whether the web gets a payment path.

### PAY-8 — LOW-MEDIUM — VERIFIED — KNOWN(compliance C01, untested on a Play build)
Where the store demands age verification the purchase flow dead-ends.
- Evidence: `hud.ts:510-519` shows a text-only modal and returns null; `economyUi.ts:190` then aborts the purchase. No button opens the store's verification.
- Scenario: a Play user in a US state with an app-store age law who has not verified cannot buy at all and gets no route to fix it.
- Fix: add the deep link to the store's verification and re-read the signal on resume.

### PAY-9 — LOW — VERIFIED — NEW
The under-18 cap refusal is hard-coded English with a dollar figure.
- Evidence: `monetization.ts` `minorCapRefusal` message "Monthly spending limit of $50.00 reached for players under 18." shown directly by `economyUi.ts:240-242`; other `canPurchase` messages are English too.
- Scenario: a minor on a non-US storefront reads an untranslated USD limit next to local-currency prices.
- Fix: return a code and parameters and format through `t()`, as the server's `purchase.minor_cap` already does.

### PAY-10 — LOW — VERIFIED — KNOWN(ECO-06 partial, owner)
Without `USD_RATES`, App Store purchases count at catalog USD; Google purchases always do (`purchases.ts:303-304` passes no currency).
- Consequence: the under-18 cap and revenue figures drift from what was charged. Not a charge/shown mismatch for the buyer.
- Fix: owner sets `USD_RATES`; read Play's price from the Orders API if accuracy matters.

### PAY-11 — LOW — VERIFIED — NEW
"Online play: off" in Settings puts a store build on the unverified path.
- Evidence: `connection.ts:133` (`'off'` returns no URL) → `purchaseVerifier` null (`:298`) → `controller.ts:410-419` grants on the store's word, no receipt check, no refund clawback, no cross-device cap.
- Consequence: limited (the village is local and editable anyway, and import holds unpaid Jade), but refunds on such villages are never taken back.
- Fix: keep the verifier whenever a built-in server exists, independent of the online-play switch.

## Checked and found sound
Receipt replay across accounts; double tap and double sheet; purchase paid then crash or failed save; Ask to Buy and Play pending payments; Google 3-day auto-refund; Apple re-delivery at launch; intent/receipt product mismatch against the cap; sandbox receipts on production; refund before redeem; reversed refunds; village import of bought Jade; price display and "Not sold here"; product ids across store.json, StoreKit file, SHIPPING table; Billing library version; plugin registration on both platforms.

## Not verifiable here (owner / device)
Store Connect and Play Console products actually created and approved, Paid Apps agreement, App Store Server Notification URL, RTDN subscription, the bundle id (still the old one), signed builds, a real sandbox purchase on each platform, tax and price localization on the stores. `ios-testflight.yml` has never run (per the backend brief).

## Top revenue blockers
1. PAY-1: nothing in CI or production config proves the server verifies purchases; one missing Google/Apple variable turns sales off for server-held villages while every check stays green.
2. PAY-2: the $10 sandbox credit default makes App Review purchases of larger packs fail after payment: a likely first-submission rejection.
3. PAY-3: a failed store attempt locks the Starter Pack, offers, Scroll and Stipend for 30 minutes.
4. PAY-4: purchases require full online state; terms-declined, outdated or server-down players get "Connect to the internet to buy" and cannot pay.
5. PAY-5: permanently refused paid receipts are retried silently; the player is charged and never told (chargeback risk).
6. PAY-6: Season Scroll and Clan Stipend as consumables are an App Review typing risk; decide before ids are created.
7. PAY-7: no subscription and no web sales: no recurring revenue and the published PWA earns nothing.
8. PAY-8: store-mandated age verification dead-ends the purchase with no link.
9. Owner-only and unproven: store products, agreements, webhooks, bundle id, and a real purchase on a signed build per platform.
10. No defect found that loses a correctly paid purchase on the main path; nothing here was run, only read.
