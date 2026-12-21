# 02: Headless play-through (new player, cheap phone)

Date: 2026-12-14. Read-only: no game code, data or existing docs were changed.

**Method.** Playwright Chromium, headless, touch + mobile, software WebGL (SwiftShader).
Viewports 412x915 (main), 320x568, 844x390, and 360x640 at DPR 2 for the throttled runs.
Game served two ways: the Vite dev server (port 5199) for the play-through, and a production
build (`vite build` into the scratchpad, served gzipped on port 5198) for size and boot timing.
Scripts are in the session scratchpad (`play/`), not in the repository. Screenshots are in `screens/` (20 files).

**Limits.** This is not a phone. Frame rates, long tasks and tap latency come from software
rendering on a server; treat them as signals. Timings of the tutorial were taken with a script that
taps as soon as a ring appears, so a human is slower. The production build was made without the
`prebuild` i18n step. No sound was heard. Real store purchases cannot be tested here; only the
sandbox test store.

## Executive summary

1. The first minute is good: no age gate, consent or language screen, 1 tap to the first instruction, HUD up in 0.9 s (production build, unthrottled), 745 KB transferred in 22 requests. On a 4x-slower CPU with 1.6 Mbps it is 6.8 s; on slow 3G 19 s.
2. The first raid is the weak point. The tutorial lets the player go to battle after training ONE Shinobi (of 20). That raid is two minutes of watching a speck, ends in "Defeat. They held. Come back sharper." and costs 14 Honor. A stranger quits here.
3. Even with a full army the battle is small: the base fills about a quarter of a portrait screen and warriors are a few pixels tall. It reads as a diagram, not a fight.
4. Three tutorial steps still point the ring at something that refuses the tap: the Mint's Collect ("Nothing to collect yet." for about 18 s), the Courtyard card ("All your Village Artisans are busy.") and the Army panel during the Courtyard build (RUN-2: the text is now honest, the 17 s dead wait remains).
5. The moment the tutorial ends, five things stack: the daily chest dialog, "Lesson 1 of 18", the age question, the storage banner and two chips. The lesson bubble sits on top of the chest's Claim and Open buttons, and on the bottom of every other dialog (Trials' Start button, the Codex list).
6. The public web build cannot take money at all: the Store shows one red sentence, "Purchases are not available in this version of the game." No link to an app, no explanation. The web build is a demo with no way to pay.
7. In the sandbox store the purchase flow works, but four fast taps on the confirm button bought the $0.99 pack and then a $9.99 pack: the next pack's buy button and its confirm button sit under the same finger. Reproduced twice.
8. The Store gives a new adult nothing to want: "No special offers right now.", no starter pack, and the premium Season Scroll is pitched with "≈ 0 Jade value · 0/30 tiers reachable".
9. Menus are clean but are walls of text with no pictures (Events, Trials, Goals, Codex, Settings: 3,200 characters). The HUD itself looks finished; the village looks sparse. No Toadstool leftovers were seen in the player-visible text.
10. Robustness is the strong side: reload mid-battle, quitting at the scout screen, offline, rotation, Back, 30 rapid train taps and 45 panel opens all behaved. One leak signal: about 153 detached DOM nodes and 12 listeners are kept per battle screen visit.

## What a new player goes through (seen, 412x915, plain URL, fresh profile)

| Moment | Script time | What happened |
|---|---|---|
| Boot | 0.9 s prod / 3.5 s dev | Splash with progress text, then village + Sensei bubble. No gate of any kind. `01-boot-splash.jpg`, `02-first-frame-412.jpg` |
| Step 1 | 1 tap | "I am ready" |
| Step 2 Mint | 3 taps, then ~28 s wait | Build → card → OK is smooth. Then the ring sits on the Mint and its Collect button; taps answer "Nothing to collect yet." `03-tut-step2.jpg` |
| Step 3 Keep | 2 taps | Fine |
| Step 4 | 0 | Passes by itself (good) |
| Step 5 Dojo, Courtyard, Tower | ~9 taps | Ring went to the Courtyard card while both Artisans were busy: "All your Village Artisans are busy." twice |
| Step 6 Train | 17 s wait | "Your Squad Courtyard is still being built: it is ready in 18s." Ring on Army opens a panel that cannot train. `06-tut-step6.jpg` |
| Step 7 | 10 s | One Shinobi trained; step ends |
| Step 8 Raid | ~100 s after boot | Scout screen, Attack!, deploy. `09-first-raid-scout.jpg` |
| Raid result | +120 s | Defeat, 16 %, Honor -14. `12-first-raid-result.jpg` |
| Step 9 + after | | Daily chest + Lesson 1/18 + age + banner at once. `14-after-tutorial-modal1.jpg`, `15-village-after-tutorial.jpg` |

