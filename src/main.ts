import { termsGate, provideJadeValueSwitch } from './presentation/ui/complianceUi';
import { checkSignificantUpdate, significantUpdateBuild } from './backend/platform/ageRegulatory';
import { t as i18nText } from './presentation/ui/i18n';
import { listText as i18nList, fmtNumber, initLanguage, labelText as i18nLabel, t } from './presentation/ui/i18n';
import { RES_LABEL } from './presentation/ui/chips';
import { whenShown } from './presentation/ui/whenShown';
import { storageNoticePlan } from './presentation/ui/storageNotice';
import { RESOURCE_KINDS, type Cost } from './gameplay/sim/types';
import Phaser from 'phaser';
import './presentation/ui/styles.css';
import { Analytics, IdbEventStore, MemoryEventStore, type EventStore } from './backend/analytics/events';
import { CrashReporter, crashReportsAllowed, deployEnvironment } from './backend/analytics/crashReports';
import { httpStatsTransport, StatsSharing } from './backend/analytics/share';
import { armOf } from './backend/net/balanceBundle';
import { platformSignIn } from './backend/platform/auth';
import { GameController } from './gameplay/control/controller';
import { openGameDb, reconnected } from './backend/persist/idb';
import { IdbSaveStore, MemorySaveStore, SANDBOX_SAVE_KEY, SaveConflictError, type SaveStore } from './backend/persist/saveStore';
import { registerServiceWorker, updateWebApp } from './backend/pwa/register';
import { listenForAppLinks, parseGameLink } from './backend/platform/links';
import { loadedKeys, thumbnailBlobUrl, thumbnailDataUrl } from './presentation/render/thumbnail';
import { Keys, buildingTexture, buildingThumbKey, paintedBuildingBytes, prepareTextures, textureBytes, trimTextureCaches, villageTexture } from './presentation/render/assets';
import { loadInterfaceFonts } from './presentation/render/fonts';
import { loadArtManifest, queueArt } from './presentation/render/artManifest';
import { smoothArtTextures, webgl2Context } from './presentation/render/smoothing';
import { VillageScene, type VillageSceneInit } from './presentation/render/VillageScene';
import { BattleScene } from './presentation/render/BattleScene';
import { quality, renderScaleFor } from './presentation/render/quality';
import { reduceEffectsChoice } from './presentation/render/motion';
import { frames, limitFor, measureRefreshHz, pacing, setActiveLimit } from './presentation/render/frameRate';
import { App } from './app';
import { installWebBack } from './presentation/ui/webBack';
import { guardLoop, type GuardableLoop } from './presentation/render/frameGuard';
import { watchContext, type ContextEvents } from './presentation/render/contextLoss';
import { browserKeyValue, Connection, forgetChosenServer, resolveServerUrl, serverChoiceAllowed } from './backend/net/connection';
import { storedRefusedLog } from './backend/payments/refusedReceipts';
import { BalanceLoader } from './backend/net/balance';
import { EventScheduleLoader } from './backend/net/eventScheduleLoader';
import { fetchSharedReplay, GrowthClient } from './backend/net/growthClient';
import { parseShareCode, shareLink } from './backend/net/growth';
import { AchievementReporter, nativeAchievementPort } from './backend/platform/achievements';
import { lastRendererExit, nativeReviewRequest, rendererExitReport } from './backend/platform/native';
import { sharedReplayCard } from './presentation/ui/growthUi';
import { blockReviewThisSession, provideReviewHook } from './presentation/ui/reviewPrompt';
import { replayable } from './gameplay/sim/battle/battle';
import type { BattleRecord } from './gameplay/sim/battle/types';
import { messageText as messageTextOf, dateText as i18nDate } from './presentation/ui/i18n';
import { SIM_RULES } from './gameplay/sim/battle/battle';
import { LocalGroveSource, RemoteGroveSource, type GroveSource } from './backend/social/groveSource';
import { sound } from './presentation/audio/sound';
import { notifyPrefs, prefs } from './backend/platform/prefs';
import { WebReminders, type ReminderService } from './backend/platform/reminders';
import { NativeReminders, isNative, platform } from './backend/platform/native';
import { MockPaymentProvider, type PaymentProvider } from './backend/payments/provider';
import { StoreKitPaymentProvider, UnavailablePaymentProvider } from './backend/payments/storekit';
import { PlayBillingPaymentProvider } from './backend/payments/playBilling';
import { paddleCheckout, WebCheckoutPaymentProvider, type WebCheckoutServer } from './backend/payments/web';
import { pushDevice } from './backend/platform/push';
import { installSecureTokens } from './backend/platform/secureTokens';
import { choosePaymentProvider, isSandbox, paymentPath, previewAllowed } from './backend/payments/select';
import { planNotifications, upcomingReminders } from './gameplay/sim/reminders';
import { Tutorial } from './presentation/ui/tutorial';
import { provideUiArt } from './presentation/ui/feedback';
import { senseiPortrait } from './presentation/art/portraits';
import { chestSvg, revealChest } from './presentation/art/chest';
import { OffsetClock, SystemClock } from './gameplay/sim/clock';
import { defaultData } from './gameplay/sim/data';
import { withPreview } from './gameplay/sim/plannedContent';
import { Bus, type UiEvents } from './presentation/ui/bus';
import { Hud, statsExplainer } from './presentation/ui/hud';
import { acceptedRulesVersion, onCommunityRulesAccepted } from './presentation/ui/communityRules';
import { encodeExportCode, NewerSaveError, serialize, type SaveFile } from './gameplay/sim/save';

declare const __APP_VERSION__: string;
declare const __BUILD_ID__: string;
declare const __BUILD_TIME__: string;
/** public/legal-config.js `termsEffective`, read at build time (vite.config.ts); '' while the terms are a draft. */
declare const __TERMS_EFFECTIVE__: string;

const DEBUG_OFFSET_KEY = 'tk.debugTimeOffsetMs';

/** The inline start-up guard from index.html (src/backend/pwa/boot.js). */
const bootGuard = (window as unknown as { __tkBoot?: { done(): void; stop(): void; progress?(text?: string): void } }).__tkBoot;
// Every module loaded: from here on boot() reports its own errors (the guard keeps its timer).
(window as unknown as { __tkStarted?: boolean }).__tkStarted = true;

/** The splash's status line (start-up progress). */
function bootStatus(text: string): void {
  const el = document.querySelector<HTMLElement>('#boot .boot-status');
  if (el) el.textContent = text;
  // Each step is progress: the boot guard's "taking a long time" clock starts again (report section 5 step 3).
  bootGuard?.progress?.(text);
}

/**
 * A banner across the top of the screen for things that stay true for the whole session
 * (the browser can't save; the browser may delete the save). Toasts disappear unseen.
 */
function showBanner(id: string, text: string, actions: { label: string; onClick: (close: () => void) => void }[] = []): () => void {
  document.getElementById(id)?.remove();
  const el = document.createElement('div');
  el.id = id;
  el.className = 'tk-banner';
  el.setAttribute('role', 'status');
  const p = document.createElement('span');
  p.textContent = text;
  el.append(p);
  const close = () => el.remove();
  for (const a of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a.label;
    b.addEventListener('click', () => a.onClick(close));
    el.append(b);
  }
  document.body.append(el);
  return close;
}

/**
 * The game's stylesheet has arrived (device F7: it no longer blocks the first paint, see
 * vite.config.ts `nonBlockingStyles`). The splash waits for it before fading, so the HUD is never
 * seen unstyled; after `timeoutMs` it goes anyway.
 */
function stylesReady(timeoutMs = 20_000): Promise<void> {
  const pending = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].filter((l) => !l.sheet);
  if (!pending.length) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let left = pending.length;
    const one = () => {
      if (--left <= 0) resolve();
    };
    for (const l of pending) {
      l.addEventListener('load', one, { once: true });
      l.addEventListener('error', one, { once: true });
    }
    setTimeout(resolve, timeoutMs);
  });
}

/** The save store this boot opened, for the error screen's "Copy save code". */
let bootStore: SaveStore | null = null;

/** The testing tool's time skip, kept in localStorage so a reload keeps it. */
function createDebugTime() {
  let offset = 0;
  try {
    offset = Number(localStorage.getItem(DEBUG_OFFSET_KEY)) || 0;
  } catch {
    offset = 0;
  }
  return {
    offsetMs: () => offset,
    skip(ms: number) {
      offset += ms;
      try {
        localStorage.setItem(DEBUG_OFFSET_KEY, String(offset));
      } catch {
        /* storage blocked: the skip lasts until reload */
      }
    },
  };
}

function platformName(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Windows/.test(ua)) return 'windows';
  if (/Mac/.test(ua)) return 'mac';
  return 'other';
}


/**
 * Why the server refused a raid report, as a sentence in the player's language (remnant audit
 * 2026-11-06: the toast showed the code, e.g. "account_deleted"); empty for a code with no words yet.
 */
