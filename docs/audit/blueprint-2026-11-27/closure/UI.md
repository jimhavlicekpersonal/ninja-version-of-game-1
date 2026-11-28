# UI lane closure (blueprint 2026-11-27)

Worktree branch `worktree-agent-a029ff96d0278a7e1`, based on `66874ab`. Every test named below failed on the code
before its fix and passes after, unless the notes say otherwise. Chromium runs are emulation on this machine, not
device results.

| ID | Status | Commit | Test | Notes and limits |
|---|---|---|---|---|
| RUN-1 | done | 8bc10fe3 | `tests/presentation/dom/battle-dialog-stacking.dom.test.ts`; `node tools/ui/surfaces.mjs --battle --sizes=360x640` | `#battle-hud .modal-backdrop` z-index 20. The surface tool now taps End battle and hit-tests both dialog buttons: without the fix it reported "Keep fighting" and "End battle" covered by `div.squad-group`; with it, it passes. English only, one run each. |
| X-2 | done | 27586c52 | `tests/presentation/dom/tutorial-timer.dom.test.ts` | `Tutorial.stop()`; `hud.dom.test.ts` stops every tutorial in `afterEach`; `tick()` returns when there is no document. The game never tears the HUD down, so no production call site needs `stop()`. The random CI failure itself cannot be reproduced on demand. |
| RUN-4 | done | 27586c52 | same file | In-flight guard on Skip: three taps, one question. |
| SOAK-1 | done | b6485680 | `tests/presentation/dom/store-buttons-leak.dom.test.ts` | The set is gone; the refresh queries `button[data-product]` on the page. The heap and listener counts were not measured again in Chromium. |
| SOAK-2 | done | f59c3d9d | `tests/backend/pwa/serviceWorker.test.ts`, `tests/backend/pwa/boot.test.ts` | The service worker falls back to the shell only for the game's own address. A stalled page that is not the game now waits for the network: the old test that expected the shell there was rewritten. On the second Retry, the offline copy is dropped only when the page is at a registration's scope root. Not run again against a production build. |
| SOAK-3 | done | 1bc32e2f | `tests/presentation/dom/update-notice.dom.test.ts` | `whenShown(#hud, …)` (new `ui/whenShown.ts`) holds the notice until the village HUD is shown again, and says it once. Only the wiring assertion failed before (the helper is new). Not run with a real second deploy. |
| RUN-3 | done | 3304d383 | `tests/presentation/ui/storage-notice.test.ts` | A new player gets the same sentence once at the start as a toast; the banner still comes after the tutorial. Not run in Chromium with IndexedDB removed. |
| RUN-2 | partial | 169648a9 | `tutorial-timer.dom.test.ts` (step 6) | Step 6 never rings a disabled +1. Not done: the "Courtyard ready in N" line (needs new text in 50 languages), the sim's contradicting "Build a Squad Courtyard" refusal (gameplay compartment), and the bubble covering the panel header (not measured again). |
| A11Y-1 | done | 06c0f381 | `tests/presentation/ui/contrast.test.ts` | Darker label bands on `.btn.primary`, `.btn.sky`, `.btn.danger` (which also failed), `.badge` and `.army-pill.full`; `--ink-soft` is now #525c68. The test reads styles.css (the 35-65 % band of each gradient), not rendered pages, and ignores text shadow. No contrast check was added to `tools/ui/surfaces.mjs`. |
| A11Y-3 | done | 591e2c52 | `tests/presentation/ui/forced-colors.test.ts` | One Chromium run with forced colours emulated: buttons got a 1 px solid border and the bar fill was painted. Not checked under a real Windows contrast theme. |
| A11Y-2 | partial | 8cdcf699 | `tests/locales/canvas-label.test.ts` | The canvas label no longer promises that every action has a button, in all 50 languages. The same last sentence was dropped from each translation mechanically, and each result was read. Keyboard selection of buildings, placement tiles and battle deploy are still not built (a feature). |
| LOC-2 | done | 47c0c875 | `tests/locales/edge-spaces.test.ts` | 36 Arabic edge spaces restored. `tools/i18n/lib.mjs` now fails a lost edge space. Exempt: Hans/Hant/Jpan, a leading comma, and a trailing Hebrew maqaf (the Hebrew, Hungarian, Malayalam, Tamil and Malay cases are correct as written). The finding's better fix (whole messages instead of glued fragments) was not done. |
| LOC-3 | done | fd897a57 | `tests/locales/digits.test.ts` | One rule: Western digits everywhere. 175 Bangla strings, plus 1 Gujarati and 1 Marathi, converted to 0-9. The checker fails any script's own digits. `docs/localization/BANGLA.md` updated. The Bangla store listing was not checked. |
| LOC-4 | done | fd897a57 | same file | `dateText` and `utcText` pin `numberingSystem: 'latn'`. |
| LOC-5 | done | 4f749f47 | `tests/locales/rtl-arrows.test.ts` | Four Urdu arrows flipped. The checker fails a → in right-to-left text. |
| LOC-7 | done | afcb01cf | `tests/locales/portuguese-terms.test.ts` | 7 Portuguese strings now say vila/aparelho; `locales/pt/TERMS.md` names both choices. The regenerated `public/pt` and `public/bn` pages and `locales/availability.json` hashes are in this commit (`tools/i18n/build.mjs`). |
| LOC-6 | done | 242117b1 | `tests/locales/minor-cap-usd.test.ts` | New parameter kind `usd` and `usdText` in `locales/runtime.ts`. On the device the amount goes through Intl USD for the language, and the "$" a translation wrote around the placeholder is dropped. Keys and all 49 translations are unchanged; the test covers every language. The server sends `limit` as a number (`docs/PROTOCOL.md` note); its English `message` is unchanged. The sim's refusal (`monetization.ts:160`) keeps its English source so its key stays stable, and is formatted the same way on the device. Not done: the "(US-dollar list price)" wording, which needs new text. An English device still shows "$100.00", because the device language "en" cannot tell Canada from the US. |
| NAT-5 (JS part) | done | 053ecc32 | `tests/presentation/ui/js-floor.test.ts` | `replaceAll` replaced with split/join. The CSS floor was left to the integrator, as asked. |
| LOC-1 | done | c6523905 | `tests/presentation/render/canvas-text-style.test.ts` | `canvasTextStyle` (render/fonts.ts) adds the script's tallest stacks to Phaser's test string and pads by 3 px; all five label sites use it. Chromium at 19 px: box 29 → 41 px for Malayalam (ink 32) and Kannada (ink 30), 47 px for Arabic; Latin unchanged. Not built: a per-language ink-versus-box test across every ready language. Other phones' fonts will differ. |

## Checks run

- `npx vitest run tests/presentation tests/locales tests/backend/pwa tests/architecture`: 121 of 122 files pass. The one failure is `tests/architecture/status.test.ts`, only because the test file count changed (`docs/STATUS.md` belongs to the integrator: run `npm run status`).
- `npx vitest run tests/backend/server/money-audit-2026-11-24.test.ts tests/backend/server/error-codes.test.ts tests/presentation/ui/pseudo-locale.test.ts tests/locales`: 37 files, 383 tests pass. The Postgres/Redis parts were not run.
- `npm run i18n:check`: all checked languages pass.
- `npx tsc --noEmit`: clean. `npm run typecheck:server`: clean.
- `npx eslint` on every changed .ts/.mjs/.js file: clean.
- Chromium (Playwright, dev server on port 5181): `node tools/ui/surfaces.mjs --url=http://localhost:5181/ --battle --sizes=360x640`, with and without the RUN-1 fix; a forced-colours emulation run; a canvas label measurement in ar/ml/kn/en.
- Not run: the full `npm test`, `npm run build`, the slow suite, real devices.