Taps before the first "fun" action (placing a building): 4. Time to the first raid at script speed:
about 100 s; a human who trains the suggested 20 Shinobi waits a further 3 min 20 s first.

## Findings

Severity is for a paying audience. "Seen" is what the run showed; "Inferred" is my reading.

### P-01 BLOCKER: the tutorial sends the player to the first raid with one warrior, and that raid is a two-minute defeat

- **Repro:** fresh profile, plain URL, 412x915. Follow the ring. At step 6 tap +1 once. Step 7 counts down 10 s and ends; step 8 says "Your first raid". Attack with the 1 Shinobi.
- **Seen:** Army showed "Space 1 / 20". The raid ran from 2:57 to 0:56 on the clock with nothing to do, reached 16 %, then "Defeat · They held. Come back sharper. · Honor: -14". `12-first-raid-result.jpg`. With 20 Shinobi (second raid) the result was 1 star, 50 %, Honor +28.
- **Inferred:** a first battle must be a win. Many players tap +1 once because the ring moves on at once.
- **Source:** `src/presentation/ui/tutorial.ts:90-96` (`train` is done at `s.training.length > 0 || armySize(s) > 0`) and `:98-106` (`finishTrain` is done at `armySize(s) > 0`).
- **Fix:** ring the Suggested-army "Train" (or `Fill 20`) instead of +1; keep step 6/7 open until the army fills the Courtyard (or a set minimum such as 10). Make the first target one the tutorial army always three-stars, end the battle early when no warrior is left alive or deployable, and never take Honor on the tutorial raid. Combat numbers are the GAME THEORY compartment's (`docs/game-theory/REQUESTS.md`); the first-raid target change needs the `SIM_RULES` procedure only if battle rules change, not for a weaker scripted base.

### P-02 HIGH: fast taps on the purchase confirm buy a second, dearer pack

- **Repro:** `?debug`, 412x915, Store → Jade → "$0.99 (test)" → in the confirm dialog tap "Buy for $0.99 (test)" four times at about 60 ms spacing, same spot.
- **Seen:** two "Thank you! Your purchase has been delivered." toasts; `state.purchases` gained `moonstones_0` ($0.99, 45 Jade) and `moonstones_3` ($9.99, 600 Jade). Reproduced on two runs. A single tap bought one pack. Three fast taps on a pack button also opened two confirm dialogs. `22-store-confirm.jpg`.
- **Inferred:** the confirm button (198,522, 186x46) lies over the "$9.99" pack button (219,505). When the first purchase completes the dialog closes, tap 3 lands on that pack and tap 4 on its new confirm in the same place. On a phone the system payment sheet stands between, so real money needs one more approval; the game's own "clear confirm" rule ("no buy button sits where a stray tap lands", `src/presentation/CLAUDE.md`) is still broken, and the mock path shows it.
- **Source:** `src/presentation/ui/economyUi.ts:170-180` (`buyButton`), `:220-230` (`buy` clears `this.buying` and re-enables every button the instant the purchase ends).
- **Fix:** after a purchase or a closed confirm, keep all buy buttons disabled for about 800 ms and ignore clicks whose `pointerdown` started before the dialog closed; open at most one confirm (guard on a `confirming` flag before `ensureAge`); enable the confirm's own button only 400 ms after it appears. Add a happy-dom test that fires four clicks at one point.

### P-03 HIGH: the public web build has no way to pay, and says so in one red line