function rejectedWhy(code: string | undefined, at?: number): string {
  // Beast Mode SAV-11: a raid that became practice because its report came too late says when it was and the limit.
  if (code === 'expired' && typeof at === 'number' && Number.isFinite(at)) return ` ${t('raid.rejected.expiredAt', { date: i18nDate(at) })}`;
  const known = ['expired', 'defender_protected', 'no_warriors', 'account_deleted', 'conflict', 'version_mismatch', 'banned'];
  return code && known.includes(code) ? ` ${t(`raid.rejected.${code}`)}` : '';
}
async function openStorage(sandbox: boolean, timeoutMs?: number): Promise<{ store: SaveStore; events: EventStore; db: IDBDatabase | null; failure: StorageFailure | null }> {
  try {
    // Gives up after 5 s (some iOS versions never answer): the game then runs on memory with a banner.
    const db = await openGameDb(timeoutMs);
    // Security audit 2026-11-20 (F1): the sandbox's events (test purchases, skipped clocks) stay in memory, so the
    // real game's shared statistics never upload them.
    const events = sandbox ? new MemoryEventStore() : new IdbEventStore(db);
    if (!sandbox) void (events as IdbEventStore).prune().catch(() => undefined);
    // The testing sandbox has its own village: time skips and test purchases never touch the real one.
    return { store: new IdbSaveStore(db, sandbox ? SANDBOX_SAVE_KEY : undefined), events, db, failure: null };
  } catch (e) {
    console.warn(i18nText("ui.falling_back_to_in_memory_storage_f1f5b7fd50"), e);
    // Beast Mode SAV-01: no IndexedDB at all (private mode, an old browser) is not the same as one that failed.
    const failure: StorageFailure = typeof indexedDB === 'undefined' || /not available/i.test((e as Error)?.message ?? '') ? 'unavailable' : 'failed';
    return { store: new MemorySaveStore(), events: new MemoryEventStore(), db: null, failure };
  }
}

type StorageFailure = 'unavailable' | 'failed';

/** Beast Mode STB-03: the map stopped drawing after repeated errors; the village is saved; reload. */
function showFrameFailure(titleKey: 'frame.failed.title' | 'frame.graphicsLost' = 'frame.failed.title'): void {
  if (document.querySelector('.tk-frame-failed')) return;
  const card = document.createElement('div');
  card.className = 'tk-frame-failed';
  card.setAttribute('role', 'alertdialog');
  card.setAttribute('aria-modal', 'true');
  card.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(15,20,30,.72);padding:16px';
  const box = document.createElement('div');
  box.style.cssText = 'max-width:420px;background:#fffaf0;color:#26303d;border-radius:16px;padding:18px 20px;font:16px/1.4 system-ui,sans-serif';
  const h = document.createElement('h2');
  h.style.cssText = 'margin:0 0 8px;font-size:1.15rem';
  h.textContent = t(titleKey);
  const p = document.createElement('p');
  p.style.cssText = 'margin:0 0 14px';
  p.textContent = t('frame.failed.body');
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = i18nText("ui.reload_bdc090ec61");
  b.style.cssText = 'min-height:44px;padding:8px 14px;border-radius:12px;border:0;font:inherit;font-weight:700;background:#2f6f4f;color:#fff';
  b.addEventListener('click', () => location.reload());
  box.append(h, p, b);
  card.append(box);
  document.body.append(card);
  b.focus();
}

/** Beast Mode SAV-01: this device has played before (any of the game's own local keys), so a save is expected. */
function returningPlayer(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? '';
      if (k.startsWith('tk.') && k !== 'tk.lang' && k !== 'tk.quality') return true;
    }
  } catch {
    /* storage blocked: nothing to go on */
  }
  return false;
}

/**
 * Beast Mode SAV-01: the save could not be opened on a device that has one. Never start a throwaway village on
 * its own (it went online, could be moved to the server and later replace the real village): the player tries
 * again (a longer wait each time) or knowingly plays a temporary village that stays offline and unsaved.
 */
function askAfterOpenFailure(): Promise<'retry' | 'temporary'> {
  return new Promise((resolve) => {
    const card = document.createElement('div');
    card.className = 'tk-open-failed';
    card.setAttribute('role', 'alertdialog');
    card.setAttribute('aria-modal', 'true');
    card.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(15,20,30,.72);padding:16px';
    const box = document.createElement('div');
    box.style.cssText = 'max-width:420px;background:#fffaf0;color:#26303d;border-radius:16px;padding:18px 20px;font:16px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)';
    const h = document.createElement('h2');
    h.style.cssText = 'margin:0 0 8px;font-size:1.15rem';
    h.textContent = t('save.openFailed.title');
    const p = document.createElement('p');
    p.style.cssText = 'margin:0 0 14px';
    p.textContent = t('save.openFailed.body');
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end';
    const button = (label: string, primary: boolean, then: 'retry' | 'temporary') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = `min-height:44px;padding:8px 14px;border-radius:12px;border:0;font:inherit;font-weight:700;${primary ? 'background:#2f6f4f;color:#fff' : 'background:#e7ddc8;color:#26303d'}`;
      b.addEventListener('click', () => {
        card.remove();
        resolve(then);
      });
      return b;
    };
    row.append(button(t('save.openFailed.temporary'), false, 'temporary'), button(i18nText("ui.retry_942087cc2d"), true, 'retry'));
    box.append(h, p, row);
    card.append(box);
    document.body.append(card);
    (row.lastElementChild as HTMLButtonElement).focus();
  });
}

/**
 * Ask the browser not to evict the save (client re-audit item 7). Safari deletes a site's storage
 * after 7 days without a visit unless the game is on the Home Screen, and `persist()` is often
 * refused there. Returns false when the save may be evicted.
 */
async function storageKept(): Promise<boolean> {
  const s = navigator.storage;
  if (!s?.persisted) return true; // nothing to ask: assume the browser's normal rules
  try {
    if (await s.persisted()) return true;
    return Boolean(await s.persist?.());
  } catch {
    return true;
  }
}

const PERSIST_PROMPT_KEY = 'tk.persistPromptUntil';
const WEEK_MS = 7 * 24 * 3600_000;

function persistPromptDue(): boolean {
  try {
    return Date.now() >= Number(localStorage.getItem(PERSIST_PROMPT_KEY) || 0);
  } catch {
    return true;
  }
}

function snoozePersistPrompt(): void {
  try {
    localStorage.setItem(PERSIST_PROMPT_KEY, String(Date.now() + WEEK_MS));
  } catch {
    /* storage blocked: asked again next start */
  }
}

