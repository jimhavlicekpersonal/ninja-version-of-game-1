# B-revalidate: ledger remainders at HEAD d4ba626 (2026-12-03, SIM_RULES 10)

Read-only revalidation. Nothing modified. Not run: tests, builds, campaigns (one read-only script was run:
`node tools/release/check-version.mjs` -> "Versions ok: 0.2.0 (save 24, rules 10, protocol 11, migrations 49)").
Rules 10 (8ccee33) changed loot only ("Combat itself is unchanged", commit body): no combat finding was answered by it.
The ledger (PROGRESS.md, 2026-11-24) is stale on GT-02 (a new failing gate) and silent on rules 10.

## N24-UX-3 — STILL OPEN
- Key: locales/en/messages.json:774 `ui.automatic_now_9549772afc` = "Automatic (now: {arg1})" (not in ui.json).
- Use: src/presentation/ui/settingsUi.ts:264 (qualityRow, a <select> option). de "Automatisch (jetzt: {arg1})",
  fi "Automaattinen (nyt: {arg1})", fr "Automatique (actuellement : {arg1})" are longer still.
- The same fact is already printed under the select (settingsUi.ts:270, `common.graphics` note with the profile).
- Next step: make the option plain "Automatic" (new short key via t(), English in locales/en/ui.json, e.g.
  `settings.qualityAuto`), keep the current profile only in the note line; i18n:extract + i18n:sync; retire the old key.
- Test: tools/ui/surfaces.mjs `settings` surface with `--text` 130 % at 320 and 360 px in en/de/fi/fr/ru; plus a DOM test
  that the auto option text has no "(".
- Done when: the surface check reports no overflow for the settings surface at 130 % / 320 px in all ready languages.

## N24-UX-4 — STILL OPEN (not started)
- Method: python over locales/en/{ui,messages,data}.json; a string counts when it has no `plural` and matches a numeric
  placeholder ({argN}|{n}|{count}|{days}|{hours}|{raids}|{total}) followed (optionally one adjective) by a lowercase
  word ending in "s", verbs excluded. Heuristic; I hand-checked the hits.
- Count: 69 hits = ui.json 5 + messages.json 40 + data.json 24. About 4 messages hits are false positives
  (ui.vs_2d68ca8191, ui.vs_to_5f33c739b1, ui.stuck_on_tier_..., ui.your_on_was_interrupted_...), so ~65 real.
  Existing ICU plurals for comparison: ui.json 34, messages.json 21, data.json 0 (data.json has none at all).
- Sample (26): ui.days_d7f711040e, server.more_days_ae16f6d2fb, ui.walls_b7e7ff287f, ui.warriors_at_a_time_29a1f7a91f,
  ui.donated_warriors_21810510fc, ui.find_my_friends_974b86f5f1, ui.not_cleared_you_need_stars_27ca57d98e,
  ui.tier_more_points_c5379e2fd6, ui.locked_points_when_done_724af3f655, ui.replay_attacks_loot_taken_cfa170965c,
  ui.daily_payments_of_jade_does_not_renew_d5f1666952, ui.you_can_keep_saved_armies_delete_one_t_8e05eb37ec,
  sim.next_costs_coins_f379e3f0a4, sim.only_buildings_stood_between_you_and_3_533807376a,
  sim.all_research_lanes_are_busy_0ed1b756f4, server.a_gang_has_at_most_members_fe38da026e,
  server.keep_messages_under_characters_b4020cbccf, server.faces_minutes_to_prepare_250a4a8477,
  server.founded_invite_up_to_friends_afc3a9b84f, ui.codex.exhaustionRule (ui.json), ui seal.progress, review.fit,
  data achievements.raider.text "Win {n} raids", achievements.stargazer.text, pass.dailyTasks.win_raids.text,
  pass.weeklyChallenges.w_upgrades.text (all 24 data hits are achievements.* / pass.dailyTasks.* / pass.weeklyChallenges.*).