- **Repro:** plain URL, finish or skip the tutorial, tap the Store button or the Jade "+".
- **Seen:** "Purchases are not available in this version of the game. Jade can also be earned by playing; the premium Season Scroll and its looks are only sold." in red, nothing else on the Jade tab; Season Scroll tab shows a button "Not available". `16-store-public-web.jpg`.
- **Inferred:** every player who arrives through the web link (the only build that is deployed today) is worth nothing, and the Jade "+" in the top bar leads to a dead end.
- **Source:** `src/main.ts:377` (`paymentPath(platform(), sandbox, …)`), the store body in `src/presentation/ui/economyUi.ts` (~`:340`).
- **Fix:** owner decision first (web payments, or app-only). In code: when the path is "none", show the packs greyed with "Get the app to buy" and store-badge links from build variables, hide the "+" on the Jade pill, and drop the red error style.

### P-04 HIGH: the end of the tutorial stacks five interruptions, and the lesson bubble covers the buttons under it

- **Repro:** plain URL, finish the first raid, Return home, tap "Finish".
- **Seen:** the Daily chest dialog opened with "Lesson 1 of 18 · Teach me" lying over it. "Claim day 1" (28,787) and "Open today's chest (free)" (28,841) are under the bubble ("Teach me" at 73,846). `14-after-tutorial-modal1.jpg`. Seconds later the "Your age" dialog opened; the storage banner ("This browser may delete your village… Keep it safe / Not now"), the objective chip and the Keep-unlock chip were also up. `15-village-after-tutorial.jpg`. The same bubble covers "Start tier 1" in Trials (`26-trials.jpg`), the Codex list (`28-codex.jpg`) and the Store at 320 px.
- **Inferred:** the first reward of the game is hidden behind a teacher asking to teach 18 more lessons. This is where a player decides whether the game respects their time.
- **Source:** `src/presentation/ui/tutorial.ts:115-127` (`end.after` opens Daily), `:430` and `src/presentation/ui/styles.css:584` (`.tut-bubble.low` pinned to the bottom over any dialog), `src/main.ts:1003-1016` (banner after the tutorial), the age question in `hud.ts` (`askAge`).
- **Fix:** one thing at a time: a small queue (chest → age → banner → lessons) where each waits for the previous to close. Hide the lesson bubble while a dialog is open unless the lesson's own target is inside that dialog. Start lessons only after the chest is claimed. Call it "Tips" and do not show "1 of 18".

### P-05 HIGH: tutorial rings point at things that refuse the tap (RUN-2 and two more)

- **Seen, step 2:** after placing the Mint the ring sat on the building for 10 s, then on its Collect button for 18 s; three taps gave "Nothing to collect yet.". `03-tut-step2.jpg`.
- **Seen, step 5:** the ring moved to the Squad Courtyard card while the Keep upgrade and the Dojo held both Artisans: "All your Village Artisans are busy." twice.
- **Seen, step 6 (RUN-2):** the bubble now reads "Your Squad Courtyard is still being built: it is ready in 18s." The ring on Army opens a panel that says the Courtyard is being built. No ringed dead +1 any more; a 17 s wait with a ring on a button that leads nowhere remains. `06-tut-step6.jpg`. RUN-2 is improved, not closed.
- **Source:** `src/presentation/ui/tutorial.ts:50-57` (mint targets the Collect button without checking that anything can be collected), `:80-88` (army targets ignore free Artisans), `:90-96`.
- **Fix:** ring only what will accept a tap: Collect once at least 1 coin is stored (else text "Coins are being struck…" and a small progress ring on the Mint); the card only when `builderStatus(...).free > 0` (else "wait for an Artisan: N s"); no ring on Army while the Courtyard is at level 0. Better still, make the first Mint hold a few coins at once, order the steps so the Courtyard is placed first, and cut the first Courtyard build from 22 s to about 5 s (game-theory data).

### P-06 HIGH: battles are too small to enjoy on a portrait phone