/** Set up first thing in boot(), so a failed start is reported too. */
let crashReporter: CrashReporter | null = null;

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  // Testing tools (time skips, instant test purchases) exist only in the
  // testing sandbox: ?sandbox (or ?debug) in the address. The sandbox has its
  // own save and never goes online, so neither its clock nor its free
  // purchases can reach a real village or a shared economy.
  // Money audit M-06 (C-08): only a dev build or a VITE_ALLOW_SANDBOX=1 build honours ?sandbox / ?debug.
  const sandbox = isSandbox(location.search, { dev: import.meta.env.DEV, allowSandbox: import.meta.env.VITE_ALLOW_SANDBOX === '1' });
  // Crash reports (VITE_SENTRY_DSN builds only; Settings can switch them off; never from the sandbox).
  // Compliance switches 2026-11-14 (C04): set once the village is loaded (below).
  let crashBand: () => string | null = () => null;
  // Beast Mode STB-05: what the game was doing when a report is made (set once the game exists).
  let crashContext: () => Record<string, string> = () => ({});
  crashReporter = new CrashReporter({
    context: () => crashContext(),
    dsn: sandbox ? undefined : (import.meta.env.VITE_SENTRY_DSN as string | undefined),
    // Beast Mode STB-02: a release per build and the platform as its dist (source maps are uploaded per both).
    release: `kagemura@${__APP_VERSION__}+${__BUILD_ID__}`,
    dist: isNative() ? platform() : 'web',
    environment: deployEnvironment(import.meta.env.VITE_DEPLOY_ENV as string | undefined, import.meta.env.DEV),
    enabled: () => crashReportsAllowed(prefs.get('crashReports'), crashBand()),
    tags: { device: platformName(), platform: isNative() ? platform() : 'web' },
  });
  crashReporter.install();
  // Beast Mode OPS-03 / STB-04: Android rebuilt the app after the WebView renderer died (recorded natively): report
  // it once, if the player allows crash reports.
  const rendererExit = lastRendererExit();
  void rendererExit.then((exit) => {
    if (!exit) return;
    console.warn('The WebView renderer stopped and the app was rebuilt', exit);
    const r = rendererExitReport(exit);
    blockReviewThisSession('crash');
    crashReporter?.report(r.error, r.tags);
  });
  const debugTime = sandbox ? createDebugTime() : { offsetMs: () => 0, skip: () => undefined };
  const clock = new OffsetClock(new SystemClock(), debugTime.offsetMs);
  // Report section 5 step 9: the player's language (stored choice, else the device's), before any game text shows.
  await initLanguage();
  // Device F17: the interface fonts load while storage opens and the village starts, instead of
  // a 1.5 s wait of their own just before the map is created (canvas text drawn before they
  // arrive keeps the fallback font, so the map still waits for them a little, see below).
  const fontsLoading = loadInterfaceFonts(3000);
  bootStatus(i18nText("ui.opening_your_village_985a7b5b5b"));
  let [{ store, events, db, failure }] = await Promise.all([openStorage(sandbox), loadArtManifest()]);
  // Beast Mode SAV-01: a returning player whose save failed to open chooses: try again (20 s, then 40 s, …) or a
  // temporary village. A genuinely new player without IndexedDB plays on memory as before.
  for (let wait = 20_000; failure === 'failed' && !sandbox && returningPlayer(); wait = Math.min(wait * 2, 120_000)) {
    if ((await askAfterOpenFailure()) === 'temporary') break;
    bootStatus(i18nText("ui.opening_your_village_985a7b5b5b"));
    ({ store, events, db, failure } = await openStorage(sandbox, wait));
  }
  bootStore = store;
  const analytics = new Analytics(events, clock);
  // Payments: StoreKit on iPhone; Google Play Billing on Android only in builds made with
  // VITE_PLAY_BILLING=1; none on the public web build; the instant mock store only in the
  // sandbox (clearly labelled there).
  const path = paymentPath(platform(), sandbox, import.meta.env.VITE_PLAY_BILLING === '1');
  const storeKit = path === 'storekit' ? new StoreKitPaymentProvider() : null;
  const play = path === 'play' ? new PlayBillingPaymentProvider() : null;
  // Owner decision D-B: the web build sells through Paddle's checkout, always checked by the server. The
  // connection exists only after the village loads; until then (and offline) nothing can be bought.
  let webServer: () => WebCheckoutServer | null = () => null;
  const payments: PaymentProvider = choosePaymentProvider(path, {
    storekit: () => storeKit!,
    play: () => play!,
    web: () => new WebCheckoutPaymentProvider(() => webServer(), paddleCheckout(), browserKeyValue, () => Date.now(), () => document.documentElement.lang || undefined),
    mock: () => new MockPaymentProvider(() => clock.now()),
    unavailable: () => new UnavailablePaymentProvider(),
  });
  // Online play: the server chosen in Settings, else the one built into this version (VITE_SERVER_URL).
  const builtInUrl = (import.meta.env.VITE_SERVER_URL as string | undefined) || '';
  // With a server, real players raid this village instead of bots (never in the sandbox).
  // Beast Mode SEC-03: only dev builds (and VITE_ALLOW_SERVER_CHOICE=1 test builds) may use a typed server address.
  const allowServerChoice = serverChoiceAllowed({ dev: import.meta.env.DEV, flag: import.meta.env.VITE_ALLOW_SERVER_CHOICE as string | undefined });
  if (!allowServerChoice) forgetChosenServer(browserKeyValue);
  // SAV-01: a temporary village (the save failed to open) stays offline, so it can never reach the server.
  const serverUrl = sandbox || failure === 'failed' ? '' : resolveServerUrl(browserKeyValue, builtInUrl, allowServerChoice);
  // Balance bundles (roadmap step 76): the operators' signed number changes from the last session, applied
  // before the village loads (never mid-session, never in the sandbox, never without the public key).
  // Experiment arms (report section 5 step 5) are picked by the statistics id: only players who share are in one.
  const balance = sandbox ? null : new BalanceLoader(browserKeyValue, defaultData, SIM_RULES, (import.meta.env.VITE_BALANCE_PUBLIC_KEY as string | undefined) ?? '', () => StatsSharing.installIdIn(browserKeyValue));
  await balance?.applyCached();
  // Growth batch 2026-11-14 (G10): the event timing the server sent last time (it plays the same), else built-in.
  const eventSchedule = sandbox ? null : new EventScheduleLoader(browserKeyValue, defaultData);
  eventSchedule?.applyCached();
  // Content batch 2026-11-14: `?sandbox&preview` (or `?debug&preview`) adds the designed but non-live buildings,
  // heroes, Hero Hall and Warrior Mastery for playtesting (sim/plannedContent.ts). Only in the sandbox, which has
  // its own save and never goes online. Third verification fixes 2026-11-14: only in a dev build, or `?debug&preview`
  // in a build with VITE_ALLOW_PREVIEW=1 (never set by the deploy workflow), so the public build always plays the shipped data.
  const gameData = previewAllowed(location.search, { dev: import.meta.env.DEV, allowPreview: import.meta.env.VITE_ALLOW_PREVIEW === '1', allowSandbox: import.meta.env.VITE_ALLOW_SANDBOX === '1' }) ? withPreview(defaultData) : defaultData;
  const { controller, offline, isNew, loadError, kept, restoredFrom } = await GameController.start({ clock, store, analytics, data: gameData, payments, botRaids: !serverUrl, sandbox });
  // Money audit M-29 (C-06): paid receipts the server refused for good are kept on this device (not retried at every start).
  controller.refusedReceipts = storedRefusedLog(browserKeyValue);
  // "Update Kagemura" (roadmap step 75) opens the store listing in the apps; the web build reloads.
  const env = import.meta.env as Record<string, string | undefined>;
  const updateUrl = isNative() ? (platform() === 'ios' ? env.VITE_APP_STORE_URL : platform() === 'android' ? env.VITE_PLAY_STORE_URL : undefined) : undefined;
  // Beast Mode OPS-03: the last renderer exit as an opt-in statistic too (the crash report above needs its own opt-in).
  void rendererExit.then((exit) => exit && controller.noteRendererExit(exit.count, exit.didCrash));
  // Beast Mode SEC-11: iOS keeps sign-in tokens in the Keychain (this device only), read once before the connection.
  if (isNative() && platform() === 'ios') await installSecureTokens().catch(() => false);
  const connection = new Connection({ game: controller, builtInUrl, offline: sandbox || failure === 'failed', allowServerChoice, build: `${__APP_VERSION__}+${isNative() ? platform() : 'web'}`, keepVillageOnServer: store.persistent, updateUrl, rulesAccepted: acceptedRulesVersion, ...(balance ? { balance, dataVersion: () => balance.dataVersion() } : {}), ...(eventSchedule ? { events: eventSchedule } : {}) });
  webServer = () => connection.webCheckout();
  onCommunityRulesAccepted(() => void connection.acceptRules());
  const growth = new GrowthClient(connection);
  const statsTz = (import.meta.env.VITE_STATS_TZ as string | undefined) === '1';
  // Growth batch 2026-11-14: platform achievements (G31; no-op without the native plugin) and the store review sheet (G26).
  if (!sandbox) {
    const reporter = new AchievementReporter(nativeAchievementPort(), browserKeyValue);
    let seen = '';
    const report = () => {
      const now = JSON.stringify(controller.state.achievements);
      if (now === seen) return;
      seen = now;
      void reporter.sync(controller.state.achievements);
    };
    report();
    controller.subscribe(report);
    provideReviewHook(nativeReviewRequest());
    // Beast Mode OPS-14: never ask for a review in a session where the game crashed or the server refused it.
    window.addEventListener('error', () => blockReviewThisSession('crash'));
    window.addEventListener('unhandledrejection', () => blockReviewThisSession('crash'));
    connection.subscribe(() => {
      if (connection.status === 'suspended' || connection.status === 'incompatible') blockReviewThisSession('server');
    });
  }
  // Report section 5 step 8 (growth 9): task days roll at the player's own midnight (the sim allows a change once a week).
  {
    const minutes = -new Date().getTimezoneOffset();
    if (controller.state.localTime?.offsetMinutes !== minutes) controller.dispatch({ type: 'setLocalTime', minutes });
  }
  const groveSource: GroveSource = connection.enabled ? new RemoteGroveSource(controller, connection) : new LocalGroveSource(controller);
  // Shared play statistics (report section 5 step 5): adults only, off until they say yes, never in the sandbox.
  const stats = sandbox || !connection.enabled
    ? null
    : new StatsSharing({
        kv: browserKeyValue,
        transport: httpStatsTransport(connection.url),
        build: `${__APP_VERSION__}+${isNative() ? platform() : 'web'}`,
        ageBand: () => connection.ageBand,
        arm: () => armOf(balance?.applied ?? null),
        serverReady: () => Boolean(connection.server?.features.includes('stats')),
        // Growth batch 2026-11-14: the UTC offset for local-day statistics, once the privacy page lists it (owner).
        sendTz: statsTz,
        backlog: (n) => analytics.recent(n),
      });
  if (stats) {
    analytics.onLog((e) => stats.hear(e));
    stats.start();
  }
  // Store receipts go to the server when it checks them (roadmap Phase 4).
  controller.purchaseVerifier = () => (payments.store ? connection.purchaseVerifier(payments.store) : null);
  // Purchases approved later (Ask to Buy, pending payments), and paid ones not yet delivered.
  // MONEY-01: like recoverPurchases, only once the server answered (or with no server): before the first hello the
  // receipt stays unfinished, and the reconnection's recoverPurchases delivers it.
  const deliverLater = (receipt: Parameters<GameController['deliverReceipt']>[0]) => {
    if (connection.enabled && !connection.online) return;
    void controller.deliverReceipt(receipt).then((r) => {
      if (r.ok) hud?.toast(i18nText("ui.your_purchase_has_been_delivered_ae90965955"), 'success');
    });
  };
  if (storeKit) void storeKit.listen(deliverLater);
  if (play) void play.listen(deliverLater);
  // Paid purchases not delivered yet are retried on every reconnection (not only the first one
  // after start), and again with a bounded backoff while some are still waiting (GLOBAL-013).
  // Each one is delivered once: the village records its store transaction id.
  let wasOnline = false;
  let recoverTimer: ReturnType<typeof setTimeout> | undefined;
  let recoverTry = 0;
  let recovering = false;
  const recoverPurchases = () => {
    clearTimeout(recoverTimer);
    if (recovering) return;
    recovering = true;
    void controller
      .deliverUnfinishedReport()
      .then(({ delivered, left }) => {
        if (delivered) hud?.toast(i18nText('common.purchasesRecovered', {n: delivered}), 'success');
        if (left > 0 && (connection.online || !connection.enabled)) recoverTimer = setTimeout(recoverPurchases, Math.min(15_000 * 2 ** recoverTry++, 15 * 60_000));
        else recoverTry = 0;
      })
      // Refunds and reversed refunds the server knows of (remnant audit 2026-11-06).
      .then(() => controller.settleRefunds(connection.serverVillage))
      .then(({ revoked, reinstated }) => {
        if (revoked) hud?.toast(t('purchase.refunded', { n: revoked }), 'info');
        if (reinstated) hud?.toast(t('purchase.reinstated', { n: reinstated }), 'success');
      })
      .catch((e) => console.warn('Could not settle refunds', e))
      .finally(() => (recovering = false));
  };
  // Things the player must hear about once: a queue this device could not store (GLOBAL-010),
  // and what the server held back when the village moved (GLOBAL-002).
  let toldStorage = false;
  connection.subscribe(() => {
    if (connection.storageProblem && !toldStorage) {
      toldStorage = true;
      hud?.toast(i18nText("ui.this_device_could_not_store_your_lates_8c473f9787"), 'error');
    } else if (!connection.storageProblem) toldStorage = false;
    const held = connection.village?.importHeld;
    if (held) {
      connection.village!.importHeld = null;
      const parts = i18nList([held.jade ? i18nText("ui.jade_9ff8af5a0c", { arg1: fmtNumber(held.jade) }) : '', held.premium ? i18nText("ui.the_premium_season_scroll_6a112fd87e") : ''].filter(Boolean));
      if (parts) hud?.toast(i18nText("ui.your_village_is_on_the_server_now_coul_42714aac00", { arg1: parts }), 'info');
    }
  });
  // The one-time question about play statistics: once online (the age is known by then), not in a battle.
  let statsAsked = false;
  const askStats = () => {
    if (!stats?.shouldAsk || !connection.online) return;
    let battle: boolean;
    try {
      battle = Boolean(app?.inBattle);
    } catch {
      battle = true; // the scenes are not set up yet: ask a little later
    }
    if (battle) return void setTimeout(askStats, 60_000);
    const answer = (on: boolean) => {
      void stats.set(on);
      hud?.toast(on ? i18nText("ui.thank_you_you_can_turn_this_off_in_set_b65491280f") : i18nText("ui.nothing_is_shared_you_can_change_this__a91160e994"), 'info');
    };
    showBanner('tk-banner-stats', i18nText("ui.help_improve_kagemura_share_play_stati_d5a5c00a9e"), [
      { label: i18nText("ui.share_29887a5ff9"), onClick: (close) => { close(); answer(true); } },
      { label: i18nText("ui.no_thanks_49780701dc"), onClick: (close) => { close(); answer(false); } },
      {
        label: i18nText("ui.what_is_shared_742745a508"),
        onClick: (close) => {
          close();
          void hud?.confirm(i18nText("ui.share_play_statistics_551c0c9c62"), statsTz ? `${statsExplainer()} ${t('stats.tzNote')}` : statsExplainer(), i18nText("ui.share_29887a5ff9"), false, i18nText("ui.no_thanks_49780701dc")).then(answer);
        },
      },
    ]);
  };
  connection.subscribe(() => {
    if (statsAsked || !stats?.shouldAsk || !connection.online) return;
    statsAsked = true;
    setTimeout(askStats, 20_000);
  });
  connection.subscribe(() => {
    const on = connection.online;
    if (on && !wasOnline) {
      recoverTry = 0;
      recoverPurchases();
      void syncPush();
    }
    wasOnline = on;
  });
  // Coming back to the app: approvals and payments may have finished in the meantime.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (connection.online || !connection.enabled)) recoverPurchases();
  });
  // Server push (step 40): the types switched on in Settings, only while notifications are on.
  const syncPush = () =>
    connection
      .syncPush(prefs.get('reminders') ? [...notifyPrefs.enabledSet(controller.data.notifications.types)] : [], new Date().getTimezoneOffset(), pushDevice)
      .catch((e) => console.warn(i18nText("ui.push_registration_failed_9a9f4cdbb5"), e));
  analytics.log('session_start', { isNew, awayMs: offline?.awayMs ?? 0, platform: platformName(), standalone: matchMedia('(display-mode: standalone)').matches });

  await Promise.race([fontsLoading, new Promise<void>((r) => setTimeout(r, 500))]);
  const host = document.getElementById('game')!;
  // Draw at the screen's real density (iPhone 3x, Pixel 7 2.6x) so lines and text are smooth, not upscaled;
  // low quality (cheap phones, ?quality=low, Settings) stops at 2x and 30 FPS (render/quality.ts).
  // Beast Mode UX-04: the player's "Reduce screen shake and flashes" also calms the HUD's CSS animations.
  document.documentElement.classList.toggle('calm', reduceEffectsChoice());
  const q = quality();
  const renderScale = renderScaleFor(q);
  const size = () => ({ w: Math.max(1, host.clientWidth), h: Math.max(1, host.clientHeight) });
  const { w, h } = size();
  const bus = new Bus<UiEvents>();
  // Art polish (render/smoothing.ts): on WebGL2 every image texture gets mipmaps, so art the camera shrinks stays
  // smooth instead of stair-stepped; without WebGL2 (or with ?gl=1) Phaser picks its renderer as before.
  const glCanvas = document.createElement('canvas');
  const gl2 = webgl2Context(glCanvas, { antialias: true, powerPreference: q.powerPreference });
  const game = new Phaser.Game({
    type: gl2 ? Phaser.WEBGL : Phaser.AUTO,
    // Phaser's types name only a 2D context here; its WebGL renderer takes this one as it is.
    ...(gl2 ? { canvas: glCanvas, context: gl2 as unknown as CanvasRenderingContext2D } : {}),
    parent: host,
    backgroundColor: '#1d2537',
    banner: false,
    disableContextMenu: true,
    scale: { mode: Phaser.Scale.NONE, width: w * renderScale, height: h * renderScale, zoom: 1 / renderScale },
    render: { antialias: true, powerPreference: q.powerPreference },
    input: { activePointers: 3, mouse: { preventDefaultWheel: true } },
    // The limit sits just above 30 so a 60/90/120 Hz display reliably steps every 2nd/3rd/4th frame.
    // High has no real limit (1000), but a limit makes Phaser use its limiting step, so the idle
    // throttle below can lower the rate at run time without restarting the loop.
    fps: q.fps < 60 ? { target: q.fps, limit: q.fps + 1 } : { target: 60, limit: 1000 },
  });
  smoothArtTextures(game);
  // The map is drawn on a canvas: name it for screen readers (client re-audit item 15).
  game.canvas?.setAttribute('role', 'img');
  game.canvas?.setAttribute('aria-label', i18nText("ui.village_map_drag_to_look_around_pinch__2599974c91"));
  const init: VillageSceneInit = { controller, bus, renderScale };
  // Start-up (client re-audit item 3): a small first scene loads any real art, then paints the
  // generated textures in short slices (the splash shows progress and the page keeps answering),
  // then starts the village. The splash stays until the village's first frame is on screen.
  const gd = controller.data;
  let resolveFirstFrame: () => void = () => undefined;
  const firstFrame = new Promise<void>((resolve) => (resolveFirstFrame = resolve));
  class PrepareScene extends Phaser.Scene {
    constructor() {
      super('prepare');
    }
    preload(): void {
      bootStatus(i18nText("ui.unpacking_the_scrolls_6dcf82d807"));
      queueArt(this);
    }
    create(): void {
      bootStatus(i18nText("ui.painting_the_village_5cb74eddf7"));
      // No frames while painting: on a slow phone each frame between slices would cost as much as a slice.
      game.loop.sleep();
      const st = controller.state;
      void prepareTextures(this, gd, st.buildings, st.cosmetics.hallSkin, (f) => bootStatus(i18nText("ui.painting_the_village_6de68dbf99", { arg1: Math.round(f * 100) })))
        .catch((e) => console.warn(i18nText("ui.texture_preparation_failed_the_scenes__e13e4bce87"), e))
        .then(() => {
          bootStatus(i18nText("ui.lighting_the_lanterns_bc821aedf0"));
          game.loop.wake();
          const village = this.scene.get('village');
          village.events.once(Phaser.Scenes.Events.CREATE, () => game.events.once(Phaser.Core.Events.POST_RENDER, () => resolveFirstFrame()));
          this.scene.start('village', init);
        });
    }
  }
  game.scene.add('village', VillageScene, false);
  game.scene.add('battle', BattleScene, false);
  game.scene.add('prepare', PrepareScene, true);

  const onResize = () => {
    const s = size();
    game.scale.resize(s.w * renderScale, s.h * renderScale);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));

  const thumbs = new Map<string, string>();
  // Only real images are remembered: a texture that isn't ready yet is asked for again next time.
  // Thumbnail-sized (device F11): the full texture's PNG was 100-300 KB per building.
  const thumbOf = (key: string): string | null => {
    const known = thumbs.get(key);
    if (known) return known;
    const url = thumbnailDataUrl(game.textures, key);
    if (url) thumbs.set(key, url);
    return url || null;
  };
  // Release audit 2026-12-06 STB-07: after the first frame, the thumbnails of loaded art are made ahead, one per idle
  // moment, with `toBlob` (the PNG encode leaves the main thread); a menu opened sooner falls back to `toDataURL`.
  const warmThumbs = (keys: string[]) => {
    const next = () => {
      const key = keys.shift();
      if (!key) return;
      if (thumbs.has(key)) return idle(next);
      void thumbnailBlobUrl(game.textures, key).then((url) => {
        if (url && !thumbs.has(key)) thumbs.set(key, url);
        else if (url) URL.revokeObjectURL(url);
        idle(next);
      });
    };
    const idle = (fn: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 50));
    idle(next);
  };
  let app: App | null = null;
  let tutorial: Tutorial | null = null;
  // Beast Mode STB-03: one throw in a scene's update or render no longer freezes the map for good: it is reported
  // (when the player allowed crash reports) and the loop restarts; repeated throws save and offer a reload.
  // Installed once the loop runs: Phaser's TimeStep.start sets its own callback when the game starts.
  const installGuard = () => guardLoop(game.loop as unknown as GuardableLoop, {
    onError: (e, count) => {
      console.error('Frame error', e);
      blockReviewThisSession('crash');
      crashReporter?.report(e, { kind: 'frame', scene: game.scene.getScenes(true).map((s) => s.scene.key).join(',') || 'none', battle: String(app?.inBattle ?? false), count: String(count) });
    },
    onFatal: () => {
      crashReporter?.endSession('crashed');
      app?.flushBattle();
      void controller.save().finally(() => showFrameFailure());
    },
  });
  // Beast Mode STB-05: the report context (types and states only, never names, ids or chat).
  let lastCommand = 'none';
  controller.onCommand((cmd) => (lastCommand = cmd.type));
  crashContext = () => ({
    scene: game.scene.getScenes(true).map((x) => x.scene.key).join(',') || 'none',
    battle: String(app?.inBattle ?? false),
    quality: quality().profile,
    renderer: game.renderer?.type === Phaser.CANVAS ? 'canvas' : 'webgl',
    lastCommand,
    online: connection.status,
  });
  // READY comes before TimeStep.start; the first step comes after it (from the next frame on, the guard runs).
  game.events.once(Phaser.Core.Events.STEP, () => {
    installGuard();
    // Beast Mode STB-06: a WebGL context that stays lost for 8 s of visible time: save and offer a reload.
    if (game.renderer.type !== Phaser.CANVAS) {
      watchContext(game.renderer as unknown as ContextEvents, {
        onLost: () => {
          blockReviewThisSession('crash');
          crashReporter?.report(new Error('webgl_context_lost'), { kind: 'webgl' });
          controller.noteGraphicsLost(false);
          trimTextureCaches(game.textures);
        },
        onRestored: () => console.info('WebGL context restored'),
        onStuck: () => {
          controller.noteGraphicsLost(true);
          void controller.save().finally(() => showFrameFailure('frame.graphicsLost'));
        },
      });
    }
  });
  const reminders: ReminderService = isNative() ? new NativeReminders() : new WebReminders();
  // Art the HUD may not import itself (only art contract files are open to GUI): the Sensei portrait and the chest.
  provideUiArt({ senseiPortrait, chestSvg, revealChest });
  const hud = new Hud({
    root: document.getElementById('hud')!,
    controller,
    bus,
    analytics,
    store,
    thumbnail: (type) => thumbOf(buildingThumbKey(game.textures, type)),
    // Art F26: the building sheet's head and its next-level picture, painted per level on first use.
    levelThumbnail: (type, level) => {
      const size = controller.data.buildings[type]?.size;
      return size ? thumbOf(buildingTexture(game.textures, type, Math.max(1, level), size)) : null;
    },
    // The Keep at the player's own level in each look (Store → Looks), painted on first use.
    skinThumbnail: (skin) => {
      const keep = controller.state.buildings.find((b) => controller.data.buildings[b.type]?.category === 'hall');
      return thumbOf(villageTexture(game.textures, 'elder_toadstool', Math.max(1, keep?.level ?? 1), controller.data.buildings.elder_toadstool.size, skin));
    },
    // Frames actually drawn (device F2): `actualFps` counts display frames, also those the limit skips.
    getFps: () => Math.round(frames.fps(performance.now())),
    troopThumb: (type) => thumbOf(Keys.troop(type)),
    warriorIcon: (id) => thumbOf(Keys.warriorIcon(id)),
    onAttack: () => app?.scout(false),
    onReplay: (record) => app?.replay(record),
    onGroveAttack: (target) => app?.groveAttack(target),
    onTrial: (tier) => app?.trial(tier),
    onDrill: () => app?.drill(),
    onBounty: (eventKey, base) => app?.bounty(eventKey, base),
    onRematch: (defenseId) => app?.rematch(defenseId),
    onTestDefense: () => app?.testDefenses(),
    onPracticeAgainst: (record) => app?.practiceAgainst(record),
    onPractice: (army) => app?.practice(army),
    onDuel: (friendId, name, opts) => void app?.duel(friendId, name, opts),
    onGangWarAttack: (target, relay, enemyName, bot) => void app?.gangWarAttack(target, relay, enemyName, bot),
    prefs,
    notifyPrefs,
    onRemindersEnabled: async () => {
      const ok = await reminders.enable();
      if (!ok) {
        prefs.set('reminders', false);
        hud.toast(i18nText("ui.notifications_are_blocked_you_can_allo_1340696696"), 'error');
      }
      void syncPush();
    },
    onNotificationsChanged: () => void syncPush(),
    reminderNote: reminders.note,
    onReplayTutorial: () => tutorial?.restart(),
    onReplayLessons: () => tutorial?.restartLessons(),
    debugTime,
    sandbox,
    allowServerChoice,
    build: { version: __APP_VERSION__, builtAt: __BUILD_TIME__ },
    crashReports: crashReporter.configured,
    ...(stats ? { stats } : {}),
    signIn: platformSignIn({ googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined, appleServicesId: import.meta.env.VITE_APPLE_SERVICES_ID as string | undefined }),
    groveSource,
    connection,
    // Friend links (step 59): the web game's own address; in the apps, VITE_PUBLIC_URL (the web game) if set.
    friendLinkBase: () => (isNative() ? (env.VITE_PUBLIC_URL ?? null) || null : `${location.origin}${location.pathname}`),
    updateWebApp: (beforeReload, note) => updateWebApp(beforeReload, note),
    // Growth batch 2026-11-14: friend invites and shared replays (G13, G14), the event schedule's source (G10).
    growth: {
      get canRefer() {
        return growth.canRefer;
      },
      get canShareReplays() {
        return growth.canShareReplays;
      },
      referrals: () => growth.referrals(),
      enterCode: (code) => growth.enterCode(code),
      claim: () => growth.claim(),
      share: (req) => growth.share(req),
      replayLink: (code) => {
        const base = isNative() ? (env.VITE_PUBLIC_URL ?? null) || null : `${location.origin}${location.pathname}`;
        return base ? shareLink(base, code) : null;
      },
    },
    eventScheduleSource: () => eventSchedule?.source ?? 'built-in',
    statsTzNote: statsTz,
  });
  // Compliance switches 2026-11-14 (net/compliance.ts, docs/SHIPPING.md 3l).
  // C14: the terms of service screen, only while public/legal-config.js dates them (termsEffective, read at build time).
  connection.terms = termsGate(__TERMS_EFFECTIVE__, hud, env.VITE_TERMS_URL?.trim() || './terms.html');
  // C16: the approximate real-money value next to Jade prices in EU storefronts (off unless the build or server says so).
  provideJadeValueSwitch(() => env.VITE_EU_JADE_VALUE === '1' || connection.hasFeature('eu-jade-value'));
  // C04: no crash reports from an under-13 player.
  crashBand = () => controller.state.profile.ageBand ?? null;
  // Beast Mode STB-05 / OPS-08: release-health sessions for players who allow crash reports (no user id): one per
  // visible stretch, ended on hide or close, `crashed` after a fatal frame error.
  crashReporter.startSession();
  const endCrashSession = () => crashReporter?.endSession('exited');
  window.addEventListener('pagehide', endCrashSession);
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? endCrashSession() : crashReporter?.startSession()));
  // C02: a minor's iPhone asks a parent to acknowledge a significant update (Declared Age Range; native code uncompiled).
  if (!sandbox && isNative() && platform() === 'ios') {
    let asked = false;
    const askSignificant = () => {
      if (asked || connection.status !== 'online') return;
      const required = significantUpdateBuild(connection.significantUpdateBuild, env.VITE_SIGNIFICANT_UPDATE_BUILD);
      if (!required) return;
      asked = true;
      void checkSignificantUpdate({ required, currentBuild: __APP_VERSION__, band: controller.state.profile.ageBand ?? null, kv: browserKeyValue, description: i18nText('significantUpdate.description') });
    };
    connection.subscribe(askSignificant);
  }

  // Toasts raised before the first frame (interrupted raid, sandbox notice, load errors, purchases
  // delivered at start) wait for it: under the splash they would expire unseen.
  let shown = false;
  const earlyToasts: Parameters<Hud['toast']>[] = [];
  const showToast = hud.toast.bind(hud);
  hud.toast = (text, kind = 'info', opts) => {
    if (shown) showToast(text, kind, opts);
    else earlyToasts.push([text, kind, opts]);
  };

  // How to keep the village when the browser may delete it (client re-audit item 7): Settings
  // shows this note every time; the village screen shows a banner at most once a week.
  let persistAdvice = false;
  const copySaveCode = () => {
    const code = encodeExportCode(serialize(controller.state, controller.now()));
    const done = () => hud.toast(i18nText("ui.save_code_copied_keep_it_somewhere_saf_7ceeb86aed"), 'success');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(code).then(done, () => hud.toast(i18nText("ui.open_settings_copy_save_code_to_copy_i_285b47e44e"), 'info'));
    else hud.toast(i18nText("ui.open_settings_copy_save_code_to_copy_i_285b47e44e"), 'info');
  };
  const persistNote = (): HTMLElement => {
    const box = document.createElement('div');
    box.className = 'note';
    const ios = platformName() === 'ios';
    const p = document.createElement('p');
    p.textContent = ios
      ? // Report section 5 step 3 (device F6): a Home Screen web app has its own storage, apart from Safari's, so it starts
        // a new village. The save code is what carries this one over.
        i18nText("ui.safari_may_delete_this_village_after_a_9133912cdf")
      : i18nText("ui.this_browser_may_delete_this_village_i_1af0777d33");
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = i18nText("ui.copy_save_code_3ac3ad4d9c");
    b.addEventListener('click', copySaveCode);
    box.append(p, b);
    return box;
  };
  const openPersistAdvice = () => hud.modal(i18nText("ui.keep_your_village_safe_c885b1fcbb"), persistNote(), [{ label: i18nText("ui.ok_565339bc4d"), primary: true, onClick: () => hud.closeAllModals() }]);
  const rawModal = hud.modal.bind(hud);
  hud.modal = (title, body, ...rest) => {
    // P6-10: the Settings dialog is known by its id, never by its translated title.
    if (body.dataset.id === 'settings' && persistAdvice) body.prepend(persistNote());
    return rawModal(title, body, ...rest);
  };

  /** Android Back during a battle: close its dialog, else ask to end the battle (or leave scouting / a replay). */
  const battleBack = () => {
    const hudEl = document.getElementById('battle-hud');
    if (!hudEl) return;
    const dialogs = hudEl.querySelectorAll<HTMLElement>('.modal-backdrop');
    const top = dialogs[dialogs.length - 1];
    if (top) {
      // A dialog with a close button (End the battle?) closes; the results screen goes home.
      (top.querySelector<HTMLButtonElement>('.modal-head .icon-btn') ?? top.querySelector<HTMLButtonElement>('.modal-foot .btn.primary'))?.click();
      return;
    }
    const buttons = [...hudEl.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.offsetParent !== null);
    // P6-10: by data-id, never by translated text.
    const pick = (id: string) => buttons.find((b) => b.dataset.id === id);
    (pick('battle-end') ?? pick('exit-replay') ?? pick('battle-home'))?.click();
  };

  app = new App({
    game,
    controller,
    hud,
    hudRoot: document.getElementById('hud')!,
    battleRoot: document.getElementById('battle-hud')!,
    renderScale,
    troopThumb: (type) => thumbOf(Keys.troop(type)),
    connection,
    groveSource,
  });

  connection.start();
  // Without a server, paid-but-undelivered purchases are delivered from the store now (the HUD exists for its toast).
  if (!connection.enabled) recoverPurchases();

  // A friend link (?friend=KAGE-XXXXXX) opens Friends on that player once the game is online.
  const openFriendWhenOnline = (code: string) => {
    if (connection.canFriends) return hud.openFriends(code);
    const stop = connection.subscribe(() => {
      if (!connection.canFriends) return;
      stop();
      hud.openFriends(code);
    });
  };
  // Growth batch 2026-11-14 (G14): a shared replay link (?replay=CODE) opens the replay, with or without an account.
  const replayCode = sandbox ? null : parseShareCode(params.get('replay') ?? '');
  if (replayCode && connection.url) {
    void fetchSharedReplay(connection.url, replayCode)
      .then((v) => {
        const record: BattleRecord = { id: `shared:${v.code}`, at: v.at, kind: 'attack', opponentName: t('growth.viewer.title'), setup: v.setup, deployments: v.deployments, ...(v.endTick !== undefined ? { endTick: v.endTick } : {}), result: v.result as BattleRecord['result'], rules: v.rules };
        const watch = replayable(record) ? () => app?.replay(record) : null;
        const card = sharedReplayCard(v, watch);
        hud.modal(t('growth.viewer.title'), card, watch ? [{ label: t('growth.viewer.watch'), primary: true, onClick: () => (hud.closeAllModals(), watch()) }] : [], 'normal');
      })
      .catch((e) => hud.toast(`${t('growth.viewer.failed')} ${messageTextOf(e)}`, 'error'));
  }
  const friendParam = parseGameLink(location.search).friend;
  if (friendParam && !sandbox) openFriendWhenOnline(friendParam);
  // R09: in the apps the same links arrive as App Links / Universal Links (once the owner's domain is set up).
  if (isNative() && !sandbox) {
    void listenForAppLinks((link) => {
      if (link.friend) openFriendWhenOnline(link.friend);
      if (link.open) window.setTimeout(() => hud.openShortcut(link.open!), 300);
    }).catch(() => undefined);
  }

  // A raid the app closed in the middle of plays out now, so it can't be erased by quitting.
  const interrupted = controller.resolvePendingBattle();
  if (interrupted) {
    const { pending, record } = interrupted;
    if (pending.ticket) {
      const sub = { ticket: pending.ticket, seed: pending.setup.seed, army: pending.setup.army, levels: pending.setup.levels, reinforcements: pending.setup.reinforcements, deployments: pending.deployments };
      void connection.report(pending.channel === 'gangwar' ? 'gangwar' : pending.kind === 'war' ? 'raid' : 'attack', sub);
    }
    const what = pending.channel === 'gangwar' ? i18nText("ui.gang_war_attack_59b0d70c6d") : pending.kind === 'war' ? i18nText("ui.alliance_war_attack_b99d44a1a6") : pending.kind === 'trial' ? i18nText("ui.shadow_trial_3aa629e356") : i18nText("ui.raid_263dae9af8");
    hud.toast(i18nText("ui.your_on_was_interrupted_and_has_been_p_2998375358", { arg1: what, arg2: pending.opponentName, arg3: record.result.stars, arg4: record.result.destruction }), 'info');
  }

  if (sandbox) hud.toast(i18nText("ui.testing_sandbox_a_separate_practice_vi_e3d2ae64e5"), 'info');
  if (params.has('debug')) {
    // Testing hook, only with ?debug in the URL.
    (window as unknown as Record<string, unknown>).tk = { game, controller, app, connection, hud, paintedBytes: paintedBuildingBytes, textureBytes: () => textureBytes(game.textures) };
  }

  // Re-audit: no paid offer after a loss (the Rebuild Kit after raids, often simulated ones, read as "pay to not lose").
  if (offline) hud.showWelcomeBack(offline, () => undefined);
  // Beast Mode SAV-02/SAV-03: an earlier copy was loaded, or the damaged save could not even be copied (it is left
  // as it is and this session is not saved), or a backup was kept and a new village started.
  if (loadError && restoredFrom !== undefined) hud.toast(t('save.restoredPrevious', { when: restoredFrom ? i18nDate(restoredFrom) : '—' }), 'info');
  else if (loadError && kept === false) {
    hud.toast(i18nText("ui.your_village_could_not_be_saved_free_s_e56253c28f", { arg1: loadError }), 'error');
    showBanner('tk-banner-save', i18nText("ui.this_browser_can_t_save_your_village_p_2206e03480"), [{ label: i18nText("ui.hide_ac20a57bfd"), onClick: (close) => close() }]);
  } else if (loadError) hud.toast(i18nText("ui.a_backup_was_kept_and_a_new_village_st_6cb7ba05bd", { arg1: loadError }), 'error');
  // P6-09: skipping the tutorial asks once, through the HUD's own dialog.
  tutorial = new Tutorial(controller, analytics, document.body, (title, text, label) => hud.confirm(title, text, label), () => hud.closeSheet());
  tutorial.start();
  // A village kept after a failed load, further along than this one: offer it back.
  void hud.offerRecovery().catch((e) => console.warn(i18nText("ui.could_not_check_for_kept_villages_1d0aca4f81"), e));

  wireSound(controller, hud);

  installBreakReminder(hud, analytics);

  installAutosave(controller);
  installLifecycle({ controller, connection, game, thumbs, reminders, currentApp: () => app });
  watchSaveErrors(controller, hud, db);

  installBackButton(controller, hud, () => app, battleBack);

  installFramePacing(game, q.fps, controller, () => app);

  // The splash goes once the village's first frame is drawn; then the queued toasts and banners.
  await firstFrame;
  await stylesReady();
  document.getElementById('boot')?.classList.add('done');
  bootGuard?.done();
  shown = true;
  warmThumbs(loadedKeys(game.textures, [...Object.keys(controller.data.buildings).map(Keys.buildingBase), ...Object.keys(controller.data.troops).map(Keys.troop)]));
  earlyToasts.forEach(([text, kind, opts], i) => setTimeout(() => showToast(text, kind, opts), i * 1200));
  // P6-09 (PLY-09): the storage banners wait until the tutorial is done (one covered the Keep on the first screen).
  const afterTutorial = (fn: () => void) => {
    if (controller.state.tutorial.done) return fn();
    const unsub = controller.subscribe(() => {
      if (!controller.state.tutorial.done) return;
      unsub();
      fn();
    });
  };
  if (!store.persistent) {
    // Beast Mode SAV-01: a storage error is said at once, tutorial or not. RUN-3: a new player hears it once at the
    // start as a toast (the banner covered the Keep, PLY-09), then gets the banner after the tutorial.
    const plan = storageNoticePlan({ persistent: store.persistent, failed: failure === 'failed', tutorialDone: controller.state.tutorial.done });
    const saveText = i18nText("ui.this_browser_can_t_save_your_village_p_2206e03480");
    if (plan.toastNow) hud.toast(saveText, 'error');
    (plan.banner === 'now' ? (fn: () => void) => fn() : afterTutorial)(() => showBanner('tk-banner-save', saveText, [{ label: i18nText("ui.hide_ac20a57bfd"), onClick: (close) => close() }]));
  } else if (!sandbox && !isNative()) {
    void storageKept().then((kept) => {
      if (kept) return;
      // Safari (outside the Home Screen) and other browsers that refuse to keep storage may delete
      // the village after a week away: say how to keep it, at most once a week.
      persistAdvice = true;
      if (!persistPromptDue()) return;
      afterTutorial(() => showBanner('tk-banner-persist', i18nText("ui.this_browser_may_delete_your_village_i_ae643ded55"), [
        { label: i18nText("ui.keep_it_safe_190db1d347"), onClick: (close) => { close(); snoozePersistPrompt(); openPersistAdvice(); } },
        { label: i18nText("ui.not_now_a0e63d7c71"), onClick: (close) => { close(); snoozePersistPrompt(); } },
      ]));
    });
  }
  // Report section 5 step 3 (device F6): opened from the iOS Home Screen with a brand-new village, the
  // player may have a village in Safari, which this app cannot see. Say so once.
  if (!sandbox && !isNative() && platformName() === 'ios' && standaloneWebApp() && !controller.state.tutorial.done && !homeScreenHintShown()) {
    markHomeScreenHintShown();
    hud.modal(
      i18nText("ui.played_in_safari_before_1b168b5abe"),
      (() => {
        const p = document.createElement('p');
        p.textContent = i18nText("ui.the_home_screen_app_keeps_its_own_vill_41ab3ab967");
        return p;
      })(),
      [{ label: i18nText("ui.ok_565339bc4d"), primary: true, onClick: () => hud.closeAllModals() }],
    );
  }
  // SOAK-3: an update found during a battle is said when the village HUD is back, not inside the hidden one.
  if (!isNative()) registerServiceWorker((text) => whenShown(document.getElementById('hud')!, 'sw-update', () => hud.toast(text, 'info')));
}

