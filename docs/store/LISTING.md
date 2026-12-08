# Store listing texts (step 49, draft)

Check every claim against the build you submit. Keep names as in the game ("Kagemura", "Clan Keep", "Jade"). Never mention another game. The claims below were checked against the code on 2026-11-05 (worldwide audit GLOBAL-020) and again on 2026-11-18 after the replayability pass (P7-13); "Claims checked" at the end says what each rests on and what must not be claimed.

## Names

- **App name (30 characters):** Kagemura: Ninja Clans
- **Subtitle (App Store, 30):** Build a hidden ninja village
- **Short description (Play, 80):** Build a hidden mountain village, train ninja warriors, and raid rival clans.
- **Promotional text (App Store, 170):** Lead your clan through the Shadow Trials, an endless ladder of fortresses. Smoke, sabotage and a plan beat brute force.

## Description (both stores, under 4,000 characters)

Lead a ninja clan. Build a hidden village in the mountains, train fifty kinds of warriors, scout your rivals and raid them with smoke and sabotage.

**Build your hidden village**
- Raise your Clan Keep from level 1 to 15 and unlock new buildings, walls and defenses as it grows.
- Every building shows its job: coin mints, rice paddies, storehouses, the Training Dojo, towers and traps.
- Place your defenses so raiders have to come through them.

**Train fifty warriors**
- From Shinobi and kunai throwers to kite raiders, saboteurs and siege bombardiers, each with its own role.
- Research makes each warrior stronger in the Training Dojo.

**Raid with a plan**
- Warriors enter only through a base's Infiltration Points: scout the paths and the towers that cover them.
- Send your squad in with one order (together, a pincer or single file; tanks first or a rush), or place every warrior by hand.
- Throw Smoke Bombs as your warriors walk into tower range, and send Saboteurs to jam a defense. From Clan Keep 7 the Shadow Captain rallies your whole squad once a battle.
- After a raid, see what the same army would have done through another point.
- A planned attack beats a big one.

**Hold your village**
- Every raid on your village comes with a report: what you kept, the stars you denied, where the raider broke in.
- Test your defenses against a simulated raider, and practice against the army that beat you.

**Play together** (online)
- Join an Alliance: chat, ask for warriors and send them to your clanmates.
- Fight in the weekly Alliance War.
- Add friends, challenge them to Friendly Duels, and team up in Gangs of up to four for Gang Wars.
- Climb the Honor leagues and the Power Ranking.

**The Shadow Trials**
- An endless ladder of fortresses. Each tier pays out once, and gets harder. A daily drill lets you practice while your army trains.

**Something new every day**
- Events on a fixed four-week calendar, five yearly festivals with a fortress and a Keep look to earn, a weekly Gauntlet, and a daily contract.
- Achievements, Keep seals, warrior mastery ranks and looks you earn by playing.

**Fair play**
- A free daily chest, with its odds shown before you open it. Nothing random is ever sold.
- Generated opponents are always labelled as such.
- Spending limits for players under 18, and reminders you choose (off until you turn them on).