- **Seen:** at 412x915 the enemy base covers roughly 370x200 px in the middle of the screen; the rest is sky and slate. Fifteen deployed Shinobi could not be told apart in the screenshot. `09-first-raid-scout.jpg`, `33-raid-20-shinobi.jpg`. Sending 20 warriors took 20 single taps and stopped at 15 because the ring was full ("D · full"), with no hint to use another ring.
- **Inferred:** the fit that keeps every Infiltration Point on screen costs the spectacle. This is the screen a shopper sees in store screenshots.
- **Source:** `src/presentation/render/cameraFrame.ts:81-90` (`OPENING_BELOW`, `battleOpening`, `actionShot`), `BattleScene.fitEntry`.
- **Fix:** after the first deployment, glide at once to the action shot (zoom on the squad and its target) and stay there until the player arms a card; make hold-to-deploy the default (a held finger streams warriors); when a ring fills, flash the nearest free ring. Draw warriors at a minimum on-screen size at low zoom.

### P-07 HIGH: the Store has nothing a new player wants

- **Seen (sandbox, adult):** Offers tab: "No special offers right now." `24-store-offers.jpg`. Jade packs are seven near-identical cards with rows of the same gem icon. `21-store.jpg`. The premium Season Scroll reads "≈ 0 Jade value · 0/30 tiers reachable · 13 days left" next to "The season ends in 12 days". `24-store-season-scroll.jpg`. The player starts with 500 Jade and the first Finish costs 1.
- **Inferred:** there is no first-purchase moment at all. The honest value line talks a new player out of the only subscription-like product.
- **Source:** `src/presentation/ui/economyUi.ts:494` (`pass.value`), `src/gameplay/sim/pass.ts:110-149` (`passPremiumValue`), `locales/en/ui.json:146`, offers in `src/gameplay/sim` (offer schedule).
- **Fix:** a one-time, non-random starter bundle shown inside the Store for adults after the first won raid (rules allow it: no pop-up for minors or unknown ages). For the Scroll: when reachable tiers are 0, show the full track's contents ("up to N Jade and the Indigo Tide look") rather than "0"; use one day count. Give packs distinct art (pouch, chest, vault) from the ART compartment. Review the 500 starting Jade with game theory.

### P-08 MEDIUM: the storage banner covers the battle controls

- **Seen:** during the second raid the banner "This browser may d… if you stay away for a week. Keep it safe / Not now" lay across the squad-order row and behind the troop cards. `33-raid-20-shinobi.jpg`. In the village it sat half under the lesson bubble.
- **Source:** `src/main.ts:97` (`showBanner`), `:1012-1016`.
- **Fix:** never show or keep a banner while `#battle-hud` is up; show it once in the village when nothing else is open, or move it into News with a badge.

### P-09 MEDIUM: the result screen offers six unexplained buttons

- **Seen:** "What if…", "Watch replay", "Refill in one tap", "Daily drill" (the green primary one), "Try", "Return home", plus a red "Warrior Mastery: +1 experience." line. `12-first-raid-result.jpg`. The Attack dialog with an empty camp says "No warriors ready yet." with "Daily drill", "Try", "Scout anyway" and no "Train warriors". `31-attack-empty-camp.jpg`.
- **Inferred:** after a first raid the one right action is "Return home" (or "Train again"); the primary colour is on a side mode.
- **Source:** `src/app.ts:321` (`nextActions`), result screen in `src/presentation/ui/battleHud.ts`.
- **Fix:** during the tutorial and the first few raids show one primary button (Return home, or Train and raid again) and fold the rest under "More". Rename "Try" to say what it tries. Give the empty-camp dialog a primary "Train warriors" that opens the Army panel.

### P-10 MEDIUM: menus are walls of text without pictures