// ---------------------------------------------------------------- boot() helpers (quality 18)
// Self-contained pieces of start-up, moved out of boot() so it reads as the sequence of steps.

/** Sound: unlock on the first touch (iOS needs a gesture), tap clicks, event cues, music. */
function wireSound(controller: GameController, hud: Hud): void {
  document.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
  document.addEventListener('click', (e) => {
    if ((e.target as Element | null)?.closest?.("button, [role=\"button\"]")) sound.play('tap');
  }, { capture: true });
  controller.onEvents((events) => {
    for (const e of events) {
      if (e.kind === 'raid_settled') {
        // The server's answer to an online attack.
        const r = e.record;
        if (e.outcome === 'confirmed') hud.toast(i18nText("ui.raid_on_confirmed_by_the_server_62aee4a29d", { arg1: r.opponentName, arg2: Object.values(r.banked ?? {}).some((v) => (v ?? 0) > 0) ? i18nText("ui.loot_banked_c1d50f49bf") : '' }), 'success');
        else hud.toast(i18nText("ui.the_server_did_not_accept_your_raid_on_844fc2eef5", { arg1: r.opponentName, arg2: rejectedWhy(r.rejected, r.at) }), 'error');
      } else if (e.kind === 'reward' && e.source.startsWith('season:')) hud.toast(i18nText("ui.the_league_season_ended_your_chest_was_ed31b9f094"), 'success');
      else if (e.kind === 'reward' && e.source.startsWith('pass_end:')) {
        // Review SCR-04: a Season Scroll season ended while the game was open; say what its unclaimed tiers added
        // and what did not fit (existing strings, so every language already has them).
        const list = (c: Cost) => i18nList(RESOURCE_KINDS.filter((k) => (c[k] ?? 0) > 0).map((k) => i18nText("ui.message_14677cb26f", { arg1: fmtNumber(c[k]!), arg2: RES_LABEL[k] })), 'conjunction');
        const got = list(e.grants);
        const missed = list(e.overflow ?? {});
        hud.toast(`${t('welcome.scrollEnded')} ${got}${missed ? `${i18nText("ui.did_not_fit_in_storage_2fd00242ff")}${missed})` : ''}`, got ? 'success' : 'info');
      }
      if (e.kind === 'purchase_granted') sound.play('coin');
      else if (e.kind === 'skip_used') sound.play('magic');
      else if (e.kind === 'reward') sound.play('star');
      else if (e.kind === 'donation') sound.play('collect');
      else if (e.kind === 'upgrade_start' || e.kind === 'clear_start' || e.kind === 'train_start') sound.play('build');
    }
  });
  controller.onOffer(() => sound.play('notify'));
  sound.music('village');
}