- Open step in docs/localization/README.md: L02 (line ~244, "ICU-lite ... validate its grammar", "examples for Arabic
  plurals, Russian few/many") and L03 (line ~267, "Validate ICU variables, selectors/branches").
- Next step: (1) commit the count script as a test (tests/locales/) with an allow-list for the 4 false positives;
  (2) convert the 24 data.json task/achievement texts first (one pattern, highest visibility, via gameplay data +
  i18n:extract/sync), then messages.json; server.* keys need the server to pass a number param (check PROTOCOL.md).
- Done when: the test's count is 0 outside the allow-list and each converted key has plural branches in ar/ru/pl.

## SAV-05 — STILL OPEN (test only)
- Code present: src/app.ts:96-104 (outbox attack -> sendReportsBeforeMatch -> toast raid.reportPending, return) and
  src/app.ts:125; src/backend/net/connection.ts:1500. Only the Connection is tested (tests/backend/net/connection.test.ts:302).
- Next step: extract the guard at app.ts:96-104 into a small pure function (e.g. `reportsBlockMatch(conn)` in src/app or
  backend/net) and unit-test: outbox still holds an attack after the send -> no `port.match()` call and the pending message.
- Done when: a test fails if the guard is removed from App.scout.

## SAV-11 — STILL OPEN (owner text only); code part closed
- locales/en/ui.json:168 `raid.rejected.expiredAt` names the 72-hour limit. No help text or store listing states the
  72 h offline promise (grep "72-hour|72 hour" in locales/en and docs/store: only this key and the audit record).
- Next step: one help/Codex sentence through t() and one line in docs/store/LISTING.md once the owner confirms the promise.

## SAV-14 — STILL OPEN (device only). No code remainder; frame-time on a cheap Android is unmeasured. Not verified here.

## GT-11 searched attacker — STILL OPEN, and NOT machine-recorded
- tests/gameplay/balance/searched-attacker.test.ts:12-24: default run searches only 'together' and asserts <= 95 %;
  the Keep 8 'tanks'/'file'/point 2 = 100 % result appears only with SEARCH_FORMATIONS=all. There is no it.fails for it:
  a release run with SEARCH_FORMATIONS=all goes red at Keep 8, the default slow run stays green. File last touched 720b14e (2026-11-23).
- Rules 10 did not answer it (loot-only bump). Not re-measured on rules 10 (I ran nothing); with combat unchanged the
  100 % stands.
- Next step: (a) record it honestly now: an `it.fails('KNOWN GAP (GT-11): Keep 8 tanks/file ...')` that runs only that
  one cell (cheap, fits test:slow); (b) the fix is a combat change = SIM_RULES 11 with rules:snapshot first: e.g. a
  per-lane defense answer to the 'file' formation at Keep 8, then re-run SEARCH_FORMATIONS=all for Keeps 8/12/15.
- Done when: SEARCH_FORMATIONS=all passes <= 95 % at 8/12/15 and the it.fails is removed.

## Known-open gates in tests/ (GT-02/04/05/07/09/14) — exact list
it.fails: 7. it.skip / it.todo / describe.skip / .only: 0. skipIf (environment, not gaps): 11 (1 it + 10 describe, all
Postgres/Redis/IPv6 in tests/backend/server).
1. tests/gameplay/balance/campaign-gates.test.ts:159 'KNOWN GAP (rules 10, not owner-accepted): casual Keep 4 at >= 0.9
   stars and >= 55% won (measured 0.88 and 54%, 8 seeds)' — GT-02, NEW since the ledger; casual Keep 4 is also skipped
   by a `continue` at :151. Owner question in docs/game-theory/REQUESTS.md:7.
2. campaign-gates.test.ts:168 'casual, explorer and hires win every Keep 3-7 with a 90% lower bound >= 0.5' — GT-02 (owner-accepted 2026-11-21).
3. campaign-gates.test.ts:205 'regular: Keep 15 >= 1.4 stars with a lower 95% bound >= 1.25' — GT-05.
4. campaign-gates.test.ts:213 'regular: Keep 15 at most 0.25 stars below Keep 14 (measured 0.29)' — GT-04.
5. tests/gameplay/balance/kits-tiers.test.ts:80 'KNOWN GAP (GT-07): at Keep 12 no single army is best on all four temper profiles'.
6. tests/gameplay/balance/trial-ladder.test.ts:19 'destruction never rises more than 15 points from a tier to the next' — GT-09.
7. tests/gameplay/balance/rating-convergence.test.ts:162 'a smurf faces a true expected score of at most 0.7 after 10 rated battles' — GT-14 (needs players).
Allow-lists (5 sets, 45 entries):
- kits-tiers.test.ts:26 KIT_KNOWN_BELOW, 21 kits: bear_warrior, blowgun_hunter, bomb_carrier, dragon_kite_armada, drum_monk,
  herbalist, hound_handler, lantern_balloon, mirage_twin, mist_weaver, mole_king, night_blade, phantom_gate, ram_crew,
  sage_of_clouds, shadow_stalker, spirit_caller, thunder_kite, tiger_lord, twin_fang_dancer, void_walker (GT-04).
- kits-tiers.test.ts:35 TIER_KNOWN_BELOW, 8 pairs: boar_rider<hawk_tamer, oni_breaker<mountain_shield,
  thousand_needle<chain_sickle_reaper, bomb_carrier<fire_monk, crane_glider<owl_bomber, ghost_engineer<fuse_master,
  wind_step_assassin<twin_fang_dancer, storm_sovereign<moonblade_master (GT-04).
- army-lab.test.ts:146 KNOWN_BELOW: empty (GT-07 family floor closed).
- tests/gameplay/planned/golive-gate.test.ts:18 COUNTER_KNOWN_BELOW, 13 planned counters; :24 HERO_KNOWN_BELOW, 3 heroes
  (iron_matriarch, sky_admiral, grand_sensei). Planned content, not live.
Note: kits-tiers' comments say the lists were measured on rules 8/9; whether they were re-measured on rules 10 is not
verified (combat unchanged, so they should hold).

## ECO-03 — STILL OPEN
- No tool models purchases. tools/balance/playerModel.ts:61 only hires artisans "whenever the Jade is there"; no store
  pack, payer or spender policy in tools/balance or tools/progression (grep). tools/balance/lab/mkecon.py + results/econ10.json
  exist: contents not verified.
- Next step: add payer policies to playerModel.ts (e.g. minnow: starter pack + Scroll; dolphin: monthly pack; under-18
  capped) reading src/gameplay/data store products; report Jade bought/earned/spent by sink per Keep in campaign.json and
  gate "no sink absorbs > X % and a payer never reaches Keep 15 in < N days".
- Done when: CAMPAIGN.md has a payer Jade table and campaign-gates.test.ts has payer gates.

## P2-12 server bot raids — STILL OPEN, NOT BUILT (the largest gameplay gap online)
- src/main.ts:404 `botRaids: !serverUrl`; docs/backend/REQUESTS.md:18 and :30 ("OPEN, not built"); 
  docs/audit/understand-2026-11-16/PROGRESS.md:62 "NOT BUILT". No server job found (grep botRaid/simulatedRaid in server/
  hits only archived server/rules/*/sim/offline.ts).
- Next step: build the REQUESTS.md:30 design in server/ (a scheduled job using sim raidVillage for held villages; a real
  raid wins via the pvp_attacks lease; labelled simulated; no rating change), new numbered migration, PROTOCOL.md entry
  and contract test. Done when: an online village with no real attacker gets labelled simulated raids at the offline rate
  and the regular_online campaign matches.

## SEC-06 — STILL OPEN
- List: src/backend/net/names.ts:80-86 RESERVED_ANYWHERE (+ RESERVED_WORDS :86); used by server/core/names.ts:35 and
  server/core/squads.ts:48.
- Has entries: en, es, pt, ru, zh-Hans, zh-Hant, ja, ko. The other 42 ready languages have none of their own. Latin ones
  are partly covered by substring ('admin', 'moderator', 'support', 'staff' match de/nl/pl/ro/sv/... and fr "support"),
  but not e.g. fr officiel/modérateur, de offiziell, it ufficiale/moderatore, tr yönetici/destek/resmi, id resmi/dukungan,
  vi quản trị/hỗ trợ. Non-Latin with nothing: ar, hi, th, uk (админ vs адмін: not verified), bn, ur, he, el, am, mr, te,
  ta, gu, kn, ml, pa, or. Kagemura in Arabic/Devanagari/Thai/Hangul/Cyrillic script is also missing (only kana present).
- Postgres path of name_skeleton still untested here (ledger).
- Next step: move the list to data (per-language arrays), add admin/moderator/support/official/staff + the transliterated
  brand per ready language, test in tests/backend/server/name-skeleton.test.ts or names.test.ts with one refused name per language.

## OPS-01 / SAV-08 — STILL OPEN (owner), tooling healthy
- tools/release/last-release.json: version 0.1.0, save 24, rules 8, protocol 11, migrations 44, released false.
  package.json:4 version 0.2.0. `git tag`: none. check-version passes today (0.2.0 > 0.1.0 covers rules 8->10, migrations 44->49).
- iOS MARKETING_VERSION 0.2.0, CURRENT_PROJECT_VERSION 1 (project.pbxproj:437-468). No WHATS_NEW file found (only tests
  whats-new*.test.ts; docs/store/RELEASE_NOTES.md exists, content not verified).
- First release needs: owner picks the version; RELEASE_NOTES / what's-new text; tag v<version> on the released commit;
  last-release.json updated to that build's numbers with released:true (previous-client-contract.mjs then fails without
  the tag); MIN_CLIENT_BUILD contract test against two builds. All owner/release steps.

## STB-06 — STILL OPEN (unverified). src/main.ts:694 onRestored only logs; repaint relies on Phaser's restore path
(contextLoss.ts:18 RESTORE_EVENT). Next: a browser check via ?debug: loseContext() then restoreContext(), screenshot diff
of the village before/after (tools/ui harness). Done when the screenshot matches and no texture is black.
## STB-07 — STILL OPEN. src/presentation/render/assets.ts:341 `c.toDataURL('image/png')` (thumbnails, called from
src/main.ts:647 thumbOf, used at :711-725, :878). Next: cache by key is presumably there (not verified); replace with
canvas.toBlob + object URL or draw to a shared <canvas>, generated in idle slices; measure with tools/perf/profile.mjs.
Physical cheap Android still not run.
## STB-08 — STILL OPEN but cheap: tools/perf/lowend.mjs:41 already has the "2G/EDGE" 240 kbps profile and reads
first-contentful-paint (:57); `npm run perf:lowend` just has not been run and recorded since the boot-script change.
Next: build, run perf:lowend, record FCP per profile in the ledger; add a budget assertion.

## Open cross-compartment requests
docs/backend/REQUESTS.md (Open section, lines 5-89):
- :7 2026-11-23 rating/raid data — deploy the server first (deploy step).
- :8 2026-11-22 SIM_RULES 9 — deploy server before game; now also rules 10 (8ccee33 added 2 lines to this file; text not read in full).
- :10 2026-11-21 matchmaking data — deploy together.
- :12 2026-11-21 GT-11 telemetry: `defense_seen` and `loot_banked` events + staff report per Keep/week — NOT BUILT (code).
- :14-18 2026-11-18 deploy order; P2-12 open.
- :26 P5-02 Gauntlet board (table + GET /v1/gauntlet/board) — NOT BUILT (code).
- :30 P2-12 server simulated raids — NOT BUILT (code).
- :43 offline queue with dependent timer commands refused after the clamp (NO_FREE_BUILDER) — open known cost (code).
- :51 open asks: (1) per-achievement server baseline (R3-12, <= 840 Jade once); (2) R3-15 trials.best not in the carried economy.
- :58 keep applyDefense unchanged unless the three collusion limits ship (standing ask).
- :89 "open until the server is deployed" (owner).
docs/game-theory/REQUESTS.md Open:
- :7 2026-12-03 owner decision: casual Keep 4 gap on rules 10 (accept, or tune).
- :9 P4-11 defender-chosen closed approaches (setClosedApproaches) — not built.
- 2026-11-14 G16 Alliance perks that scale with activity — only the cosmetic banner shipped; economy perks are open design.
- 2026-11-14 league id `jade` is "Ember League" in data vs GLOSSARY "Jade" — glossary/data clash unresolved (not verified whether GLOSSARY was since fixed).
- :18 RM-3 Shadow Captain Rally "once per battle" text vs re-arm code — sits under Done but ends in "Decide": owner decision; verify.
docs/art/REQUESTS.md: no open/done markers; the 2026-11-05 status says the GUI already wired the items; squad Hold is wired
(tests/presentation/dom/squad.dom.test.ts). Nothing visibly open; not verified row by row.

## docs/audit/understand-2026-11-16/PROGRESS.md rows not done
P2-01 partial (defense net per raid still negative at some Keeps); P2-07 partial (3-star rematch at Keep 5 pays 0.76-0.81x);
P2-12 open (server raids not built); P2-13 skipped (Provisions payment reverted); P3-01 partial (casual K6->7 23.7 d > 21);
P3-02 partial (carried red into Phase 4); P3-05 partial (casual K10 3-star 54.5 % > 50 %); P3-11 partial (scripted
three-raid first session not run; Keep 1-2 storage); P4-01 partial (support kits still negative vs kit-off);
P4-03 open (smoke radius not shipped); P4-05 partial (17 kits / 13 pairs known gaps; now 21 / 8); P4-09 partial (explorer
0.80 vs 0.9 target); P4-11 open (closed approaches design); P6-16 partial (~24 title-only tooltips unreviewed);
P6-18 partial (13 counter pairs unconfirmed); P7-17 open (accessibility statement page, owner); P7-18 open (late-report
message: since done by SAV-11 fbb7556, row stale); P7-19 open (keepalive on last send); P7-20 open (release tags).
Also open in its second table: R3-12 (part), R3-13 (hero + one Shinobi clears low Trials), R3-14 (rematch window 144 h),
R3-15, SCR-02 (refunded Scroll never pays unclaimed tiers), SCR-05 (advance order across two season ends), SCR-09 (ledger
merges Scroll payout into the crossing command).

## 2026-11-20 exploit audit, the four LOWs (docs/store/WORLDWIDE_AUDIT.md:1236-1239)
- L1 failed re-simulation never burns the ticket: FIXED. server/core/pvp.ts:588 burnAfterFailures, called pvp.ts:821,
  groveRaid.ts:260, duels.ts. (Later S1 3cd05a5 changed war/raid tickets to stay open and forfeit instead.)
- L2 referral Jade from alt accounts: REDUCED, STILL OPEN. server/core/referrals.ts:71 + src/backend/net/growth.ts:38
  REFERRAL_IMPORT_MIN_DAYS 14 only delays imported recruit villages; device/install ids are client-sent, no store-account
  signal; no dedicated test ("none beyond the type check"). Next: require a signed-in recruit (Apple/Google account) or a
  verified purchase/Play Integrity signal before paying, plus a regression test for the 14-day rule.
- L3 Hedge upgrades finish "upgrades" tasks: FIXED. src/gameplay/sim/village.ts:677 excludes hedge/decor/obstacle from upgradesDone.
- L4 client-chosen seeds in trial/bounty/rematch: FIXED WITH ACCEPTED RESIDUAL. src/gameplay/sim/village.ts:1906
  SEED_WINDOW 256, check at :1941; a client can still pick among <= 256 window seeds. Closing it fully = server-issued
  seeds for these battles (protocol change).

## Store-build placeholders
public/legal-config.js: 18 empty fields: operator, operatorAddress, operatorPhone, responsiblePerson, supportEmail,
deletionUrl, complaintUrl, knownIssues (empty is fine), euRepresentative, ukRepresentative, hosting, crashReportRegion,
governingLaw, retentionSupportMail, retentionDeletionRequests, retentionInactiveAccounts, retentionServerLogs,
termsEffective. Set: termsUrl './terms.html', policyUpdated '2026-11-14'. tools/release/check-store-ready.mjs --store
blocks on operator, support email, deletion URL, terms date (REQUIRED_FOR_STORE; exact array not read), legacy app id,
VITE_PUBLIC_URL, and VITE_GOOGLE_CLIENT_ID on Android.
App id: capacitor.config.ts:14 `process.env.APP_ID || LEGACY_APP_ID`; android/app/release.gradle default
'com.toadstoolkingdoms.app'; android/app/build.gradle:6 namespace com.toadstoolkingdoms.app (stays by design), :9/:12/:13
from release.gradle; versionCode defaults to 1 locally (CI: run number + offset); versionName from package.json (0.2.0).
android/variables.gradle: minSdk 24, compileSdk 36, targetSdk 36.
android/app/src/main/res/values/strings.xml:5-6 package_name and custom_url_scheme = com.toadstoolkingdoms.app (hard-coded,
not driven by APP_ID: check that cap sync rewrites them, not verified).
iOS project.pbxproj:444/467 MARKETING_VERSION 0.2.0; :437/:460 CURRENT_PROJECT_VERSION 1; :446/:468
PRODUCT_BUNDLE_IDENTIFIER com.toadstoolkingdoms.app (ios-testflight.yml:29 overrides with vars.IOS_BUNDLE_ID/APP_ID and
refuses the legacy id unless ALLOW_LEGACY_APP_ID); deployment target 15.0.
TODOs: android/app/src/main/AndroidManifest.xml:30 TODO(owner, R09) App Links with host "YOUR_DOMAIN" (commented out);
ios/App/App/App.entitlements:16 TODO(owner, R09) Universal Links.
"example.com": only comments in public/legal-config.js:17,19,23 and an input placeholder in src/presentation/ui/hud.ts:1045
(server-choice field, test builds). "Toadstool": only stable internal ids (elder_toadstool, icons.toadstool, IndexedDB
'toadstool-kingdoms' src/backend/persist/idb.ts:3, hello name src/backend/net/protocol.ts:265, reserved word names.ts:81):
by design, none player-visible found. No PLACEHOLDER/FIXME strings in src/, public/, android res or ios/App/App.