Kagemura is free to download and play: every building, warrior, Keep level and game mode can be reached without paying, and there are no ads. Jade, the premium currency, is earned in small amounts by playing (achievements, leagues, the daily chest and the Season Scroll's free track) and can also be bought. Some things are sold only for real money: the Season Scroll's premium track (its extra rewards, faster building during the season and a Keep look that changes each season) and limited-time bundles of Jade and resources.

## Keywords (App Store, 100 characters, comma-separated)

ninja,clan,village,strategy,base builder,raid,defense,tower,shinobi,war,alliance,castle,samurai

"castle" and "samurai" name things the game does not contain as such (a Clan Keep, ninja warriors): the owner decides whether to keep them (`docs/store/OWNER_CHECKLIST.md`).

Every localized keyword line in `docs/store/<code>/LISTING.md` is at most 100 characters (money audit 2026-12-08 G-07: the Vietnamese one was 101; "bom khói" was dropped, 92 now).

## Listing languages and territories the stores may not take (money audit 2026-12-08 G-07, M-23)

Kept as they are, for the owner to check in the consoles before uploading (nothing is deleted: the game text in these languages is complete, and a store that adds the locale later can use the copy).

| Listing | What may not be accepted | To verify |
|---|---|---|
| `am` Amharic, `ha` Hausa, `ig` Igbo, `yo` Yoruba, `zu` Zulu, `sw` Swahili | App Store Connect: probably no metadata localization for these (the store page falls back to English) | App Store Connect → App Information → Localizable information, the language list |
| `ha` Hausa, `ig` Igbo, `yo` Yoruba | Google Play: probably not a store-listing language (Play does list `am`, `sw`, `zu`) | Play Console → Main store listing → Manage translations |
| Any other `docs/store/<code>/` | Each console's own list and locale code (for example Norwegian is `no` in App Store Connect, `nb`/`no-NO` in Play) | both consoles |

A language that neither store lists still ships in the game; only its store page is English. Before listing any language: `npm run i18n:status` (complete worksheets) and, per OWN-26, a native speaker's read.

Territories the owner checklist says to exclude until licensed (`OWNER_CHECKLIST.md` OWN-28, owner items, not code): mainland China (a licensed publisher and the 版号 first), Vietnam (online-game licence), Indonesia (PSE registration), and sanctioned markets. The Vietnamese (`vi/`) and Indonesian (`id/`) listings stay prepared for when the licence exists; until then those territories stay unticked in App Store Connect and Play Console, and the listings are still used by Vietnamese- and Indonesian-speaking players in other storefronts.

## Categories and contact

- **App Store:** Games → Strategy (secondary: Simulation).
- **Google Play:** Game → Strategy. Tags: Base building, Real-time strategy, Ninja.
- **Support URL:** `<web address of the game>/support.html` (shipped in `public/support.html`).
- **Privacy policy URL:** `<web address of the game>/privacy.html` (shipped in `public/privacy.html`; the same page Settings → Privacy and help opens in the game).
- **Community rules (Apple 1.2, Play UGC):** `<web address of the game>/community.html`.
- **Terms of service / EULA:** `<web address of the game>/terms.html` (a draft until `termsEffective` is set in `legal-config.js`; until then use Apple's standard EULA and leave Play's terms field empty).
- **Japan:** `<web address of the game>/tokushoho.html` and `/shikin-kessai.html` (drafts; `docs/legal/JAPAN.md`). Link both from the Japanese listing description or support page before selling Jade in Japan.
- **Account deletion URL (Play):** `https://<server>/account/delete` (the server's web form; it asks for the Player ID, the deletion code from Settings → Online play → Account, and an optional note; no email).
- **Marketing URL (optional):** the game's web address.

`<web address of the game>` is where `.github/workflows/deploy.yml` publishes the web build (GitHub Pages: `https://<owner>.github.io/<repository>/`, or a custom domain). The pages are plain HTML in the build, so they work with the game offline and need no server.

## Publishing the pages (owner steps)

1. Fill in `public/legal-config.js`: the publisher's legal name (`operator`), a support address that is read (`supportEmail`), the server's deletion page (`deletionUrl`), and `termsUrl` if you have full terms. Until a value is set, the pages show "not published yet" in its place rather than an invented one.
2. Have the privacy policy and community rules reviewed for the countries you ship to (the text was written from the code, not by a lawyer), and set `policyUpdated` when the text changes.
3. Optional build settings, if the pages live somewhere else: `VITE_PRIVACY_URL`, `VITE_SUPPORT_URL`, `VITE_COMMUNITY_URL` (full `https://` addresses), and `VITE_SUPPORT_EMAIL` (adds an Email button in Settings). In the iOS/Android apps, a page shipped with the game opens inside the game; a configured `https://` address opens in the browser.
4. Deploy, then open each URL from a phone on mobile data, and from Settings → Privacy and help in the build you submit, before entering the URLs in App Store Connect and Play Console.

## Claims checked (2026-11-05)

| Claim | Rests on | Do not claim |
|---|---|---|
| Free to download and play; everything reachable without paying | Buildings, warriors, Keep levels, Trials and wars need no purchase; Jade comes from `achievements.json`, `ranks.json`, `daily.json`, the free track of `pass.json` | "Everything can be earned by playing": the premium Season Scroll (`pass.json`, product `lantern_pass`, real money only) gives extra rewards and 20% faster building, and its seasonal Keep look (`pass.json` `seasonSkins`, `cosmetics.json` `passOnly`) comes only with it |
| Limited-time bundles | `offers.json`: Jade and resources only, real money, real deadlines | — |
| No ads | No ad SDK in the code | — |
| Nothing random is sold | Only the free daily chest is random (`daily.json`), odds shown first | — |
| Fifty warriors, Keep 1 to 15, Shadow Trials | `troops.json`/`roster.json`, `hall.json`, `trials.json` | — |
| Squad orders (three formations, two wave orders) | `ui/battleHud.ts` squad row; `control/squadPlan.ts`; `tests/presentation/dom/squad.dom.test.ts` | "Hold a reserve" (not offered: `phase6/p6-01-squad-orders.md`) |
| Shadow Captain at Keep 7 rallies the squad once a battle | `battle.json` `heroes.shadow_captain` (unlockKeep 7, `oncePerBattle`) | Other heroes (built, not live) |
| "What the same army would have done through another point" | `control/whatIf.ts`; `tests/gameplay/control/what-if.test.ts` | That it says which point is best |
| Defense report; test your defenses; practice against a raider | `sim/defenseReport.ts`, `sim/defenseTest.ts`, `app.ts` `practiceAgainst`; their tests | — |
| Daily drill | `daily.json` `drill`, `sim/drill.ts`, `drillEnd` | — |
| Four-week event calendar, five festivals with an earnable look, weekly Gauntlet, daily contract | `events.json` (`dated`, goal events), `raids.json` `contracts`; `tests/gameplay/sim/contracts.test.ts` | Festivals tied to a real religious holiday (they are the game's own) |
| Achievements, Keep seals, mastery ranks, earned looks | `achievements.json`, `sim/seals.ts`, `sim/mastery.ts` (ranks, no stat bonus), `cosmetics.json` `earned` | Mastery making warriors stronger (`mastery.maxBonus` 0) |
| Alliance War weekly, Friends, Duels, Gangs of up to 4 | Server features (`/v1/hello`); offline the Alliance is a labelled bot Alliance | Online features in a build without a server |
| Under-18 spending limit | `store.json` `minorMonthlyCapUsd` | Age-appropriate social protections beyond that (audit R07), until the fix release with the age screen ships; even then do not claim age verification (the age band is self-declared) |
| A Keep look that changes each season | `pass.json` `seasonSkins` (8 looks, one per season in turn; `cosmetics.json` `passOnly`), `repeatJade` for a look already owned | Done (P1-02, 2026-11-18): the Store names this season's look from the data (`ui/economyUi.ts` `passLookName` → `passSeasonSkin`); `tests/presentation/store-compliance.test.ts` checks this row against `pass.json`. Do not name one look in the description |
| — | — | **Offline play** as a selling point: with a server, the village moves there on connection and raids, Alliances, friends and purchases need a connection (audit R01) |
| — | — | **Languages**: English, Spanish, Hindi, Portuguese (Brazil), German, French, Italian, Simplified Chinese, Japanese, Romanian, Catalan, Dutch, Swedish, Danish, Norwegian Bokmål, Korean, Thai, Traditional Chinese, Vietnamese, Arabic and (2026-11-14) the 30 other targets have complete runtime catalogs once translated (after the 2026-11-15 merge the keys added in parallel were translated in all of them; check `npm run i18n:status` before listing one); those 30 have their copy in `docs/store/<code>/` (`LISTING.md`, `PRODUCTS.json`, `LOCALE.json`) and are listed in `docs/localization/LANGUAGES_2026-11.md`. Spanish copy is in `docs/store/es/` (validation and limits in `docs/localization/SPANISH_IMPLEMENTATION.json`), Hindi in `docs/store/hi/` (`docs/localization/HINDI.md`), Portuguese in `docs/store/pt/` (`docs/localization/PORTUGUESE.md`; list it as Portuguese (Brazil), also offered in Portugal), German in `docs/store/de/` (`docs/localization/GERMAN.md`; the German listing also needs the publisher's Impressum), French in `docs/store/fr/` and Italian in `docs/store/it/` (`docs/localization/FRENCH.md`, `ITALIAN.md`), Simplified Chinese in `docs/store/zh-Hans/` (`docs/localization/CHINESE.md`; owner decision 2026-11-13: mainland China is pursued through a licensed Chinese publisher, with no release and China mainland still excluded in App Store Connect until that publisher has the game publication licence (版号), real-name and minor play-time compliance; Google Play is not offered there), Romanian in `docs/store/ro/` and Catalan in `docs/store/ca/` (`docs/localization/ROMANIAN.md`, `CATALAN.md`), Japanese in `docs/store/ja/` (`docs/localization/JAPANESE.md`; the Japanese statutory pages `/ja/tokushoho.html` and `/ja/shikin-kessai.html` still need the publisher's details), Dutch in `docs/store/nl/` (also for Belgium) and Swedish in `docs/store/sv/` (also for Finland) (`docs/localization/DUTCH.md`, `SWEDISH.md`), Danish in `docs/store/da/` and Norwegian Bokmål in `docs/store/nb/` (App Store Connect's Norwegian; also for Nynorsk devices) (`docs/localization/DANISH.md`, `NORWEGIAN.md`), Korean in `docs/store/ko/` and Thai in `docs/store/th/` (`docs/localization/KOREAN.md`, `THAI.md`; South Korea's GRAC/self-rating and Thailand's storefront rules are store steps), Traditional Chinese in `docs/store/zh-Hant/` and Vietnamese in `docs/store/vi/` (`docs/localization/TRADITIONAL_CHINESE.md`, `VIETNAMESE.md`; Taiwan's game rating label and Vietnam's online-game licensing are owner and store steps), Arabic in `docs/store/ar/`, Indonesian in `docs/store/id/`, Russian in `docs/store/ru/` and Turkish in `docs/store/tr/` (`docs/localization/ARABIC.md`, `INDONESIAN.md`, `RUSSIAN.md`, `TURKISH.md`; the Arabic listing is right to left; the data-protection and licensing steps for each market are owner steps). Do not list a language whose worksheets are incomplete (`npm run i18n:status`) |

## Screenshots

`npm run build && npm run store:screenshots` writes the village, Army, Store and Alliance screens at iPhone 6.9" and 6.5", iPad 13" and Android phone sizes. It starts a fresh sandbox village; for richer shots, load a played save first or take them on a device. Crop or retake the Store shot: it shows the sandbox note, which is not in the store build. App Store: 3 to 10 per size. Play: 2 to 8 phone screenshots plus a 1024×500 feature graphic (make it from the brand art, `npm run brand -- --svg`).


Spanish release copy and product metadata: [es/LISTING.md](es/LISTING.md), [es/PRODUCTS.json](es/PRODUCTS.json); Hindi: [hi/LISTING.md](hi/LISTING.md), [hi/PRODUCTS.json](hi/PRODUCTS.json); Portuguese: [pt/LISTING.md](pt/LISTING.md), [pt/PRODUCTS.json](pt/PRODUCTS.json); German: [de/LISTING.md](de/LISTING.md), [de/PRODUCTS.json](de/PRODUCTS.json); French: [fr/LISTING.md](fr/LISTING.md), [fr/PRODUCTS.json](fr/PRODUCTS.json); Italian: [it/LISTING.md](it/LISTING.md), [it/PRODUCTS.json](it/PRODUCTS.json); Simplified Chinese: [zh-Hans/LISTING.md](zh-Hans/LISTING.md), [zh-Hans/PRODUCTS.json](zh-Hans/PRODUCTS.json); Romanian: [ro/LISTING.md](ro/LISTING.md), [ro/PRODUCTS.json](ro/PRODUCTS.json); Catalan: [ca/LISTING.md](ca/LISTING.md), [ca/PRODUCTS.json](ca/PRODUCTS.json); Japanese: [ja/LISTING.md](ja/LISTING.md), [ja/PRODUCTS.json](ja/PRODUCTS.json); Dutch: [nl/LISTING.md](nl/LISTING.md), [nl/PRODUCTS.json](nl/PRODUCTS.json); Swedish: [sv/LISTING.md](sv/LISTING.md), [sv/PRODUCTS.json](sv/PRODUCTS.json); Danish: [da/LISTING.md](da/LISTING.md), [da/PRODUCTS.json](da/PRODUCTS.json); Norwegian: [nb/LISTING.md](nb/LISTING.md), [nb/PRODUCTS.json](nb/PRODUCTS.json); Korean: [ko/LISTING.md](ko/LISTING.md), [ko/PRODUCTS.json](ko/PRODUCTS.json); Thai: [th/LISTING.md](th/LISTING.md), [th/PRODUCTS.json](th/PRODUCTS.json); Traditional Chinese: [zh-Hant/LISTING.md](zh-Hant/LISTING.md), [zh-Hant/PRODUCTS.json](zh-Hant/PRODUCTS.json); Vietnamese: [vi/LISTING.md](vi/LISTING.md), [vi/PRODUCTS.json](vi/PRODUCTS.json); Arabic: [ar/LISTING.md](ar/LISTING.md), [ar/PRODUCTS.json](ar/PRODUCTS.json); Indonesian: [id/LISTING.md](id/LISTING.md), [id/PRODUCTS.json](id/PRODUCTS.json); Russian: [ru/LISTING.md](ru/LISTING.md), [ru/PRODUCTS.json](ru/PRODUCTS.json); Turkish: [tr/LISTING.md](tr/LISTING.md), [tr/PRODUCTS.json](tr/PRODUCTS.json). The localized public links use `/es/`, `/hi/`, `/pt/`, `/de/`, `/fr/`, `/it/`, `/zh-Hans/`, `/ro/`, `/ca/`, `/ja/`, `/nl/`, `/sv/`, `/da/`, `/nb/`, `/ko/`, `/th/`, `/zh-Hant/` and `/vi/`, `/ar/`, `/id/`, `/ru/`, `/tr/`; the server account form accepts the same codes as `?lang=`. Uploading store text/products and validating real storefront screens remain release steps.