/** Healthy play: one friendly break suggestion after an hour of play. */
function installBreakReminder(hud: Hud, analytics: Analytics): void {
  let playedMs = 0;
  let lastTick = performance.now();
  let breakShown = false;
  window.setInterval(() => {
    const t = performance.now();
    if (document.visibilityState === 'visible') playedMs += t - lastTick;
    lastTick = t;
    if (!breakShown && prefs.get('sessionReminder') && playedMs >= 60 * 60_000) {
      breakShown = true;
      analytics.log('session_reminder', { minutes: Math.round(playedMs / 60_000) });
      hud.modal(
        i18nText("ui.time_for_a_break_079e415422"),
        Object.assign(document.createElement('p'), { textContent: i18nLabel("You've been playing for an hour. How about a stretch and a glass of water? Your Village Artisans will keep working while you're away.") }),
        [{ label: i18nText("ui.keep_playing_b0b47d01a0"), primary: true, onClick: () => hud.closeAllModals() }],
      );
    }
  }, 5000);
}

// Autosave whenever the app goes to the background or closes, and every 15 s only when the village
// changed without a save (device F14: every command and finished timer already saves at once, so
// this mostly re-wrote an unchanged village, 150-300 KB at late Keeps, four times a minute). At
// least every 2 minutes it saves anyway, which keeps "last seen" fresh for a killed app.
function installAutosave(controller: GameController): void {
  let autosaved: unknown = null;
  let autosavedAt = 0;
  window.setInterval(() => {
    const now = performance.now();
    if (controller.state === autosaved && now - autosavedAt < 120_000) return;
    void controller.save();
    autosaved = controller.state;
    autosavedAt = now;
  }, 15_000);
}