- **Seen:** Events lists a 4-week calendar as text with "Nothing running right now" on top. `21-events.jpg`. Trials is a list of tier names. `26-trials.jpg`. The Codex shows locked heroes as text cards. `28-codex.jpg`. Settings holds about 3,200 characters; the Daily chest explains its rules in two paragraphs before the reward. Step 8 of the tutorial is a 55-word paragraph; step 9 is longer.
- **Fix:** an icon or portrait per event, tier and warrior (art already exists for buildings and badges); put the reward first and the rules behind an "i"; cut tutorial lines to one sentence each. Events should lead with the one running thing (today's contract) as a card with a Go button.

### P-11 MEDIUM: detached DOM grows with every battle screen

- **Seen (dev, `?debug`, forced GC):** DOM nodes held by the page went 693 → 1,175 → 1,634 → 2,093 after 3, 6 and 9 village↔scout switches; listeners 129 → 164 → 200 → 236; live DOM stayed at 424 elements; heap +0.2 MB per switch. The production run showed the same shape (808 → 2,471 nodes after 5 switches).
- **Inferred:** each battle HUD is kept alive after it leaves the page, by a listener or a subscription. Small per battle; it adds up in a long session on a 2 GB phone.
- **Source:** `src/presentation/ui/battleHud.ts:283` (`destroy`), `:233`; look for controller/bus subscriptions and `hud.ts` references to the last battle HUD.
- **Fix:** take a heap snapshot after three switches, follow the retainers of a detached `#battle-hud`, and release them in `destroy()`. Add a Playwright check that the node count is flat across five switches.

### P-12 MEDIUM: slow boot and slow taps on a weak device (emulation signal)

- **Seen (production build, 360x640 DPR 2):** HUD ready at 0.9 s unthrottled; 6.8 s with CPU 4x and 1.6 Mbps; 19.2 s with CPU 4x and 400 kbps. Transfer 745 KB, 22 requests; `index` 196 KB gzip, `phaser` 177 KB gzip. With CPU 4x: Build opened in 1.35 s, Store 0.87 s, Settings 1.6 s; the village drew 14-15 frames per second and the main thread had no idle time during 45 s of doing nothing (675 long tasks, 47 s in total).
- **Inferred:** the download is small enough. The cost is CPU: painting the village and software GL here. The numbers overstate a phone with a GPU, but an idle village that never rests is worth a device check.
- **Source:** `src/main.ts` (`prepareTextures`, idle throttle), `src/presentation/render/quality.ts`.
- **Fix:** measure on a real low-end Android (`npm run perf:lowend` is also emulation). If confirmed: stop the render loop entirely when the village is idle and nothing animates, and pre-render dialogs' static parts.

### P-13 LOW: small tap targets and details

- **Seen:** "Skip tutorial" is 85x27 px; top-bar pills are 32 px high; the Keep-unlock "×" is 32x32; Settings checkboxes are 22x22 (their labels may extend the hit area: not measured). The scout chip row is cut at the right edge (chip F at x 430 on a 412 screen, no scroll hint). The scout screen warns "Your shield has 23h 42m left: attacking ends it" and after the raid the pill still read 23h 42m. Side-rail buttons have no labels after first appearance (clock, lantern, star, flag). The battle log printed three stars for both a 0-star and a 1-star raid in text (styling may differ: not checked visually).
- **Fix:** give each a 44 px hit area (`::after`), fade the chip row's edge, and make the shield line true for practice targets.

### P-14 LOW: 30 rapid +1 taps queue 10 warriors "for the next army" without saying so

- **Seen:** 30 fast taps on +1 gave "Warriors: 20 training · 10 next army" and spent Provisions for 30. No duplicate or over-capacity bug.
- **Fix:** a one-time toast the first time a tap goes to the next army.

## What held up (seen)

- No console errors or page errors in any dev run. (The throttled production runs logged one CSP "inline script" error that the unthrottled run did not; it may come from the test's injected script. Not confirmed as a game fault.)
- Reload in mid-battle: "Your raid … was interrupted and has been played out: 1★, 50%. See the battle log."; loot and Honor banked, 9 of 20 warriors kept.
- Quit at the scout screen and reopen: back in the village at step 8.
- Offline: pill "Offline play", play continues. Back button closes the open dialog. Rotation in placement mode kept the ring and the canvas matched the screen.
- 320x568 and 844x390: nothing off screen, bottom bar fits. `40-first-frame-320.jpg`, `40-first-frame-land.jpg`.
- 45 panel opens: heap 12.8 → 14.8 MB, flat afterwards.
- Generated opponents are labelled ("Computer rival", "practice", "computer clan").

## Not tested

Real store purchases, the under-18 cap, online play, sound, real-device frame rate and heat,
languages other than English, the sandbox time-skip buttons (my selector did not find them), the
`?sandbox&preview` content.
