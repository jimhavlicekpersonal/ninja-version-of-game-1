# 03 Backend, payments integrity and release pipeline (money audit 2026-12-14)

Read-only audit of `main` at `33eae66`. Nothing in code, data or existing docs was changed.

**How this was checked.** VERIFIED means the cited code was read in this session (line numbers are from this
checkout) or the command was run (`npm audit --omit=dev --audit-level=high`: 0 vulnerabilities; a secrets grep
over tracked files). Nothing was executed against a store, a device, Postgres or a running server, and the test
suite was not run in this pass. SUSPECTED means a reading-based inference that needs a test or a store sandbox to
confirm. Swift and the signed builds have never been compiled in this repository's CI (see B-06).

## Executive summary

1. The payment core is sound and better than most shipped indie games: verify-then-grant, one row per store
   transaction, cross-account reuse refused, refunds and chargebacks handled on both stores, refund debt, an
   under-18 cap that holds under races, sandbox credit capped. No grant-before-verify hole was found on the
   server path.
2. Nothing in the code blocks a first dollar. What blocks it is entirely owner-side: no legal entity or store
   accounts, no bundle id (`APP_ID` still the legacy one), no products in either console, no hosted server, no
   keys, 18 empty publisher facts in `public/legal-config.js`, none of OWN-01..35 done.
3. The server is deployable today as one container plus managed Postgres (about $20-60 a month); Redis is
   optional for one instance. No code change is needed for that shape.
4. Biggest revenue leak in code: a forged device save moved to the server keeps up to 6,000 Jade (about $80 of
   Jade) on a brand-new account at Keep 5, and 16,000 at Keep 15 (B-01). Starting Jade is 500.
5. Biggest silent revenue loss: a Google Play pending payment (cash, convenience store) that completes while the
   game is closed is only acknowledged when the player next opens the game; after three days Play refunds it
   (B-02). This hits exactly the cheap-Android markets the game targets.
6. Google receipt check trusts the product id the client names when Google's answer omits `productId` (B-03,
   suspected, one-line fail-closed fix).
7. Support cannot find a purchase by the order id a player quotes, and cannot re-deliver a Season Scroll, offer
   or stipend, or help a device-held village at all (B-04). "I paid and got nothing" will cost refunds and reviews.
8. iOS has never been compiled by CI (five Swift plugins, manual TestFlight job only). The first owner-run
   TestFlight build is the first compile (B-06).