/**
 * The app may be killed from here on (background, page closing, Capacitor pause): save, send the
 * actions waiting for the server now instead of at the next 15 s tick (GLOBAL-010), and let go
 * of painted art no scene shows (device F19; repainted when needed). Coming back cancels the
 * device reminders and saves at once.
 */
function installLifecycle({ controller, connection, game, thumbs, reminders, currentApp }: { controller: GameController; connection: Connection; game: Phaser.Game; thumbs: Map<string, string>; reminders: ReminderService; currentApp: () => App | null }): void {
  let leftAt = 0;
  const goingAway = () => {
    currentApp()?.flushBattle();
    void controller.save();
    const now = performance.now();
    if (now - leftAt < 1000) return; // hidden, pagehide and pause arrive together: one send is enough
    leftAt = now;
    void connection.flush().catch(() => undefined);
    lowMemory();
  };
  const lowMemory = () => {
    trimTextureCaches(game.textures);
    thumbs.clear();
  };
  // Android onTrimMemory and iOS memory warnings, forwarded by the app's native code (MainActivity, TkViewController).
  window.addEventListener('tkmemorywarning', lowMemory);
  // Beast Mode STB-09: going to the background and coming back, from whichever signal arrives (the WebView may stay
  // "visible" while the app is paused: iOS app switcher, Android split screen), each handled once per change.
  let away = false;
  const wentToBackground = () => {
    goingAway();
    if (away) return;
    away = true;
    sound.suspend(true);
    void connection.uploadBase();
    if (prefs.get('reminders')) {
      // Opt-in only: the player's chosen types, no quiet-hours pings, a daily cap.
      const gd = controller.data;
      // A type the server pushes (the Alliance War) is not also scheduled on the device.
      const enabled = notifyPrefs.enabledSet(gd.notifications.types);
      for (const t of connection.pushTypes) enabled.delete(t);
      const planned = planNotifications(upcomingReminders(controller.state, controller.now(), gd), enabled, controller.now(), new Date().getTimezoneOffset(), gd);
      void reminders.schedule(planned);
    }
  };
  const cameBack = () => {
    if (!away) return;
    away = false;
    sound.suspend(false);
    void reminders.cancelAll();
    // A save right away also tells a tab left in the background that another one has taken over.
    void controller.save();
  };
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? wentToBackground() : cameBack()));
  window.addEventListener('pagehide', goingAway);
  if (isNative()) {
    void import('@capacitor/app')
      .then(({ App: CapApp }) => {
        void CapApp.addListener('pause', wentToBackground);
        void CapApp.addListener('resume', cameBack);
      })
      .catch(() => undefined);
  }
}

/** A failed save is shown (at most once a minute), never only logged. */
function watchSaveErrors(controller: GameController, hud: Hud, db: IDBDatabase | null): void {
  let lastSaveWarning = 0;
  let retryingSave = false;
  controller.onSaveError((e) => {
    if (e instanceof SaveConflictError) {
      hud.showTakenOver();
      return;
    }
    // iOS closed the IndexedDB connection (app in the background): reopen it and save once more.
    if (db && !retryingSave) {
      retryingSave = true;
      void reconnected(db, e).then((ok) => {
        if (ok) void controller.save();
        setTimeout(() => (retryingSave = false), 5000);
      });
      if (!lastSaveWarning) {
        // The first lost connection is retried quietly; a second failure is shown below.
        lastSaveWarning = 1;
        return;
      }
    }
    if (Date.now() - lastSaveWarning < 60_000) return;
    lastSaveWarning = Date.now();
    hud.toast(i18nText("ui.your_village_could_not_be_saved_free_s_e56253c28f", { arg1: e.message }), 'error');
  });
}

/** Android Back (client re-audit item 6): close what is on top, leave a battle with a confirm, else ask before leaving. */
function installBackButton(controller: GameController, hud: Hud, currentApp: () => App | null, battleBack: () => void): void {
  if (isNative() && platform() === 'android') {
    void import('@capacitor/app')
      .then(({ App: CapApp }) =>
        CapApp.addListener('backButton', () => {
          if (currentApp()?.inBattle) return battleBack();
          if (hud.closeTop()) return;
          void hud.confirm(i18nText("ui.leave_kagemura_0b798fad93"), i18nText("ui.your_village_is_saved_and_your_artisan_85332ff544"), i18nText("ui.leave_fc6e4a408d"), false, i18nText("ui.stay_08fd1de4b0")).then((leave) => {
            if (leave) void controller.save().finally(() => void CapApp.exitApp());
          });
        }),
      )
      .catch((e) => console.warn(i18nText("ui.back_button_unavailable_922733130d"), e));
  } else if (!isNative()) {
    // Beast Mode UX-03: Back in a browser tab or an installed web app, through one guard history entry.
    installWebBack(window, {
      inBattle: () => Boolean(currentApp()?.inBattle),
      battleBack,
      closeTop: () => hud.closeTop(),
      confirmLeave: () => hud.confirm(i18nText("ui.leave_kagemura_0b798fad93"), i18nText("ui.your_village_is_saved_and_your_artisan_85332ff544"), i18nText("ui.leave_fc6e4a408d"), false, i18nText("ui.stay_08fd1de4b0")),
      save: () => controller.save(),
    });
  }
}