9. SEC-01 (the ledger's code BLOCKER) is, for a new launch, one environment variable: `REQUIRE_SERVER_VILLAGE=1`
   from day one, because no legacy device villages exist yet and the client already auto-moves villages.
10. Most "partial" code items in `docs/OPEN.md` that touch money or launch have no code left: they wait on a
    staging run, a device, a `v*` tag or an owner value. The list below says which.

## Findings

### B-01 HIGH: a forged device save brings up to $80-$210 of free Jade to a server-held village

- **New vs known:** known in outline (audit area E11, ECO.md "Import provenance", SEC-01 interim rules); the size
  of the allowance against the price list is not recorded anywhere as a revenue problem.
- **Evidence (VERIFIED by reading, not executed):** `server/core/villageImport.ts:63-65`
  `freeJadeAllowance(keep) = 2000 + 1000 * (keep - 1)`; `:158-160` keeps `allowed = freeJadeAllowance + paidJade`
  and holds only the excess; `server/core/accountAge.ts` `IMPORT_FREE_KEEP = 5` (no account-age rule up to
  Keep 5); `src/gameplay/data/economy.json:18` starting Jade 500; `src/gameplay/data/store.json` 7,500 Jade is
  $99.99, 600 is $9.99. The file's own comment says the model player holds about 500 Jade at Keep 4 and 2,600 at
  Keep 15, and that the allowance is 4-8x that.
- **Exploit path 1:** new guest account, play offline (or edit the web build's local storage), write a Keep 5
  village with every building at the Keep 5 limit, full storages and 6,000 Jade, go online. `importProblem`
  passes (all within Keep limits), `checkProvenance` keeps all 6,000. Result: a legitimate server-held village
  with about $80 of Jade and every Keep 1-5 timer skipped, on a minute-old account. Repeatable per account.
  After 60 days (half the model time) the same works at Keep 15 with 16,000 Jade (about $210).
- **Does code stop it?** No. It is bounded per account and the village is refused past the Keep limits, but the
  early game (Starter Pack $1.99, first skips) is exactly what this replaces.
- **Fix (BACKEND, `server/core/villageImport.ts`, S):** tie the allowance to what a free player can hold:
  `min(current formula, 500 + ~10 a day of account age + a small Keep term)`, so a fresh account brings about its
  starting 500. Excess is already held for support, not destroyed, so honest hoarders are not hurt. Tests: extend
  `tests/backend/server/villageImport.test.ts` (fresh account with 6,000 Jade keeps about 500, rest held). No
  migration, no protocol change. Owner decision: the numbers (growth vs. goodwill for offline players).

### B-02 HIGH: Google Play pending payments that complete while the game is closed are refunded after three days

- **New.**
- **Evidence (VERIFIED):** `server/payments/google.ts:212-216` reads only `voidedPurchaseNotification` from an
  RTDN message ("anything else: purchases are credited when the game sends them", `:190-192`);
  `server/core/purchases.ts:621-631` acts only on `n.voided`. Acknowledge/consume happens only inside `redeem`
  (`:312`, `:490`), which only the game calls. `TkBillingPlugin.java:64` enables pending one-time purchases.
- **Failure:** a player pays by cash or a delayed method (common in Indonesia, Mexico, Brazil, Japan), the
  payment clears a day later, the player does not open the game within three days. Play auto-refunds the
  unacknowledged purchase. The money is lost and the player sees nothing wrong.
- **Fix (BACKEND, M):** in `GoogleVerifier.notification` also return `oneTimeProductNotification` with
  `notificationType 1` (purchased); in `googleNotification` fetch the purchase, find the player through
  `obfuscatedExternalAccountId` → `purchase_intents`, and run the same credit path as `redeem` (server-held
  village: grant and consume; device-held: record and acknowledge). Refactor `redeem` so the player comes from
  the intent. Tests in `tests/backend/server/purchases.test.ts`; `docs/PROTOCOL.md` note (no client change, no
  protocol bump, no migration). Needs the owner's Pub/Sub subscription (already required for refunds).
  The same idea applies to Apple's `ONE_TIME_CHARGE` notification, at lower priority (StoreKit never
  auto-refunds an unfinished transaction).

### B-03 MEDIUM (SUSPECTED): the Google check fails open when the answer carries no `productId`

- **Partly known:** Backend A11 added the check; the fail-open branch is new.
- **Evidence:** `server/payments/google.ts:130`
  `if (typeof p.productId === 'string' && p.productId && p.productId !== productId) throw …`: when the field is
  absent the product the client named in the URL is believed (`:139` returns `productId` from the request).
  `purchases.ts:348-349` then prices and grants by that id.
- **Exploit path 2:** buy the $0.99 pack, redeem its token with `storeProductId` = the $99.99 pack. Whether
  Google answers 200 for a token under another product's path, and whether it then includes `productId`, could
  not be checked here. If both hold, 45 Jade is paid for and 7,500 delivered.
- **Fix (BACKEND, S):** fail closed (refuse when `productId` is missing), or move to
  `purchases.productsv2.getproductpurchasev2`, which takes only the token and returns the line items. Test with
  a fake answer without `productId`. Confirm against a licence-tester purchase before launch (owner or staging).

### B-04 HIGH for operations: no support path for "I paid and got nothing"

- **New** (API-6 covers staff queues, not purchases).
- **Evidence (VERIFIED):** staff routes are listed in `server/routes/staff.ts:17-49`: none looks up a purchase
  by store order or transaction id. `server/core/admin.ts:226-248` shows a player's last 50 purchases once the
  player is found. Re-delivery is `adjust` (`:312-328`): raw resources only, server-held villages only ("This
  village lives on the device: the server cannot change it"); `releaseImportHold` (`:292-308`) says a held Season
  Scroll "cannot be granted from here". There is no staff grant of a product, no staff-triggered re-run of
  `redeem`, no staff refund marker.
- **Failure:** the player quotes `GPA.1234-…`; staff cannot search for it. A paid Season Scroll, offer or stipend
  that did not arrive cannot be re-delivered at all. Outcome is a store refund plus a one-star review.
- **Fix (BACKEND, M):** `GET /admin/v1/purchases?store=&id=` (uses `getPurchase` / `purchaseByRef`, shows the
  player, status, intent, ledger line); `POST /admin/v1/players/:id/purchases/:store/:id/redeliver` (the
  `grantPurchase … verified` path, idempotent by transaction id, staff-logged); a staff "grant product" with a
  required note for goodwill. Admin page section in `server/adminPage.ts`. Tests beside
  `tests/backend/server/`. No migration (indexes exist: `purchases_ref_idx`).

### B-05 MEDIUM: a store build grants purchases unverified whenever it has no connection object

- **Partly known (MONEY-01 closed the "before first hello" case).**
- **Evidence (VERIFIED):** `src/backend/net/connection.ts:297-298` returns no verifier when `!this.port`
  (online play switched off in Settings, or a build without `VITE_SERVER_URL`);
  `src/gameplay/control/controller.ts:410-416` and `:468-480` then deliver on the device with no server record.
- **Failure:** real money is taken but the server never learns of it: no refund handling, no cross-device cap
  for minors, no revenue row, and when the village later moves to the server the paid Jade above the allowance
  is "held for support" (`villageImport.ts`), so a paying customer loses Jade until staff act (and B-04 says
  staff have poor tools). On a rooted phone with a billing spoofer it is free Jade in a local village.
- **Fix (INTEGRATION + BACKEND client side, S):** in builds made with a server URL, never fall back to the
  unverified path: when online play is off, the Store says "Go online to buy". Keep the unverified path only for
  builds with no server at all, and make `check-store-ready.mjs` treat a store build without `VITE_SERVER_URL`
  as blocking (today `:31` only reports it). Tests: `tests/gameplay/control` purchase tests, a DOM test for the
  Store message. New interface text goes through `t()` (50 languages).

### B-06 HIGH for schedule: iOS has never been compiled

- **Known as scattered notes** ("Swift not compiled here" in SEC-11, OPS-03, Japan C17), not as one item.
- **Evidence (VERIFIED):** the only iOS workflow is `.github/workflows/ios-testflight.yml`, manual
  (`workflow_dispatch`) and needing signing secrets; Android has a debug APK job on pull requests
  (`android.yml:53-109`). `ios/App/App` holds five hand-written plugins (`TkStorePlugin`, `TkAuthPlugin`,
  `TkAgePlugin`, `TkSecureStorePlugin`, `TkNativePlugin`) plus `TkViewController`.
- **Failure:** the first compile happens on the owner's first TestFlight attempt, with the Declared Age Range
  entitlement (`App.entitlements`) and iOS 26 SDK APIs against a 15.0 deployment target. Expect compile errors
  and days of round trips.
- **Fix (INTEGRATION, S-M):** a `macos` job that runs `npx cap sync ios` and
  `xcodebuild build -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO` on pull requests touching `ios/` or
  `capacitor.config.ts`. No secrets needed. Then fix what it finds.

### B-07 MEDIUM: public TestFlight against production can block App Review's purchase

- **Related to SEC-12 / ECO-07 (owner sets the cap); the review-denial angle is new.**
- **Evidence (VERIFIED):** `purchases.ts:421-431`: every non-production purchase counts against one server-wide
  daily total (`sandboxDailyCapUsd`), refused with `purchase.test_limited` once reached. `config.ts:194` makes
  the cap mandatory. Device ids used for the per-buyer cap are client-supplied (`purchases.ts:96-112`).
- **Failure:** App Review buys in the Sandbox against production. Any TestFlight tester (or several fresh
  accounts) can use up the day's cap first; the reviewer's purchase fails; rejection under guideline 2.1. With a
  generous cap instead, TestFlight testers mint that much Jade a day on the live ladder.
- **Fix:** owner: point TestFlight builds at staging (`target` input exists, OPS-04) and keep production's cap
  for review only. Code (BACKEND, S): count test credit per environment and, in production, refuse Sandbox
  purchases from accounts older than a few days or with ranked history, so only a fresh reviewer account
  qualifies. Owner decision on the rule.

### B-08 MEDIUM: Apple refunds depend entirely on the notification URL being set

- **New as a release gate.**
- **Evidence (VERIFIED):** `purchases.ts:294-296` checks the JWS locally; a refunded transaction's old JWS has no
  `revocationDate`. The refund is known only through `appleNotification` (`:550-589`).
  `server/payments/appleServerApi.ts` exists but is not used in `redeem`.
- **Failure:** if the owner forgets the App Store Server Notifications URL (or sets only Sandbox), refunds never
  claw anything back and refund abuse is unlimited (the three-refund pause never triggers).
- **Fix (BACKEND, S):** a production warning in `checkConfig` and a `/metrics` gauge "seconds since the last
  Apple notification" with an alert; optionally a daily App Store Server API refund-history sweep where the API
  key is configured. Owner: set both URLs.

### B-09 LOW: smaller payment notes

- `TkStorePlugin.swift:114`: a revoked unfinished transaction is skipped and never finished; harmless clutter.
- Google purchases count at catalog USD for the under-18 cap (`purchases.ts:308-309`, currency null); local
  prices with tax can run slightly above. Owner decision D6 already covers it.
- Multi-quantity on Play delivers one unit (`purchases.ts:404-407`); the owner must leave it off in the console.
- Referral farming (RT-L2) is worth at most 100 Jade a month per inviter (`growth.ts:27-29`), about $2. Truly low.

### B-10 Review-rejection and takedown checklist (VERIFIED state)

- Bundle id is still `com.toadstoolkingdoms.app` (`project.pbxproj:446,468`, `android/app/build.gradle:6`
  namespace, `release.gradle` default). The signed jobs refuse it unless `ALLOW_LEGACY_APP_ID=1`. Owner.
- `public/legal-config.js` has 18 empty facts; legal pages say "not published yet". Guaranteed rejection on
  both stores until filled. Owner.
- Sign in with Apple entitlement is present next to Google sign-in (guideline 4.8 satisfied in code). Push
  entitlement is `production`. Declared Age Range entitlement needs the capability on the App ID. Owner.
- Privacy manifest present, no tracking, 8 collected types, 1 required-reason API. No ads SDK, so no ATT prompt
  and no `AD_ID` permission.
- Android: target SDK 36, Play Billing 9.1.0, pending purchases on, cleartext not enabled, backup rules present.
  Fine for Play's current rules as far as code shows.
- Chat: report, block, mute, staff queue, word lists exist (guideline 1.2). API-1 remainder is a leader
  "remove member" action; API-3 remainder is reporter age/discount rules.
- Secrets: only test fixtures are tracked (private keys under `tests/backend/fixtures/appstore*`,
  `gamecenter-test.key`); production refuses any Apple root but Apple's (`config.ts:208-213`). No live key found.
- `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities (run 2026-12-14).
- The repository is public (REPO-2): this file and the exploit catalogues are readable by cheaters. Owner (D12).

## Open code items revalidated

| ID | Truly open? | What precisely remains | Size |
|---|---|---|---|
| SEC-01 | Code done | Set `REQUIRE_SERVER_VILLAGE=1` at first launch (auto-move exists, `connection.ts:278`); run the Postgres variant of the held-only board test in CI | owner + S |
| API-1 | Mostly done | Join cooldown and quiet leave exist (`groves.ts:41,140`), join is rate-ruled (`routes/social.ts:18`). Left: leader remove-member, blocks hiding system lines | M |
| API-3 | Mostly done | Member-before-message rule exists (`moderation.ts:82`), author is told. Left: reporter account age, discount for dismissed reports | S |
| OPS-01, SAV-08 | No code left | First version bump, `v*` tag, `last-release.json` after store acceptance | owner |
| OPS-02, STB-02, STB-05 | No code left | Sentry project and secrets, one forced staging error | owner |
| OPS-03, STB-04 | No code left | Device kill test; Swift compile (B-06) | device |
| OPS-04, OPS-05, OPS-09, SEC-08, SEC-09 | No code left | Staging drills: TestFlight staging build, rollback rehearsal, kill-switch drill, load run | owner |
| STB-01 | No code left | Device run without Firebase | device |
| ECO-03 | Open | No paying-player Jade supply/sink model; needed to price packs, not to launch | M |
| ECO-06, SEC-12, ECO-07 | No code left | `USD_RATES` monthly, `SANDBOX_CREDIT_DAILY_CAP_USD` (see B-07) | owner |
| ECO-09 | No code left | Device check that StoreKit re-signs unfinished transactions | device |
| RT-L2 | Open, harmless | 100 Jade a month ceiling; leave | - |
| SEC-10, SEC-11 | No code left | Sign-in inside the WebViews, iCloud restore check | device |
| SEC-13, SEC-14 | Tests only | Run the Postgres variants (CI has `TEST_DATABASE_URL` in server.yml) and record them | S |
| SAV-09, SAV-11, SAV-14 | No code left | Fixture history limit, help text, device frame time | owner/device |

## Is the server deployable today?

Yes (VERIFIED by reading `Dockerfile`, `server/config.ts`, `server/main.ts`, `tools/release/deploy.mjs`,
`.github/workflows/server.yml`).

- One pinned image, tini, non-root, `/healthz` liveness, `/readyz` with database, graceful SIGTERM drain,
  migrations as a release step (51 numbered files), production refuses to boot without `DATABASE_URL`, staff
  tokens, `TRUST_PROXY`, a CORS list and the sandbox cap.
- Workflows that really do something without owner secrets: tests, lint, audit, web build and Pages deploy,
  debug APK, server image push to GHCR. Workflows that no-op or stop until secrets exist: staging deploy (warns
  when `DEPLOY_HOOK` is missing), production deploy (fails), signed AAB (skipped until the keystore secrets
  exist), TestFlight (manual), backup (needs `BACKUP_DATABASE_URL`), Sentry map upload.
- Cheapest realistic shape: one 1-2 vCPU container (Render, Fly or Railway) plus managed Postgres with
  point-in-time recovery, no Redis (`main.ts:198-218` falls back to in-memory limits for one instance),
  `RESIM_WORKERS=1`. The repository's own estimate is $20-60 a month below 5k daily players
  (`docs/backend/PVP_ROADMAP.md:87`; re-sim about 150 ms a battle). Nothing in code blocks this. Add Redis only
  with a second instance.
- Alerts exist (19 rules, including `RefundSpike` and `PurchasesStalled`) but nothing scrapes them until the
  owner runs Prometheus or a hosted equivalent with `METRICS_TOKEN`.

## (a) Owner-only critical path to the first dollar

1. Legal entity, Apple Developer and Google Play accounts with bank and tax details.
2. Choose the final bundle id; set `APP_ID` (Play never lets it change).
3. Domain; fill `public/legal-config.js`; privacy policy and terms URLs live.
4. Host the server: container + Postgres, production environment variables, `REQUIRE_SERVER_VILLAGE=1`.
5. Create the 13 products in both consoles with the ids in `store.json` `storeProductIds` (consumables,
   multi-quantity off on Play).
6. Keys: Apple (Sign in with Apple, APNs, App Store Server API), Google service account linked in Play Console,
   Pub/Sub RTDN subscription; set both stores' server notification URLs.
7. GitHub secrets: Android upload keystore, App Store Connect API key, team id, `DEPLOY_HOOK`, `VITE_SERVER_URL`.
8. Run the TestFlight and AAB jobs; one real sandbox purchase, refund and restore on each store, on a device.
9. Store listings, age rating, privacy labels and data safety form, screenshots; submit.
10. Make the repository private or accept that the exploit notes are public (D12).

## (b) Code-only work an agent can do now, ranked

1. B-01 tighten the import Jade allowance (S).
2. B-03 fail closed on the Google product id (S).
3. B-06 iOS compile job in CI, then fix what it finds (S-M).
4. B-04 staff purchase lookup and re-delivery (M).
5. B-02 credit and acknowledge Google purchases from RTDN (M).
6. B-05 no unverified purchases in a build that has a server; preflight blocks a store build without one (S).
7. B-08 Apple notification staleness warning and alert (S).
8. B-07 sandbox credit rule for production (S, after an owner decision).
9. SEC-13, SEC-14 record the Postgres test runs (S).
10. API-1 and API-3 remainders (M, S).
11. ECO-03 paying-player Jade model (M).