/**
 * Battery (client re-audit item 17): the village drops to ~20 FPS after a few seconds without
 * input or game events, and comes back at the first touch, key, wheel or event. Never in battle.
 * While a dialog covers the village (its backdrop blurs the map on high), the village draws at
 * ~10 FPS whatever the input (2026-11-13 runtime batch, review M6): each village frame made the
 * browser blur the whole screen again.
 */
function installFramePacing(game: Phaser.Game, profileFps: number, controller: GameController, currentApp: () => App | null): void {
  const loop = game.loop as unknown as { _limitRate: number; hasFpsLimit: boolean };
  pacing.activeMs = loop._limitRate;
  game.events.on(Phaser.Core.Events.POST_RENDER, () => frames.tick(performance.now()));
  // Device F2: a 120 Hz phone on high ran at 120 FPS (twice the profile's work); limit it to 60.
  void measureRefreshHz().then((hz) => {
    const limit = limitFor(profileFps, hz);
    if (loop.hasFpsLimit && 1000 / limit > pacing.activeMs) setActiveLimit(loop, limit);
  });
  const IDLE_RATE = 1000 / 21;
  const COVERED_RATE = 1000 / 11;
  const IDLE_AFTER_MS = 5000;
  let lastActive = performance.now();
  let mode: 'active' | 'idle' | 'covered' = 'active';
  const covered = () => !currentApp()?.inBattle && document.querySelector('#hud .modal-backdrop') !== null;
  const setMode = (m: typeof mode) => {
    if (mode === m || !loop.hasFpsLimit) return;
    mode = m;
    loop._limitRate = m === 'active' ? pacing.activeMs : Math.max(pacing.activeMs, m === 'idle' ? IDLE_RATE : COVERED_RATE);
  };
  const active = () => {
    lastActive = performance.now();
    setMode(covered() ? 'covered' : 'active');
  };
  for (const t of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']) window.addEventListener(t, active, { capture: true, passive: true });
  // After the tap or key has been handled (a dialog may have just closed): full rate at once.
  for (const t of ['click', 'keyup']) window.addEventListener(t, active, { passive: true });
  controller.onEvents(() => active());
  window.setInterval(() => {
    if (currentApp()?.inBattle) return active();
    if (covered()) setMode('covered');
    else if (mode === 'covered') setMode('active');
    else if (mode === 'active' && performance.now() - lastActive > IDLE_AFTER_MS) setMode('idle');
  }, 1000);
}

/** Running as an installed web app (iOS Home Screen, or an installed PWA). */
function standaloneWebApp(): boolean {
  try {
    return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

const HOME_SCREEN_HINT_KEY = 'tk.homeScreenHint';
function homeScreenHintShown(): boolean {
  try {
    return localStorage.getItem(HOME_SCREEN_HINT_KEY) === '1';
  } catch {
    return true; // storage blocked: never nag on every start
  }
}
function markHomeScreenHintShown(): void {
  try {
    localStorage.setItem(HOME_SCREEN_HINT_KEY, '1');
  } catch {
    /* storage blocked */
  }
}

boot().catch((e) => {
  console.error(e);
  bootGuard?.stop();
  blockReviewThisSession('crash');
  crashReporter?.report(e, { kind: 'boot' });
  const el = document.getElementById('boot');
  if (!el) return;
  el.classList.remove('done');
  // Built with textContent: an error message is never markup (client re-audit item 11).
  const card = document.createElement('div');
  card.className = 'err';
  card.setAttribute('role', 'alert');
  const line = (text: string, cls?: string) => {
    const p = document.createElement('p');
    p.textContent = text;
    if (cls) p.className = cls;
    card.append(p);
    return p;
  };
  const button = (label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn primary';
    b.textContent = label;
    b.style.margin = "8px 4px 0";
    b.addEventListener('click', onClick);
    card.append(b);
    return b;
  };
  const newer = e instanceof NewerSaveError;
  if (newer) {
    line(i18nText("ui.your_village_was_saved_by_a_newer_vers_7833d39835"));
    line(isNative() ? i18nText("ui.update_kagemura_from_then_open_it_agai_b145c71973", { arg1: platform() === 'ios' ? i18nText("ui.the_app_store_8768b638e4") : i18nText("ui.google_play_027b168468") }) : i18nText("ui.tap_update_to_get_the_newest_version_y_150542a397"), 'small');
  } else {
    line(i18nText("ui.something_went_wrong_starting_the_game_b41810f792"));
    line(String((e as Error)?.message ?? e), 'small');
  }
  const status = line('', 'small');
  const retry = button(newer && !isNative() ? i18nText("ui.update_c1c1009d3f") : i18nText("ui.retry_942087cc2d"), () => {
    retry.disabled = true;
    if (newer && !isNative()) void updateWebApp(async () => undefined, (t) => (status.textContent = t)).then((r) => {
      if (r !== 'reloading') location.reload();
    });
    else location.reload();
  });
  if (newer) {
    button(i18nText("ui.copy_save_code_3ac3ad4d9c"), () => {
      void (async () => {
        const raw = (await bootStore?.load().catch(() => null)) as SaveFile | null;
        if (!raw?.village) {
          status.textContent = i18nText("ui.no_save_could_be_read_on_this_device_ac5f04e7ad");
          return;
        }
        const code = encodeExportCode(raw);
        try {
          await navigator.clipboard.writeText(code);
          status.textContent = i18nText("ui.save_code_copied_load_it_in_settings_o_ceeaf51351");
        } catch {
          // No clipboard: show it for copying by hand.
          const box = document.createElement('textarea');
          box.readOnly = true;
          box.value = code;
          box.style.cssText = 'width:100%;min-height:80px;margin-top:8px;font-size:16px';
          card.append(box);
          box.select();
          status.textContent = i18nText("ui.copy_this_save_code_by_hand_d9cd7d7d1d");
        }
      })();
    });
  }
  el.replaceChildren(card);
});
