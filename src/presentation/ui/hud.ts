import { heroPickerSection } from './contentPreviewUi';
import { unitName } from './unitName';
import { consumptionConsentBlock, replayPrivacyBlock } from './complianceUi';
import { messageText as i18nMessage, dateText as i18nDate, listText as i18nList } from './i18n';
import { displayData as localizedData, labelText as i18nLabel } from './i18n';
import { t as i18nText, fmtDecimal, fmtPercent } from './i18n';
import { language, pointLabel, t } from './i18n';
import type { BattleRecord } from '../../gameplay/sim/battle/types';
import { Capacitor } from '@capacitor/core';
import type { GameController, VillageBackup } from '../../gameplay/control/controller';
import { buildingDef, hallType, levelDef } from '../../gameplay/sim/data';
import type { OfflineSummary } from '../../gameplay/sim/offline';
import { heroAtKeep } from '../../gameplay/sim/heroes';
import { hallUnlocks, troopCapUnlock, type UnlockItem } from '../../gameplay/sim/preview';
import { capacity, collectorAmount, collectorCapacity, effectiveLevel, missingFor } from '../../gameplay/sim/resources';
import type { Building, Cost, ResourceKind, Temper, TemperAxis } from '../../gameplay/sim/types';
import { RESOURCE_KINDS } from '../../gameplay/sim/types';
import { NAME_ERROR_TEXT, checkName, isolateName } from '../../gameplay/sim/social/names';
import { hasContact } from '../../gameplay/sim/social/grove';
import { CONTACT_NAME_REFUSED } from '../../gameplay/sim/social/contactFilter';
import { armyHousing, housingCapacity, troopUnlock } from '../../gameplay/sim/army';
import { replayable } from '../../gameplay/sim/battle/battle';
import { rematchable } from '../../gameplay/sim/rematch';
import { stipendStatus } from '../../gameplay/sim/stipend';
import { shieldHoursFor, storageLootCap } from '../../gameplay/sim/defense';
import { leagueChest, leagueFor, nextLeague, seasonEndsAt, seasonOf } from '../../gameplay/sim/ranks';
import { achievementViews } from '../../gameplay/sim/achievements';
import { activeOffers } from '../../gameplay/sim/offers';
import { currentTasks, seasonName, unlockedTier } from '../../gameplay/sim/pass';
import { ArmyUi } from './armyUi';
import { costChips, RES_LABEL } from './chips';
import { refusalText } from './refusalText';
import { PROVIDER_NAMES, storeAgeSignal } from '../../backend/platform/auth';
import type { AgeBand } from '../../gameplay/sim/age';
import { askAgeBand } from './ageScreen';
import { bandFromProfile } from '../../gameplay/sim/age';
import { armyBehindKeep, nextObjective } from '../../gameplay/sim/objective';
import { sealProgress } from '../../gameplay/sim/seals';
import { calendarView } from '../../gameplay/sim/calendar';
import { advance, lastAttackArmy, leagueBonusOf, practiceArmy } from '../../gameplay/sim/village';
import { goalEventViews } from '../../gameplay/sim/goalEvents';
import { defenseKept, firstToFall, raidEntry } from '../../gameplay/sim/defenseReport';
import { EconomyUi } from './economyUi';
import { DailyUi } from './dailyUi';
import { chestReady } from '../../gameplay/sim/daily';
import { sound } from '../audio/sound';
import type { FriendsUi } from './friendsUi';
import type { GroveUi } from './groveUi';
import { ledgerReason } from './ledgerReason';
import { openShareReplay, shareable } from './growthUi';
import { Connection } from '../../backend/net/connection';
import { attacksLeft, raidPhase } from '../../gameplay/sim/social/groveRaid';
import { builderStatus, countOfType, crewStatus, onGarrisonCrew, hallLevel, limitFor, payableInProvisions, placeQuote, skipQuote, temperQuote, topUpQuote, upgradeQuote, type PayWith, type QuoteResult } from '../../gameplay/sim/village';
import { TEMPER_AXES, temperAxes, temperable, temperDef } from '../../gameplay/sim/battle/temper';
import { attemptTier, canTryAlternate, trialInfo, trialReward, trialRewardsThrough, trialVariant } from '../../gameplay/sim/trials';
import { drillArmy, drillAvailable } from '../../gameplay/sim/drill';
import type { UiBus } from './bus';
import { clear, h, icon } from './dom';
import { formatCompact, formatDuration, formatNumber } from './format';
import { icons } from './icons';
import { quality } from '../render/quality';
import { reducedMotion, removeWithExit, uiArt } from './feedback';
import { badgeIdFor, provideBadges } from './cardArt';
import { toastMs } from './toastTime';
import { parseAskRecord, shouldAskAge } from './askAgain';
import { loadKnown, loadMarks, milestonesDue, newUnlocks, saveKnown, saveMarks, showCeremony, showMilestone, type Milestone, type MilestoneMarks } from './unlockCeremony';
import { markNoticeSeen, markWhatsNewSeen, newsBody, seenNoticeKey, unseenNews, type NewsItem } from './newsUi';
import { lazyPanel, staleChunkError } from './lazyPanel';
import type { SettingsHost } from './settingsUi';


export { STATS_EXPLAINER, statsExplainer } from './statsText';

export type { HudDeps } from './hudDeps';
import type { HudDeps } from './hudDeps';
import { browserStore, takeReminderAsk, type ReminderMoment } from './reminderAsk';

/** localStorage: the kept village already offered at start-up. */
const RECOVERY_SEEN_KEY = 'tk.recoveryOffered';

export class Hud {
  private readonly c: GameController;
  private readonly bus: UiBus;
  private readonly root: HTMLElement;
  private selectedId: string | null = null;
  private placementActive = false;

  private resEls = new Map<ResourceKind, { amt: HTMLElement; bar: HTMLElement; cap: HTMLElement | null }>();
  private buildersEl!: HTMLElement;
  private crewEl!: HTMLElement;
  /** P6-14: a dot on the battle log while a settle-the-score rematch is open. */
  private logBadge = h('span', { class: 'badge dot', hidden: true, 'aria-hidden': 'true' }, '!');
  private trophiesEl!: HTMLElement;
  private shieldEl!: HTMLElement;
  private shieldBox!: HTMLElement;
  private netPill!: HTMLElement;
  private newsBtn!: HTMLElement;
  private newsBadge!: HTMLElement;
  private unlocksEl!: HTMLElement;
  private sheet!: HTMLElement;
  private placeBar!: HTMLElement;
  private placeOk!: HTMLButtonElement;
  private bottomBar!: HTMLElement;
  private rail!: HTMLElement;
  private toasts!: HTMLElement;
  private modalRoot!: HTMLElement;
  private fpsEl!: HTMLElement;
  private showFps = false;
  private openModals = new Set<() => void>();
  readonly econ: EconomyUi;
  /** The Alliance panel, loaded on first open (2026-11-13 runtime batch, quality 31 / review M2). */
  private grove!: () => Promise<GroveUi | null>;
  private friendsPanel!: () => Promise<FriendsUi | null>;
  /** Settings and the Warrior Codex load on first open too (quality 17/31; ui/settingsUi.ts, ui/codexUi.ts). */
  private settingsPanel!: () => Promise<typeof import('./settingsUi') | null>;
  private codexPanel!: () => Promise<typeof import('./codexUi') | null>;
  readonly daily: DailyUi;
  private readonly army: ArmyUi;
  private armyPill = h('span', { class: 'army-pill' });
  private eventChip!: HTMLElement;
  private railBadges: Record<string, HTMLElement> = {};
  /** Rail buttons by label, shown as the player gets to them (re-audit design item 4). */
  private railBtns: Record<string, HTMLElement> = {};
  private railToggle!: HTMLButtonElement;
  private railCollapsed = false;
  private unlockChip!: HTMLElement;
  /** Report section 5 step 8 (growth 7): the one next thing to do, under the top bar. */
  private objectiveChip!: HTMLButtonElement;
  private objectiveAction: (() => void) | null = null;
  private objectiveAt = 0;
  private objectiveSig = '';
  /** True while a finger/mouse is pressed on the panel: never rebuild it mid-tap. */
  private sheetPressed = false;
  private sheetSig = '';

  constructor(private readonly deps: HudDeps) {
    this.c = deps.controller;
    this.bus = deps.bus;
    this.root = deps.root;
    // Battle troop cards use the warrior badges (art audit F12; ui/cardArt.ts).
    provideBadges((id) => this.deps.warriorIcon(id));
    // The low quality profile drops costly CSS (dialog blur) too (re-audit design item 10).
    document.documentElement.classList.toggle('q-low', quality().profile === 'low');
    try {
      this.showFps = localStorage.getItem('tk.showFps') === '1';
    } catch {
      /* storage blocked: keep default */
    }
    this.econ = new EconomyUi({
      c: this.c,
      modal: (...a) => this.modal(...a),
      confirm: (...a) => this.confirm(...a),
      toast: (...a) => this.toast(...a),
      closeAllModals: () => this.closeAllModals(),
      skinThumb: (skin) => this.deps.skinThumbnail?.(skin) ?? null,
      askAge: (why) => this.askAge(why),
    }, () => this.deps.connection?.server?.pausedProducts ?? []);
    // A failed load is forgotten and told (lazyPanel): the next tap tries again.
    const failed = (e: unknown) => this.panelLoadFailed(e);
    this.settingsPanel = lazyPanel(() => import('./settingsUi'), failed);
    this.codexPanel = lazyPanel(() => import('./codexUi'), failed);
    this.grove = lazyPanel(() => import('./groveUi').then(({ GroveUi }) => new GroveUi({
        kit: { c: this.c, modal: (...a) => this.modal(...a), confirm: (...a) => this.confirm(...a), toast: (...a) => this.toast(...a), closeAllModals: () => this.closeAllModals() },
        source: this.deps.groveSource,
        troopThumb: (t) => this.deps.troopThumb(t),
        onGroveAttack: (i) => this.deps.onGroveAttack(i),
        serverNow: (t) => this.deps.connection.serverNow(t),
      })), failed);
    // Report section 5 step 10 (quality 17, 31): Friends, Gangs, Gang Wars and the QR code load on first use,
    // not with the first download (most players open them late or never).
    this.friendsPanel = lazyPanel(() => Promise.all([import('./friendsUi'), import('./gangWarUi')]).then(([{ FriendsUi }, { GangWarUi }]) => {
      const gangWar = new GangWarUi({
        kit: { c: this.c, modal: (...a) => this.modal(...a), confirm: (...a) => this.confirm(...a), toast: (...a) => this.toast(...a), closeAllModals: () => this.closeAllModals() },
        connection: this.deps.connection,
        onAttack: this.deps.onGangWarAttack ? (t, relay, name, bot) => this.deps.onGangWarAttack!(t, relay, name, bot) : undefined,
      });
      return new FriendsUi({
        war: (body, redraw, leader, members) => gangWar.draw(body, redraw, leader, members),
        kit: { c: this.c, modal: (...a) => this.modal(...a), confirm: (...a) => this.confirm(...a), toast: (...a) => this.toast(...a), closeAllModals: () => this.closeAllModals() },
        connection: this.deps.connection,
        shareBase: () => this.deps.friendLinkBase?.() ?? null,
        growth: this.deps.growth,
        platform: this.deps.signIn,
        onDuel: (id, name, opts) => this.deps.onDuel?.(id, name, opts),
        onReplay: (r) => this.deps.onReplay(r),
        // Real raiders (never simulated ones) and Alliance mates.
        suggestions: () => [
          ...this.c.state.battleLog.filter((r) => r.kind === 'defense' && !r.simulated).map((r) => r.opponentName),
          ...this.deps.groveSource.snapshot().members.filter((m) => !m.you && this.deps.groveSource.snapshot().kind === 'online').map((m) => m.name),
        ],
      });
      }), failed);
    this.daily = new DailyUi(
      { c: this.c, modal: (...a) => this.modal(...a), confirm: (...a) => this.confirm(...a), toast: (...a) => this.toast(...a), closeAllModals: () => this.closeAllModals() },
      { stipendCard: (redraw) => this.econ.stipendCard(redraw), onBounty: this.deps.onBounty ? (key, base) => this.deps.onBounty!(key, base) : undefined, scheduleSource: () => this.deps.eventScheduleSource?.() ?? 'built-in' },
    );
    this.army = new ArmyUi({
      kit: { c: this.c, modal: (...a) => this.modal(...a), confirm: (...a) => this.confirm(...a), toast: (...a) => this.toast(...a), closeAllModals: () => this.closeAllModals() },
      econ: this.econ,
      troopThumb: (t) => this.deps.troopThumb(t),
      onPractice: (army) => this.deps.onPractice(army),
      openBuildArmy: () => this.openBuildArmy(),
      openCodex: () => this.openCodex(),
    });
    this.buildSkeleton();
    this.c.subscribe(() => this.refresh());
    // Re-audit (minors online): before this device first goes online, the store's age signal or,
    // without one, the neutral age screen sets the age band. "Not now" keeps online play off.
    this.deps.connection.ageGate = () => this.askAge(i18nText("ui.online_play_connects_you_with_other_pl_b3fdd9a482"));
    // Report section 5 step 6 (economy E02): the age used to be asked only at a first purchase or before
    // going online, so an offline player never got the protections or offers for their age. Ask once,
    // with the same neutral screen, when the tutorial ends (or at the next start for a village past it).
    this.tutorialWasDone = this.c.state.tutorial.done;
    if (this.tutorialWasDone) window.setTimeout(() => this.askAgeAfterTutorial(), 8000);
    this.c.subscribe(() => {
      if (this.c.state.tutorial.done && !this.tutorialWasDone) window.setTimeout(() => this.askAgeAfterTutorial(), 1500);
      this.tutorialWasDone = this.c.state.tutorial.done;
    });
    this.deps.connection.subscribe(() => this.updateNet());
    this.deps.connection.subscribe(() => this.showNewNotices());
    this.deps.connection.subscribe(() => this.tellRefused());
    this.updateNet();
    this.deps.groveSource.subscribe(() => this.refresh());
    // P6-08: an offer the same moment triggered (the Keep Celebration) waits until the milestone card is gone.
    this.c.onOffer((rule) => this.afterMilestones(() => this.econ.showOffer(rule)));
    // Money audit M-29 (C-06): a paid receipt the server refused for good is told once, with the reason and help.
    this.c.onPurchaseRefused((r) => this.econ.tellRefused(r));
    // P7-14 review M4: a player new in this version has nothing to compare: no "What's new" for them.
    if (!this.c.state.tutorial.done) markWhatsNewSeen();
    // Report section 5 step 8 (growth 8): notifications stay off until the player says yes. Money audit 2026-12-08
    // M-33 (G-03): the question comes at moments of value, up to three times and never twice in a week: the first
    // long upgrade, the first raid on the village, the first Alliance War attack (`reminderAsk.ts`).
    this.c.onEvents((events) => {
      if (events.some((e) => e.kind === 'upgrade_start' && e.seconds > 3600)) window.setTimeout(() => void this.askNotificationsAt('long_upgrade'), 1200);
      if (events.some((e) => e.kind === 'grove_attack')) window.setTimeout(() => void this.askNotificationsAt('alliance_war'), 1200);
    });
    this.bus.on('select', (id) => {
      this.selectedId = id;
      this.temperDraft = null;
      this.renderSheet();
    });
    this.bus.on('placement:changed', ({ active, valid }) => {
      this.placementActive = active;
      this.placeBar.hidden = !active;
      this.bottomBar.hidden = active;
      this.rail.hidden = active;
      this.placeOk.disabled = !valid;
      if (active) this.sheet.hidden = true;
    });
    this.bus.on('toast', ({ text, kind }) => this.toast(text, kind));
    this.bus.on('placement:buy', (p) => void this.buyAndPlace(p.buildingType, p.x, p.y));
    window.setInterval(() => this.everySecond(), 1000);
    window.setInterval(() => {
      if (this.showFps) this.fpsEl.textContent = i18nText("ui.fps_1912a77d6b", { arg1: Math.round(this.deps.getFps()) });
    }, 500);
    this.refresh();
    // Home-screen shortcuts (manifest `shortcuts`, retention audit G23): ./?open=daily|army|store|news.
    const shortcut = new URLSearchParams(location.search).get('open');
    if (shortcut) {
      try {
        const url = new URL(location.href);
        url.searchParams.delete('open');
        history.replaceState(history.state, '', url);
      } catch {
        /* keep the address as it is */
      }
      window.setTimeout(() => this.openShortcut(shortcut), 1500);
    }
  }

  /**
   * P6-17 (playthrough opportunity 1): with the camps empty, Attack offers what needs no standing army or pays
   * without one (the daily drill, a "Try" practice battle) and, beside the retrain countdown, the next Trial tier and a
   * running Bounty or Gauntlet. "Scout anyway" still scouts. Existing labels only.
   */
  private attackTapped(): void {
    const s = this.c.state;
    const empty = Object.values(s.army).every((n) => n <= 0);
    const choices = empty && s.tutorial.done ? this.emptyCampChoices() : [];
    if (!choices.length) return void this.deps.onAttack();
    const body = h('div', { class: 'empty-camp' }, h('p', {}, i18nText("ui.no_warriors_ready_yet_0132a774ac")));
    const ready = this.armyReadyAt();
    if (ready) body.append(h('p', { class: 'muted small' }, h('span', { class: 'chip' }, icon(icons.clock), formatDuration(ready - this.c.now()))));
    const close = this.modal(t('hud.attack'), body, [
      ...choices.map((ch) => ({ label: ch.label, primary: ch.primary, onClick: () => { close(); ch.onClick(); } })),
      { label: t('battle.scoutAnyway'), onClick: () => { close(); this.deps.onAttack(); } },
    ]);
  }

  /** When the training queue fills the camps again (null: nothing training). */
  private armyReadyAt(): number | null {
    const q = this.c.state.training;
    return q.length ? Math.max(...q.map((x) => x.endsAt)) : null;
  }

  /** P6-17: what to do with empty camps (shared by the Attack button and the result screen). */
  emptyCampChoices(): { label: string; primary?: boolean; onClick(): void }[] {
    const s = this.c.state;
    const gd = localizedData(this.c.data);
    const now = this.c.now();
    const out: { label: string; primary?: boolean; onClick(): void }[] = [];
    if (this.deps.onDrill && gd.daily.drill && Object.keys(drillArmy(s, gd)).length && drillAvailable(s, now, gd)) out.push({ label: t('drill.button'), primary: true, onClick: () => this.deps.onDrill?.() });
    const tryTroop = Object.keys(lastAttackArmy(s) ?? {}).find((tt) => gd.troops[tt]) ?? Object.keys(gd.troops).find((tt) => troopUnlock(s, tt, gd).unlocked);
    if (tryTroop && housingCapacity(s, gd) > 0) out.push({ label: i18nText("ui.try_85d6c0718c"), onClick: () => this.deps.onPractice(practiceArmy(s, tryTroop, gd)) });
    if (this.armyReadyAt()) {
      const next = attemptTier(s.trials, hallLevel(s, gd), gd);
      out.push({ label: i18nText("ui.scout_tier_8fde370df8", { arg1: next }), onClick: () => this.openTrials() });
      if (goalEventViews(s, now, gd).some((v) => v.ladder.some((l) => !l.paid))) out.push({ label: i18nText("ui.attack_the_bounty_fortress_0d8fd46d63"), onClick: () => this.daily.openEvents() });
    }
    return out;
  }

  /** Open a panel named by a home-screen shortcut or an app link (after the tutorial; never during a battle). */
  openShortcut(name: string): void {
    if (!this.c.state.tutorial.done || document.getElementById('battle-hud')?.hidden === false) return;
    if (name === 'daily') this.daily.openDaily();
    else if (name === 'army') this.openTraining();
    else if (name === 'store') this.econ.openStore();
    else if (name === 'news') this.openNews();
  }

  // ------------------------------------------------------------ skeleton

  private buildSkeleton(): void {
    const top = h('div', { class: 'hud-top' });
    for (const k of ['acorns', 'dew'] as ResourceKind[]) {
      const amt = h('span', { class: 'res-amt' });
      const cap = h('span', { class: 'res-cap' });
      const fill = h('i');
      const pill = h('div', { class: `res res-${k}`, title: RES_LABEL[k] }, icon(icons[k as 'acorns' | 'dew'], 'res-icon'), h('div', { class: 'res-body' }, amt, h('div', { class: 'res-bar' }, fill), cap));
      // On a touch screen the title never shows: a tap on a pill in debt explains it.
      pill.addEventListener('click', () => this.explainDebt(k));
      top.append(pill);
      this.resEls.set(k, { amt, bar: fill, cap });
    }
    const moonAmt = h('span', { class: 'res-amt' });
    // Beast Mode UX-06: a real button (keyboard and screen readers), named with the amount and what it opens.
    const moonBtn = h('button', { class: 'res res-moonstones', type: 'button', 'data-id': 'jade', title: i18nText("ui.jade_tap_for_the_store_92edb2dd88") }, icon(icons.moonstones, 'res-icon'), h('div', { class: 'res-body', 'aria-hidden': 'true' }, moonAmt), h('span', { class: 'res-plus', 'aria-hidden': 'true' }, '+'));
    moonBtn.addEventListener('click', () => (this.c.state.resources.moonstones < 0 ? this.explainDebt('moonstones') : this.econ.openStore()));
    top.append(moonBtn);
    this.resEls.set('moonstones', { amt: moonAmt, bar: h('i'), cap: null });
    this.buildersEl = h('span', { class: 'res-amt' });
    // P6-12: the builders pill opens the builder panel (artisans and the garrison crew, each a named queue).
    this.crewEl = h('span', { class: 'crew-badge', hidden: true, 'aria-hidden': 'true' });
    top.append(h('button', { class: 'res res-builders', type: 'button', 'data-id': 'builders', title: i18nText("ui.free_village_artisans_747cc3abe1"), 'aria-label': i18nText("ui.free_village_artisans_747cc3abe1"), onclick: () => this.openBuilders() }, icon(icons.beaver, 'res-icon'), h('div', { class: 'res-body' }, this.buildersEl), this.crewEl));
    this.trophiesEl = h('span', { class: 'res-amt' });
    // P6-14: a real button with a label (it was a div with a click handler).
    const trophyBtn = h('button', { class: 'res res-trophies', type: 'button', 'data-id': 'honor', title: i18nText("ui.honor_22ea092e76"), 'aria-label': i18nText("ui.honor_22ea092e76") }, icon(icons.leaf, 'res-icon'), h('div', { class: 'res-body' }, this.trophiesEl));
    trophyBtn.addEventListener('click', () => this.openLeague());
    top.append(trophyBtn);
    this.shieldEl = h('span', { class: 'res-amt' });
    this.shieldBox = h('div', { class: 'res res-shield', title: i18nText("ui.shield_no_raids_until_it_runs_out_66720696b4") }, icon(icons.shield, 'res-icon'), h('div', { class: 'res-body' }, this.shieldEl));
    top.append(this.shieldBox);
    // Retention audit G17: News and messages.
    this.newsBadge = h('span', { class: 'badge' });
    this.newsBadge.hidden = true;
    this.newsBtn = h('button', { class: 'res res-news', type: 'button', 'data-id': 'news', 'aria-label': t('news.title'), title: t('news.title'), onclick: () => this.openNews() }, icon(icons.letter, 'res-icon'), this.newsBadge);
    top.append(this.newsBtn);
    this.netPill = h('button', { class: 'net-pill', type: 'button', title: i18nText("ui.online_play_17a5942b34"), onclick: () => this.openSettings(true) });
    this.netPill.hidden = !this.deps.connection.enabled;
    top.append(this.netPill);

    this.unlocksEl = h('button', { class: 'unlocks', type: 'button', onclick: () => this.openUnlocks() });
    // Events live in the rail (re-audit design item 4): its pill shows the countdown.
    this.eventChip = h('span', { class: 'rail-pill' });
    try {
      this.railCollapsed = localStorage.getItem('tk.railCollapsed') === '1';
    } catch {
      /* storage blocked: expanded */
    }
    // The Keep-unlock preview is a one-line chip the player can dismiss (until the next Keep level); the full list is
    // on the Keep's sheet.
    const unlockX = h('button', { class: 'unlock-x', type: 'button', 'aria-label': i18nText("ui.hide_the_keep_unlock_preview_0ba3672b67"), onclick: () => this.dismissUnlockChip() }, icon(icons.close));
    this.unlockChip = h('div', { class: 'unlock-chip' }, this.unlocksEl, unlockX);
    this.toasts = h('div', { class: 'toasts', 'aria-live': 'polite' });
    this.fpsEl = h('div', { class: 'fps' });
    this.fpsEl.hidden = !this.showFps;

    this.bottomBar = h(
      'div',
      { class: 'hud-bottom' },
      h(
        'div',
        { class: 'group' },
        h('button', { class: 'round-btn', type: 'button', 'data-id': 'settings', 'aria-label': t('hud.settings'), onclick: () => this.openSettings() }, icon(icons.gear)),
        h('button', { class: 'round-btn', type: 'button', 'data-id': 'log', 'aria-label': t('hud.battleLog'), onclick: () => this.openLog() }, icon(icons.scroll), this.logBadge),
        h('button', { class: 'round-btn', type: 'button', 'data-id': 'army', 'aria-label': t('hud.army'), onclick: () => this.openTraining() }, icon(icons.troops), this.armyPill),
      ),
      h(
        'div',
        { class: 'group' },
        h('button', { class: 'round-btn big attack', type: 'button', 'data-id': 'attack', 'aria-label': t('hud.attack'), onclick: () => this.attackTapped() }, icon(icons.swords), h('span', {}, t('hud.attack'))),
        h('button', { class: 'round-btn big build', type: 'button', 'data-id': 'build', 'aria-label': t('hud.build'), onclick: () => this.openShop() }, icon(icons.hammer), h('span', {}, t('hud.build'))),
      ),
    );

    this.placeOk = h('button', { class: 'round-btn ok', type: 'button', 'aria-label': i18nText("ui.place_here_6c8bd5460b"), onclick: () => this.bus.emit('placement:confirm') }, icon(icons.check));
    this.placeBar = h(
      'div',
      { class: 'place-bar' },
      h('button', { class: 'round-btn cancel', type: 'button', 'aria-label': i18nText("ui.cancel_19766ed6cc"), onclick: () => this.bus.emit('placement:cancel') }, icon(icons.close)),
      h('div', { class: 'place-hint' }, i18nText("ui.drag_the_building_or_tap_where_it_shou_d9096f4125")),
      this.placeOk,
    );
    this.placeBar.hidden = true;

    this.sheet = h('div', { class: 'sheet' });
    this.sheet.hidden = true;
    this.sheet.addEventListener('pointerdown', () => (this.sheetPressed = true));
    const release = () => window.setTimeout(() => (this.sheetPressed = false), 80);
    this.sheet.addEventListener('pointerup', release);
    this.sheet.addEventListener('pointercancel', release);
    this.sheet.addEventListener('pointerleave', release);
    this.modalRoot = h('div', { class: 'modal-root' });

    this.objectiveChip = h('button', { class: 'objective-chip', type: 'button', hidden: true, onclick: () => this.objectiveAction?.() }) as HTMLButtonElement;
    const head = h('div', { class: 'hud-head' }, top, h('div', { class: 'head-row' }, this.objectiveChip, this.unlockChip), this.toasts);
    const railBtn = (label: 'Daily' | 'Store' | 'Events' | 'Pass' | 'Goals' | 'Alliance' | 'Friends' | 'Trials', ic: string, onClick: () => void, extra?: HTMLElement) => {
      const badge = h('span', { class: 'badge' });
      badge.hidden = true;
      this.railBadges[label] = badge;
      const b = h('button', { class: 'round-btn', type: 'button', 'data-id': label.toLowerCase(), 'aria-label': t(`rail.${label}`), title: t(`rail.${label}`), onclick: onClick }, icon(ic), badge, extra ?? null);
      this.railBtns[label] = b;
      return b;
    };
    // Collapsible (re-audit design item 4): folded, one button shows how many things are waiting.
    this.railToggle = h('button', { class: 'round-btn rail-toggle', type: 'button', onclick: () => this.toggleRail() }, h('span', { class: 'rail-caret', 'aria-hidden': 'true' }), h('span', { class: 'badge' })) as HTMLButtonElement;
    const rail = h(
      'div',
      { class: 'side-rail' },
      this.railToggle,
      railBtn('Daily', icons.chest, () => this.daily.openDaily()),
      railBtn('Store', icons.moonstones, () => this.econ.openStore(activeOffers(this.c.state, this.c.now()).length ? 'offers' : 'moonstones')),
      railBtn('Events', icons.clock, () => this.daily.openEvents(), this.eventChip),
      railBtn('Pass', icons.lantern, () => this.econ.openPass()),
      railBtn('Goals', icons.star, () => this.econ.openGoals()),
      railBtn('Alliance', icons.grove, () => void this.grove().then((g) => g?.open())),
      railBtn('Friends', icons.friends, () => void this.friendsPanel().then((f) => f?.open())),
      railBtn('Trials', icons.trials, () => this.openTrials()),
    );
    this.rail = rail;
    this.root.append(head, rail, this.fpsEl, this.bottomBar, this.placeBar, this.sheet, this.modalRoot);
  }

  /** P6-14: once per device and button, a label beside a rail button that just appeared. */
  private introduceRailButton(label: string, b: HTMLElement): void {
    let seen: string[];
    try {
      seen = JSON.parse(localStorage.getItem('tk.railSeen') ?? '[]') as string[];
    } catch {
      return;
    }
    // A village that already had the button when this shipped (the first look) learns nothing new.
    if (!this.railIntroReady) {
      if (!seen.includes(label)) seen.push(label);
      try {
        localStorage.setItem('tk.railSeen', JSON.stringify(seen));
      } catch {
        /* blocked */
      }
      return;
    }
    if (seen.includes(label)) return;
    seen.push(label);
    try {
      localStorage.setItem('tk.railSeen', JSON.stringify(seen));
    } catch {
      return;
    }
    const tip = h('span', { class: 'rail-intro', 'aria-hidden': 'true' }, t(`rail.${label}`));
    b.append(tip);
    window.setTimeout(() => tip.remove(), 4500);
  }

  /** Set after the first rail update, so buttons a village already has are not introduced again. */
  private railIntroReady = false;

  /** A negative balance is a refund debt, repaid from future income. */
  private explainDebt(k: ResourceKind): void {
    const v = this.c.state.resources[k];
    if (v < 0) this.toast(t('res.debt', { amount: formatNumber(-v), resource: RES_LABEL[k] }), 'info');
  }

  // ------------------------------------------------------------ refresh

  private tutorialWasDone = false;
  /** G-03: the raid moment needs no more checks this session (asked, or reminders already on). */
  private raidAskDone = false;

  /**
   * The contextual notifications question (G-03): never during the tutorial, never while a dialog is open, at most
   * once per moment and three times in all, a week apart (`reminderAsk.ts`). Off until the player says yes.
   */
  private async askNotificationsAt(moment: ReminderMoment): Promise<void> {
    if (!this.c.state.tutorial.done || this.deps.prefs.get('reminders')) return;
    if (document.querySelector('.modal-root .modal')) return;
    if (!takeReminderAsk(browserStore, moment, Date.now())) return;
    if (moment === 'village_raid') this.raidAskDone = true;
    const yes = await this.confirm(
      moment === 'long_upgrade' ? i18nText("ui.a_nudge_when_it_finishes_e209c0825a") : i18nText("ui.notifications_and_healthy_play_a7de3df350"),
      i18nText("ui.kagemura_can_tell_you_when_the_timers__b8761751d2"),
      i18nText("ui.yes_remind_me_5c3b401d5b"),
      false,
      i18nText("ui.no_thanks_49780701dc"),
    );
    if (!yes) return;
    this.deps.prefs.set('reminders', true);
    await this.deps.onRemindersEnabled();
  }

  /**
   * The age band: the store's signal first, then the game's neutral screen. Report section 5 step 7 (compliance
   * C01): where the store requires the player to verify their age (Play in US states with an app-store age
   * law), the game says so and does not ask its own question instead.
   */
  async askAge(why: string): Promise<AgeBand | null> {
    const signal = await storeAgeSignal();
    if (signal.kind === 'band') return signal.band;
    if (signal.kind === 'verify') {
      this.modal(
        i18nText("ui.verify_your_age_5c126194cb"),
        h('p', {}, signal.store === 'play' ? i18nText("ui.where_you_live_google_play_confirms_ag_e48561a563") : i18nText("ui.where_you_live_the_app_store_confirms__a1a091a595")),
      );
      return null;
    }
    return askAgeBand({ c: this.c, modal: (...a) => this.modal(...a) }, why);
  }

  /**
   * The age question after the tutorial (economy E02). "Not now" brings it back rarely (askAgain.ts: three times in
   * all, three days apart), never over another dialog or a battle; nothing is offered to an unknown age meanwhile.
   */
  private async askAgeAfterTutorial(): Promise<void> {
    const KEY = 'tk.ageAskedAfterTutorial';
    const s = this.c.state;
    if (!s.tutorial.done || bandFromProfile(s.profile) || s.profile.under18 !== null) return;
    const now = Date.now();
    try {
      const rec = parseAskRecord(localStorage.getItem(KEY), now);
      if (!shouldAskAge(rec, now)) {
        // The legacy flag becomes a dated record, so the next start can tell when it was asked.
        if (localStorage.getItem(KEY) === '1') localStorage.setItem(KEY, JSON.stringify(rec));
        return;
      }
      // Never on top of another dialog (a result screen, the daily chest) or a battle: try again shortly.
      if (document.querySelector('.modal-root .modal-backdrop:not(.out)') || document.getElementById('battle-hud')?.hidden === false) return void window.setTimeout(() => this.askAgeAfterTutorial(), 15000);
      localStorage.setItem(KEY, JSON.stringify({ count: (rec?.count ?? 0) + 1, last: now }));
    } catch {
      return; // no storage: never nag on every start
    }
    const band = await this.askAge(i18nText("ui.you_finished_the_training_please_enter_77063a1caf"));
    if (band && !bandFromProfile(this.c.state.profile)) this.c.dispatch({ type: 'setProfile', under18: band !== 'adult', ageBand: band });
  }

  private refresh(): void {
    const s = this.c.state;
    const gd = localizedData(this.c.data);
    const cap = capacity(s, gd);
    for (const [k, el] of this.resEls) {
      const v = s.resources[k];
      const pill = el.amt.closest<HTMLElement>('.res');
      // A refunded purchase whose resources were already spent leaves a debt (a negative balance): say what it is.
      pill?.classList.toggle('debt', v < 0);
      if (k === 'moonstones') pill?.setAttribute('aria-label', v < 0 ? t('res.debt', { amount: formatNumber(-v), resource: RES_LABEL[k] }) : t('res.jadeOpenStore', { n: formatNumber(v) }));
      if (v < 0) {
        el.amt.textContent = t('res.owed', { amount: formatNumber(-v) });
        pill?.setAttribute('title', t('res.debt', { amount: formatNumber(-v), resource: RES_LABEL[k] }));
        if (el.cap) el.cap.textContent = '';
        continue;
      }
      if (pill && k !== 'moonstones') pill.setAttribute('title', RES_LABEL[k]);
      // P6-08: a gain (a claim, a raid's loot, a collect) counts up on the pill, with a light haptic.
      const prev = this.lastRes[k];
      this.lastRes[k] = v;
      if (prev !== undefined && v > prev && !reducedMotion()) this.countPill(el.amt, prev, v, pill);
      else if (!this.pillCounting.has(el.amt)) el.amt.textContent = formatNumber(v);
      if (el.cap) {
        el.cap.textContent = `/ ${formatCompact(cap[k])}`;
        el.bar.style.width = `${Math.min(100, (s.resources[k] / Math.max(1, cap[k])) * 100)}%`;
        el.bar.parentElement!.classList.toggle('full', s.resources[k] >= cap[k]);
      }
    }
    // P6-08: a finished upgrade gets a haptic (the levels across the village went up).
    const levels = s.buildings.reduce((a, b) => a + b.level, 0);
    if (this.lastLevels !== null && levels > this.lastLevels) uiArt.haptic('success');
    this.lastLevels = levels;
    const bs = builderStatus(s, gd, this.c.now());
    this.buildersEl.textContent = `${bs.free}/${bs.total}`;
    this.updateCrew();
    this.trophiesEl.textContent = String(s.trophies);
    this.updateShield();
    this.updateRail();
    this.updateBadges();
    this.renderUnlockChip();
    this.renderObjective();
    this.renderSheet();
    this.checkUnlocks();
  }

  private lastRes: Partial<Record<ResourceKind, number>> = {};
  private lastLevels: number | null = null;
  private pillCounting = new Set<HTMLElement>();

  /** Count a resource pill up from `from` to `to` (~0.6 s, ease out); the pill pulses once. */
  private countPill(el: HTMLElement, from: number, to: number, pill: HTMLElement | null): void {
    this.pillCounting.add(el);
    uiArt.haptic('light');
    pill?.classList.remove('gain');
    void pill?.offsetWidth;
    pill?.classList.add('gain');
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 600);
      el.textContent = formatNumber(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
      else {
        this.pillCounting.delete(el);
        el.textContent = formatNumber(this.lastRes[[...this.resEls].find(([, x]) => x.amt === el)?.[0] as ResourceKind] ?? to);
      }
    };
    requestAnimationFrame(step);
  }

  /** P6-08: what is true now, in the shape the device remembers. */
  private milestoneMarks(): MilestoneMarks {
    const s = this.c.state;
    const gd = this.c.data;
    const keep = hallLevel(s, gd);
    return { league: leagueFor(s.trophies, gd).id, keep, hero: Boolean(heroAtKeep(keep, gd)), temper: keep >= (gd.battle.temper?.unlockKeep ?? Infinity) };
  }

  private milestoneWaiters: (() => void)[] = [];

  /** Run `fn` now, or once the milestone cards that are due have been shown. */
  private afterMilestones(fn: () => void): void {
    this.checkMilestones();
    // Review M1: cards that are due but waiting for a dialog or a battle to close still go first.
    const due = this.c.state.tutorial.done && milestonesDue(loadMarks(), this.milestoneMarks()).length > 0;
    if (this.ceremonyBusy || due) this.milestoneWaiters.push(fn);
    else fn();
  }

  /** P6-08 (UIS-06): a card for a league change, each Keep level, the hero's arrival and tempering (once each, by device). */
  private checkMilestones(): boolean {
    const s = this.c.state;
    if (this.ceremonyBusy || !s.tutorial.done) return false;
    const now = this.milestoneMarks();
    const seen = loadMarks();
    const due = milestonesDue(seen, now);
    if (!seen || !due.length) {
      if (!seen || JSON.stringify(seen) !== JSON.stringify(now)) saveMarks(now);
      return false;
    }
    if (document.getElementById('battle-hud')?.hidden === false || this.modalRoot.querySelector('.modal-backdrop:not(.out)')) return false;
    const gd = localizedData(this.c.data);
    const cards: Milestone[] = [];
    for (const kind of due) {
      if (kind === 'keep') {
        const items = hallUnlocks(now.keep - 1, gd);
        const hall = s.buildings.find((b) => buildingDef(gd, b.type).category === 'hall');
        cards.push({ title: t('milestone.keep', { level: now.keep }), icons: [hall ? this.deps.thumbnail(hall.type) : null], lines: items.slice(0, 3).map((u) => this.unlockText(u)), button: hall ? { label: i18nText("ui.go_to_clan_keep_4d567aa33e"), onClick: () => this.selectAndFocus(hall.id) } : undefined });
      } else if (kind === 'hero') {
        const hero = heroAtKeep(now.keep, gd);
        const def = hero ? gd.battle.heroes?.[hero.id] : undefined;
        if (def) cards.push({ title: t('milestone.hero', { name: def.name }), icons: [this.deps.troopThumb(hero!.id)], lines: [def.description], button: { label: t('unlock.train'), onClick: () => this.openTraining() } });
      } else if (kind === 'temper') {
        cards.push({ title: t('temper.title'), lines: [t('codex.temperRule', { level: gd.battle.temper?.unlockKeep ?? now.keep })] });
      } else {
        const order = gd.ranks.leagues.map((l) => l.id);
        const up = order.indexOf(now.league) > order.indexOf(seen.league);
        const name = gd.ranks.leagues.find((l) => l.id === now.league)?.name ?? now.league;
        cards.push({ title: t(up ? 'milestone.promoted' : 'milestone.demoted', { league: name }), button: { label: i18nText("ui.honor_22ea092e76"), onClick: () => this.openLeague() } });
      }
    }
    saveMarks(now);
    if (!cards.length) return false;
    this.ceremonyBusy = true;
    const next = (i: number): void => {
      if (i >= cards.length) {
        this.ceremonyBusy = false;
        const waiting = this.milestoneWaiters.splice(0);
        for (const fn of waiting) fn();
        return;
      }
      void showMilestone(this.modalRoot, cards[i]).then(() => next(i + 1));
    };
    next(0);
    return true;
  }

  /** Retention audit G22: a short ceremony for each warrior that became trainable (unlockCeremony.ts). */
  private ceremonyBusy = false;
  private checkUnlocks(): void {
    const s = this.c.state;
    if (this.checkMilestones()) return;
    if (this.ceremonyBusy || !s.tutorial.done) return;
    const gd = localizedData(this.c.data);
    const now = Object.keys(gd.troops).filter((id) => troopUnlock(s, id, gd).unlocked);
    const known = loadKnown();
    const added = newUnlocks(known, now);
    if (!known || !added.length) {
      if (!known || now.length !== known.length) saveKnown(now);
      return;
    }
    // A calm moment only: never over a battle, a dialog or the tutorial bubble's raid.
    if (document.getElementById('battle-hud')?.hidden === false || this.modalRoot.querySelector('.modal-backdrop:not(.out)')) return;
    this.ceremonyBusy = true;
    saveKnown(now);
    const warriors = added.map((id) => {
      const badge = badgeIdFor(id);
      return { name: unitName(id, gd), badge: badge ? this.deps.warriorIcon(badge) : this.deps.troopThumb(id) };
    });
    void showCeremony(this.modalRoot, warriors, () => this.openTraining()).then(() => {
      this.ceremonyBusy = false;
    });
  }

  /**
   * Progressive disclosure (re-audit design item 4): a new clan sees the free chest and the store; the rest of the
   * rail appears as the player gets to it (Pass, Goals, Events and Alliance after the tutorial or Keep 2, Trials after
   * the first raid, Friends only when online play offers them). Nothing is taken away from a player who has it.
   */
  private updateRail(): void {
    if (!this.railToggle) return;
    const s = this.c.state;
    const keep = hallLevel(s, localizedData(this.c.data));
    const settled = s.tutorial.done || keep >= 2;
    const raided = s.battleLog.some((r) => r.kind === 'attack') || s.trials.best > 0;
    const show: Record<string, boolean> = {
      Daily: true,
      Store: true,
      Events: settled,
      Pass: settled,
      Goals: settled,
      Alliance: settled || s.grove.joined,
      Friends: this.deps.connection.canFriends,
      Trials: raided,
    };
    for (const [label, b] of Object.entries(this.railBtns)) {
      const wasHidden = b.hidden;
      b.hidden = this.railCollapsed || !show[label];
      // P6-14: the first time a rail button appears on this device, its label shows beside it for a few seconds.
      if (wasHidden && !b.hidden && show[label]) this.introduceRailButton(label, b);
    }
    const shown = Object.entries(show).filter(([, v]) => v).length;
    // A rail of one or two buttons needs no fold.
    this.railToggle.hidden = shown <= 2;
    this.railToggle.classList.toggle('collapsed', this.railCollapsed);
    this.railToggle.setAttribute('aria-expanded', String(!this.railCollapsed));
    this.railToggle.setAttribute('aria-label', this.railCollapsed ? i18nText("ui.show_the_side_buttons_b065f035ed") : i18nText("ui.hide_the_side_buttons_9d1fa3c586"));
    if (this.railToggle.hidden && this.railCollapsed) {
      this.railCollapsed = false;
      this.updateRail();
    }
    this.railIntroReady = true;
  }

  private toggleRail(): void {
    this.railCollapsed = !this.railCollapsed;
    try {
      localStorage.setItem('tk.railCollapsed', this.railCollapsed ? '1' : '0');
    } catch {
      /* storage blocked: this session only */
    }
    this.updateRail();
    this.updateBadges();
  }

  /** The Events button's pill: time left on the running event, else when the next starts. */
  private updateEventPill(): void {
    const { text, live, short } = DailyUi.chipParts(this.c.now(), this.c);
    this.eventChip.textContent = short;
    this.eventChip.classList.toggle('live', live);
    this.railBtns.Events?.setAttribute('aria-label', i18nText("ui.events_f1a48ff1d1", { arg1: text }));
    this.railBtns.Events?.setAttribute('title', text);
  }

  private updateBadges(): void {
    const s = this.c.state;
    const gd = localizedData(this.c.data);
    const hl = hallLevel(s, gd);
    const set = (k: string, n: number) => {
      const b = this.railBadges[k];
      if (!b) return;
      b.hidden = n <= 0;
      b.textContent = String(n);
    };
    const campSpace = housingCapacity(s, gd);
    const ready = armyHousing(s.army, gd);
    this.armyPill.hidden = campSpace === 0;
    this.armyPill.textContent = `${ready}/${campSpace}`;
    this.armyPill.classList.toggle('busy', s.training.some((q) => q.endsAt > this.c.now()));
    this.armyPill.classList.toggle('full', ready >= campSpace);
    set('Store', activeOffers(s, this.c.now()).length);
    set('Daily', (chestReady(s, this.c.now(), gd) ? 1 : 0) + (stipendStatus(s, this.c.now(), gd).claimable ? 1 : 0) + (calendarView(s, this.c.now(), hl, gd)?.ready ? 1 : 0));
    const tier = unlockedTier(s, gd);
    const tiersReady = gd.pass.tiers.filter((t) => t.tier <= tier && (!s.pass.claimedFree.includes(t.tier) || (s.pass.premium && !s.pass.claimedPremium.includes(t.tier)))).length;
    const tasksReady = currentTasks(s, hl, gd).filter((t) => !t.claimed && t.progress >= t.target).length;
    set('Pass', tiersReady + tasksReady);
    set('Goals', achievementViews(s, hl, gd).filter((v) => v.claimable).length);
    // P6-14: Events counts the goal events with an unpaid step; the battle log the open rematches.
    set('Events', goalEventViews(s, this.c.now(), gd).filter((v) => v.ladder.some((l) => !l.paid)).length);
    this.logBadge.hidden = !(this.deps.onRematch && rematchable(s, this.c.now(), gd).length);
    const live = raidPhase(this.c.now(), gd);
    if (this.deps.groveSource.kind === 'online') {
      const g = this.deps.groveSource.snapshot();
      set('Alliance', g.joined ? (g.raid.phase === 'live' ? g.raid.attacksLeft : 0) + g.requests.length : 0);
    } else {
      // Art audit F22: a badge only for something waiting (raid attacks, requests), never "join an Alliance".
      set('Alliance', s.grove.joined ? (live.phase === 'live' ? attacksLeft(s, live.week, gd) : 0) + s.grove.requests.length : 0);
    }
    // News sits in the top bar (the rail is full on a short phone); its badge counts only unseen notices.
    const news = unseenNews({ serverNotice: this.deps.connection.server?.notice ?? null, notices: this.deps.connection.notices }, seenNoticeKey());
    this.newsBadge.hidden = news <= 0;
    this.newsBadge.textContent = String(news);
    this.newsBtn.hidden = !(s.tutorial.done || hl >= 2);
    // Folded rail: the toggle carries the total of what its hidden buttons are waiting on.
    const tb = this.railToggle?.querySelector<HTMLElement>('.badge');
    if (tb) {
      const total = Object.entries(this.railBadges).filter(([k, b]) => !b.hidden && this.railBtns[k] && (this.railCollapsed || !this.railBtns[k].hidden)).reduce((a, [, b]) => a + Number(b.textContent || 0), 0);
      tb.hidden = !this.railCollapsed || total <= 0;
      tb.textContent = String(total);
    }
  }

  private static readonly NET_LABEL: Record<string, string> = { off: 'Offline play', connecting: 'Connecting…', online: 'Online', offline: 'No connection', incompatible: 'Update needed', suspended: 'Suspended' };

  /** Shown once per session when the server can no longer check this game (roadmap step 75). */
  private updateNoticeShown = false;

  /**
   * Open the store listing (apps), or fetch the new build and reload (web: save first, wait for the
   * service worker's new version, never reload into the same one; client re-audit item 11).
   */
  private openUpdate(): void {
    const url = this.deps.connection.updateUrl;
    if (url) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    if (Capacitor.isNativePlatform()) {
      // A store build without a listing link: say what to do instead of doing nothing.
      const store = Capacitor.getPlatform() === 'ios' ? i18nText("ui.the_app_store_8768b638e4") : i18nText("ui.google_play_027b168468");
      this.modal(i18nText("ui.update_kagemura_1a67e6e9e1"), h('p', {}, i18nText("ui.open_find_kagemura_and_tap_update_your_7be21c9d34", { arg1: store })), [{ label: i18nText("ui.ok_565339bc4d"), primary: true, onClick: () => this.closeAllModals() }]);
      return;
    }
    const status = h('p', { role: 'status' }, i18nText("ui.saving_your_village_bf9eb8b894"));
    let close = () => {};
    close = this.modal(i18nText("ui.update_kagemura_1a67e6e9e1"), status, []);
    const update = this.deps.updateWebApp ?? (async (before: () => Promise<unknown>) => (await before().catch(() => undefined), location.reload(), 'reloading' as const));
    void update(() => this.c.save(), (text) => (status.textContent = text)).then((r) => {
      if (r === 'reloading') return;
      status.textContent =
        r === 'current'
          ? i18nText("ui.no_newer_version_is_available_here_yet_d4be21c409")
          : i18nText("ui.the_new_version_could_not_be_downloade_beb938b462");
      const foot = h('div', { class: 'modal-foot' }, h('button', { class: 'btn primary', type: 'button', onclick: () => close() }, i18nText("ui.ok_565339bc4d")));
      status.after(foot);
    });
  }

  /**
   * A lazily loaded panel did not arrive. After an update the old chunk is gone from the web host: offer
   * the update/reload path. Otherwise it is the connection: say so (the next tap tries again).
   */
  private panelLoadFailed(error: unknown): void {
    console.warn('Kagemura: a panel could not load', error);
    if (!Capacitor.isNativePlatform() && staleChunkError(error, navigator.onLine !== false)) {
      let close = () => {};
      close = this.modal(i18nText("ui.update_kagemura_1a67e6e9e1"), h('p', {}, t('panel.staleChunk')), [
        { label: i18nText("ui.later_73b6e48a1b"), onClick: () => close() },
        { label: i18nText("ui.reload_bdc090ec61"), primary: true, onClick: () => this.openUpdate() },
      ]);
      return;
    }
    this.toast(t('panel.loadFailed'), 'error');
  }

  private showUpdateNeeded(): void {
    const conn = this.deps.connection;
    const body = h(
      'div',
      {},
      h('p', {}, i18nMessage(conn.lastError || 'A new version of Kagemura is out, and online play needs it.')),
      h('p', { class: 'muted' }, i18nText("ui.online_battles_raids_and_your_alliance_195d4f6719")),
    );
    let close = () => {};
    close = this.modal(i18nText("ui.update_kagemura_1a67e6e9e1"), body, [
      { label: i18nText("ui.later_73b6e48a1b"), onClick: () => close() },
      { label: conn.updateUrl ? i18nText("ui.update_c1c1009d3f") : i18nText("ui.reload_bdc090ec61"), primary: true, onClick: () => this.openUpdate() },
    ]);
  }

  /** Open Friends, looking up a name or code (a friend link). */
  openFriends(search?: string): void {
    void this.friendsPanel().then((f) => f?.open(search));
  }

  private updateNet(): void {
    const conn = this.deps.connection;
    this.updateRail();
    if (conn.status === 'incompatible' && !this.updateNoticeShown) {
      this.updateNoticeShown = true;
      this.showUpdateNeeded();
    }
    this.netPill.hidden = !conn.enabled;
    this.netPill.className = `net-pill ${conn.status}`;
    this.netPill.textContent = i18nLabel(Hud.NET_LABEL[conn.status] ?? conn.status);
    const queued = conn.enabled ? conn.outbox().length : 0;
    // P6-10 (UIS-12): the count only on the pill; the sentence (a keyed plural) is its title.
    if (queued) this.netPill.textContent += ` · ${formatNumber(queued)}`;
    this.netPill.title = queued ? t('sync.pending', { n: queued }) : i18nText("ui.online_play_17a5942b34");
    if (conn.newDefenses > 0) {
      const n = conn.newDefenses;
      conn.newDefenses = 0;
      this.toast(t('toast.raided', { n }), 'info');
    }
  }

  /** Settings section: server address, status, name and the leaderboard. */
  private onlineSection(): HTMLElement {
    const conn = this.deps.connection;
    const wrap = h('div', { class: 'online-settings' });
    const draw = () => {
      clear(wrap);
      const status = h('p', {}, h('span', { class: `net-pill inline ${conn.status}` }, i18nLabel(Hud.NET_LABEL[conn.status] ?? conn.status)), ' ', conn.enabled ? h('span', { class: 'muted small' }, conn.url) : '');
      wrap.append(h('h3', {}, i18nText("ui.online_play_17a5942b34")), status);
      // A test server says so (roadmap step 42): progress there is not the real game's.
      const env = conn.server?.environment;
      if (env && env !== 'production') wrap.append(h('p', { class: 'muted small' }, i18nText("ui.this_is_a_server_for_testing_villages__7c82ee8a8b", { arg1: env })));
      if (conn.server?.notice) wrap.append(h('p', { class: 'store-note' }, conn.server.notice));
      // Beast Mode SAV-13: a device clock far from the server's (online timers and war phases follow the server).
      if (conn.clockWarning !== null) wrap.append(h('p', { class: 'note clock-warning' }, t('net.clockOff', { minutes: Math.abs(conn.clockWarning) })));
      if (!conn.enabled) {
        wrap.append(h('p', { class: 'muted' }, i18nText("ui.you_are_playing_on_your_own_opponents__186479dcf6")));
        // Re-audit: "Play offline" keeps the online account; it can still be deleted from here.
        for (const url of conn.storedAccounts()) wrap.append(this.storedAccountBlock(url, draw));
      } else {
        wrap.append(h('p', { class: 'muted' }, i18nText("ui.real_players_raid_your_village_instead_fbdd011f6d")));
        if (conn.lastError && conn.status !== 'online') wrap.append(h('p', { class: 'note' }, conn.lastError));
        if (conn.status === 'incompatible') wrap.append(h('p', {}, h('button', { class: 'btn primary', type: 'button', onclick: () => this.openUpdate() }, conn.updateUrl ? i18nText("ui.update_kagemura_1a67e6e9e1") : i18nText("ui.reload_to_update_e53356925a"))));
        if (conn.player) {
          const name = h('input', { class: 'text', type: 'text', dir: 'auto', autocomplete: 'nickname', spellcheck: 'false', value: conn.player.name }) as HTMLInputElement;
          name.addEventListener('keydown', (e) => e.stopPropagation());
          const save = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.rename_3064d79a29"));
          save.addEventListener('click', () => {
            // Any script works (names.ts); the server applies the same rules.
            const checked = checkName(name.value);
            if (checked.error) return this.toast(NAME_ERROR_TEXT[checked.error], 'error');
            // C25: the shared contact filter refuses here what the server would refuse.
            if (hasContact(checked.name)) return this.toast(i18nMessage(CONTACT_NAME_REFUSED, true), 'error');
            name.value = checked.name;
            void conn.rename(checked.name).then(
              () => this.toast(i18nText("ui.name_saved_555c2551ec"), 'success'),
              (e: Error) => this.toast(i18nMessage(e.message, true), 'error'),
            );
          });
          wrap.append(h('label', { class: 'muted small' }, i18nText("ui.your_name_in_online_play_b1f7873e6c")), h('div', { class: 'chat-input-row' }, name, save));
          wrap.append(this.leaderboardBlock(false));
          if (conn.canKeepVillage || conn.serverVillage) wrap.append(this.villageBlock());
          wrap.append(this.accountBlock());
        }
        const retry = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.connect_now_f5e732583f"));
        retry.addEventListener('click', () => {
          conn.askAgeAgain();
          conn.askTermsAgain();
          void conn.sync().then(draw);
        });
        if (conn.status !== 'online') wrap.append(h('div', { class: 'actions' }, retry));
      }
      if (conn.enabled) wrap.append(h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => this.chooseServer('off') }, i18nText("ui.play_offline_d0ebc166e0"))));
    };
    draw();
    const unsub = conn.subscribe(draw);
    // Stop listening once the Settings window is gone.
    const obs = new MutationObserver(() => {
      if (!wrap.isConnected) {
        unsub();
        obs.disconnect();
      }
    });
    window.setTimeout(() => obs.observe(document.body, { childList: true, subtree: true }), 0);
    return wrap;
  }

  /** Honor and Power ladders (Settings and, retention audit G15, the Honor panel from the top bar). */
  private leaderboardBlock(open: boolean): HTMLElement {
    const conn = this.deps.connection;
    const board = h('div', { class: 'events' }, i18nText("ui.loading_ba3bbbe10d"));
    // Two ladders: Honor (leagues) and, when the server has it, the Power Ranking (skill, plus a small Keep weight: GT-12 boardPower).
    let which: 'honor' | 'power' = 'honor';
    const hasPower = Boolean(conn.server?.features.includes('power-ranking'));
    const tabs = h('div', { class: 'shop-tabs' });
    const load = () => {
      const port = conn.port;
      if (!port) return;
      board.textContent = i18nText("ui.loading_ba3bbbe10d");
      clear(tabs);
      if (hasPower) {
        for (const [id, label] of [['honor', 'Honor'], ['power', 'Power']] as const) {
          const b = h('button', { type: 'button', class: id === which ? 'on' : '' }, i18nLabel(label));
          b.addEventListener('click', () => {
            which = id;
            load();
          });
          tabs.append(b);
        }
      }
      const row = (rank: number, name: string, sub: string, value: string, chip: Node | null) =>
        h('div', { class: `log-row${name === conn.player?.name ? ' current' : ''}` }, h('div', {}, h('b', {}, i18nText("ui.message_59480bd082", { arg1: rank, arg2: isolateName(name) })), h('div', { class: 'muted small' }, i18nLabel(sub))), h('span', { class: 'chip' }, chip, value));
      const fail = (e: Error) => {
        board.textContent = i18nMessage(e.message, true);
      };
      if (which === 'power') {
        void port.powerLeaderboard(30).then((lb) => {
          clear(board);
          board.append(h('p', { class: 'muted small' }, i18nText("ui.power_is_your_skill_as_an_attacker_plu_e58aae723f")));
          for (const p of lb.players) board.append(row(p.rank, p.name, i18nText("ui.clan_keep_67aaca3532", { arg1: p.hallLevel, arg2: p.grove ? i18nText("ui.message_c4f174b2a5", { arg1: isolateName(p.grove) }) : '' }), String(p.power), null));
          board.append(h('p', { class: 'muted small' }, lb.me ? i18nText("ui.you_are_number_with_power_3a4362c773", { arg1: lb.me.rank, arg2: lb.me.power }) : i18nText("ui.raid_real_players_a_few_times_to_get_o_398b18284f")));
          if (!lb.players.length) board.append(i18nText("ui.nobody_is_on_it_yet_c17b839b29"));
        }, fail);
        return;
      }
      void port.leaderboard(30).then((lb) => {
        clear(board);
        for (const p of lb.players) board.append(row(p.rank, p.name, i18nText("ui.clan_keep_67aaca3532", { arg1: p.hallLevel, arg2: p.grove ? i18nText("ui.message_c4f174b2a5", { arg1: isolateName(p.grove) }) : '' }), String(p.trophies), icon(icons.leaf)));
        if (lb.me) board.append(h('p', { class: 'muted small' }, i18nText("ui.you_are_number_9f4194bd6a", { arg1: lb.me.rank })));
        if (!lb.players.length) board.append(i18nText("ui.nobody_is_ranked_yet_be93671617"));
      }, fail);
    };
    const details = h('details', { class: 'leaderboard' }, h('summary', {}, i18nText("ui.leaderboard_31b4712158")), tabs, board);
    details.addEventListener('toggle', () => {
      if (details.open) load();
    });
    if (open) details.open = true;
    return details;
  }

  /** A ledger reason in words (the codes come from the server: command:<type>, attack:loot, …). */
  /** Switch servers ('' = the built-in setting, 'off' = play offline): the game restarts. */
  private chooseServer(value: string): void {
    Connection.choose(value);
    this.toast(i18nText("ui.restarting_to_switch_servers_b01f958c4c"), 'info');
    void this.c.save().then(() => window.setTimeout(() => location.reload(), 600));
  }

  /** Settings → Advanced → Server address (moved out of the first screen of Settings, re-audit design item 8). */
  private serverAddressBlock(): HTMLElement {
    const conn = this.deps.connection;
    const chosen = Connection.chosen();
    const addr = h('input', { class: 'text', type: 'url', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://your-server.example.com', value: chosen && chosen !== 'off' ? chosen : '' }) as HTMLInputElement;
    addr.addEventListener('keydown', (e) => e.stopPropagation());
    return h(
      'div',
      {},
      h('h4', {}, i18nText("ui.server_address_8be89710b2")),
      // Beast Mode SEC-03: the address field only in builds that allow one (never a store or public web build).
      this.deps.allowServerChoice ? h('div', { class: 'chat-input-row' }, addr, h('button', { class: 'btn ghost', type: 'button', onclick: () => this.chooseServer(addr.value || '') }, i18nText("ui.use_c36d819e7b"))) : null,
      h(
        'div',
        { class: 'actions' },
        conn.enabled ? h('button', { class: 'btn ghost', type: 'button', onclick: () => this.chooseServer('off') }, i18nText("ui.play_offline_d0ebc166e0")) : null,
        chosen ? h('button', { class: 'btn ghost', type: 'button', onclick: () => this.chooseServer('') }, i18nText("ui.use_the_built_in_setting_fa2e4b675f")) : null,
      ),
      h('p', { class: 'muted small' }, i18nText("ui.switching_servers_restarts_the_game_yo_f444e661d9")),
    );
  }

  /** Beast Mode ECO-08: the Keep's Jade finish and top-up confirms repeat the sheet's warning when the army is behind. */
  private keepRushNote(category: string): string | undefined {
    return category === 'hall' && armyBehindKeep(this.c.state, this.c.data) ? t('keep.armyBehind') : undefined;
  }

  static ledgerReason(code: string): string {
    return i18nLabel(ledgerReason(code));
  }

  /** Settings → Online play → Village on the server (beta, roadmap Phase 2). */
  private villageBlock(): HTMLElement {
    const conn = this.deps.connection;
    const sync = conn.village!;
    const box = h('div', { class: 'village-server' }, h('h3', {}, i18nText("ui.village_on_the_server_beta_b06787518d")));
    if (sync.active) {
      box.append(
        h('p', { class: 'muted small' }, i18nText("ui.your_village_is_kept_on_the_server_eve_b6cdd1303f")),
        h('p', { class: 'small' }, sync.pending ? t('sync.pending', { n: sync.pending }) : i18nText("ui.everything_is_sent_5d346762da")),
        sync.refused ? h('p', { class: 'note' }, t('sync.refused', { n: sync.refused })) : '',
      );
      const list = h('div', { class: 'events' }, i18nText("ui.loading_ba3bbbe10d"));
      const ledger = h('details', {}, h('summary', {}, i18nText("ui.recent_changes_f66a12ef4f")), list);
      ledger.addEventListener('toggle', () => {
        if (!ledger.open || !conn.port) return;
        void conn.port.ledger(30).then(
          ({ entries }) => {
            clear(list);
            if (!entries.length) list.append(i18nText("ui.nothing_yet_e056734eff"));
            for (const e of entries) list.append(h('div', { class: 'event' }, h('b', {}, i18nText("ui.message_5b4e0f8bf8", { arg1: e.delta > 0 ? '+' : '', arg2: formatNumber(e.delta), arg3: RES_LABEL[e.resource as keyof typeof RES_LABEL] ?? e.resource })), i18nText("ui.message_cc812bb47e", { arg1: Hud.ledgerReason(e.reason), arg2: i18nDate(e.at) })));
          },
          (e: Error) => {
            list.textContent = i18nMessage(e.message, true);
          },
        );
      });
      box.append(ledger);
      return box;
    }
    const go = (how: 'new' | 'move') => async () => {
      const ok = await this.confirm(
        how === 'move' ? i18nText("ui.move_this_village_to_the_server_105025832f") : i18nText("ui.start_a_new_village_on_the_server_28dc01ebc3"),
        how === 'move'
          ? i18nText("ui.your_village_moves_to_the_server_as_it_2d77c66171")
          : i18nText("ui.this_starts_a_new_village_that_is_kept_b4547637b3"),
        how === 'move' ? i18nText("ui.move_it_71ae3bd488") : i18nText("ui.start_a_new_one_ff556273e1"),
        false,
        i18nText("ui.not_now_a0e63d7c71"),
      );
      if (!ok) return;
      try {
        await sync.enable(how);
        this.toast(how === 'move' ? i18nText("ui.your_village_is_now_kept_on_the_server_6d77528b70") : i18nText("ui.your_new_village_is_kept_on_the_server_1e22ec44a1"), 'success');
        this.closeAllModals();
      } catch (e) {
        this.toast(i18nMessage((e as Error).message, true), 'error');
      }
    };
    const canMove = Boolean(conn.server?.features.includes('village-import'));
    const move = h('button', { class: 'btn primary', type: 'button' }, i18nText("ui.move_this_village_to_the_server_900cbef735"));
    move.addEventListener('click', () => void go('move')());
    const start = h('button', { class: 'btn ghost', type: 'button' }, canMove ? i18nText("ui.start_a_new_one_there_77ff065ea4") : i18nText("ui.start_a_village_on_the_server_b47dac674d"));
    start.addEventListener('click', () => void go('new')());
    const refused = conn.villageMoveRefused;
    box.append(h('p', { class: 'muted small' }, i18nText("ui.keep_your_village_on_the_server_so_it__29cfb9c929")));
    if (refused) box.append(h('p', { class: 'note' }, i18nText("ui.the_server_could_not_take_this_village_a7da1f3a5b", { arg1: refused })));
    box.append(h('div', { class: 'actions' }, canMove && !refused ? move : null, start));
    return box;
  }

  /**
   * Settings → Online play → Account: the Player ID (for support and the web
   * deletion form) and in-game account deletion (Apple 5.1.1(v)).
   */
  private accountBlock(): HTMLElement {
    const conn = this.deps.connection;
    const id = conn.player?.id ?? '';
    const idBox = h('input', { class: 'text mono', type: 'text', readonly: true, value: id, 'aria-label': i18nText("ui.player_id_c3e96fa625") }) as HTMLInputElement;
    idBox.addEventListener('focus', () => idBox.select());
    const copy = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.copy_e21f935f11"));
    copy.addEventListener('click', () => {
      idBox.select();
      const done = () => this.toast(i18nText("ui.player_id_copied_a61174f878"), 'success');
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(id).then(done, () => this.toast(i18nText("ui.select_the_id_and_copy_it_67e7724e57"), 'info'));
      else this.toast(i18nText("ui.select_the_id_and_copy_it_67e7724e57"), 'info');
    });
    const del = h('button', { class: 'btn danger', type: 'button' }, i18nText("ui.delete_online_account_6dcd1e6d49"));
    del.addEventListener('click', () => void this.deleteOnlineAccount());
    const webForm = `${conn.url}/account/delete?lang=${language().code}`;
    // Re-audit: a one-time code proves a web deletion request is yours; other devices can be signed out.
    const codeBox = h('div', {});
    const getCode = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.get_a_deletion_code_a28c696059"));
    getCode.addEventListener('click', () => void conn.deletionCode().then((c) => this.showDeletionCode(codeBox, c, webForm), (e: Error) => this.toast(i18nMessage(e.message, true), 'error')));
    const others = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.sign_out_other_devices_2e75111bfa"));
    others.addEventListener('click', () => void this.signOutOthers());
    // Backend A16: sign out just this device (refused while it holds the account's last key).
    const signOutHere = h('button', { class: 'btn ghost', type: 'button', 'data-id': 'sign-out-device' }, t('account.signOutDevice'));
    signOutHere.addEventListener('click', () => void this.signOutDevice());
    const noticesBox = h('div', {});
    // Blocked players (blocked from Alliance chat or the member list), with Unblock.
    const blockedList = h('div', { class: 'events' });
    const blockedWrap = conn.server?.features.includes('blocks') ? h('div', {}, h('label', { class: 'muted small' }, i18nText("ui.blocked_players_fe9b29c1d3")), blockedList) : null;
    const loadBlocked = () => {
      const port = conn.port;
      if (!port || !blockedWrap) return;
      void port.blocks().then(
        ({ blocked }) => {
          clear(blockedList);
          if (!blocked.length) blockedList.append(h('p', { class: 'muted small' }, i18nText("ui.nobody_to_block_a_player_tap_next_to_t_37d6c6c87e")));
          for (const b of blocked) {
            const un = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.unblock_712da63171"));
            un.addEventListener('click', () => void port.unblock(b.id).then(loadBlocked, (e: Error) => this.toast(i18nMessage(e.message, true), 'error')));
            blockedList.append(h('div', { class: 'log-row' }, h('b', {}, b.name), un));
          }
        },
        (e: Error) => {
          blockedList.textContent = i18nMessage(e.message, true);
        },
      );
    };
    // Linked sign-ins: keep this account on other devices (cloud save), or switch this device to one.
    const signIns = h('div', {});
    const loadLinks = () => {
      const port = conn.port;
      const source = this.deps.signIn;
      if (!port || !source) return;
      conn.prefetchSignInNonce();
      void port.links().then(
        ({ providers, links }) => {
          clear(signIns);
          const here = source.available().filter((p) => providers.includes(p));
          if (!here.length) return;
          signIns.append(h('label', { class: 'muted small' }, i18nText("ui.sign_ins_play_this_account_on_other_de_23318c3689")));
          for (const p of here) {
            const linked = links.some((l) => l.provider === p);
            const name = PROVIDER_NAMES[p];
            const act = h('button', { class: 'btn ghost', type: 'button' }, linked ? i18nText("ui.unlink_b90108da0b") : i18nText("ui.link_520c06d5d8", { arg1: name }));
            act.addEventListener('click', () => {
              const run = linked ? port.unlink(p) : conn.signInNonce(p).then((nonce) => source.obtain(p, nonce)).then((cred) => conn.link(p, cred));
              void run.then(
                () => {
                  this.toast(linked ? i18nText("ui.unlinked_f820616007", { arg1: name }) : i18nText("ui.linked_sign_in_with_it_on_another_devi_b6d645bfe5", { arg1: name }), 'success');
                  loadLinks();
                },
                (e: Error) => this.toast(i18nMessage(e.message, true), 'error'),
              );
            });
            signIns.append(h('div', { class: 'log-row' }, h('b', {}, `${name}${linked ? i18nText("ui.linked_105bbb09b1") : ''}`), act));
          }
          const switchRow = h('div', { class: 'actions' });
          for (const p of here) {
            const b = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.sign_in_with_b39a564eb7", { arg1: PROVIDER_NAMES[p] }));
            b.addEventListener('click', () => void this.switchAccount(p));
            switchRow.append(b);
          }
          signIns.append(h('p', { class: 'muted small' }, i18nText("ui.already_linked_an_account_on_another_d_c06434826d")), switchRow);
        },
        () => clear(signIns),
      );
    };
    const details = h(
      'details',
      { class: 'account-settings' },
      h('summary', {}, i18nText("ui.account_7e1b0d5641")),
      h('label', { class: 'muted small' }, i18nText("ui.player_id_for_support_and_for_deletion_209a9b611c")),
      h('div', { class: 'chat-input-row' }, idBox, copy),
      signIns,
      blockedWrap,
      h('p', { class: 'muted small' }, i18nText("ui.deleting_your_online_account_removes_y_9f80508479")),
      h('div', { class: 'actions' }, del),
      h('p', { class: 'muted small' }, i18nText("ui.deleting_from_another_device_or_the_we_2bf7af1665"), h('a', { href: webForm, target: '_blank', rel: 'noopener' }, webForm), i18nText("ui.it_works_once_for_30_days_e3dbd93a8a")),
      conn.server?.features.includes('deletion-codes') ? h('div', { class: 'actions' }, getCode) : null,
      codeBox,
      conn.server?.features.includes('sessions') ? h('div', {}, h('p', { class: 'muted small' }, i18nText("ui.lost_a_phone_or_signed_in_somewhere_yo_2e6f84a9c3")), h('div', { class: 'actions' }, others)) : null,
      conn.canSignOutDevice ? h('div', {}, h('p', { class: 'muted small' }, t('account.signOutDevice.note')), h('div', { class: 'actions' }, signOutHere)) : null,
      conn.server?.features.includes('notices') ? h('div', {}, h('label', { class: 'muted small' }, i18nText("ui.messages_from_our_moderators_71bfb2b01a")), noticesBox) : null,
      // Compliance switches 2026-11-14 (A5): adults may let Apple be told about a purchase when asked about a refund.
      consumptionConsentBlock(conn, (m, k) => this.toast(i18nMessage(m, true), k)),
      // Third verification fixes 2026-11-14 (8c): adults may keep their base out of other players' shared replays.
      replayPrivacyBlock(conn, (m, k) => this.toast(i18nMessage(m, true), k)),
    );
    details.addEventListener('toggle', () => {
      if (!details.open) return;
      loadBlocked();
      loadLinks();
      void conn.refreshNotices().then((list) => this.drawNotices(noticesBox, list));
    });
    return details;
  }

  /** Switch this device to the account linked to a sign-in (cloud save). */
  private async switchAccount(provider: import('../../backend/net/protocol').LinkProvider): Promise<void> {
    const source = this.deps.signIn;
    if (!source) return;
    const ok = await this.confirm(
      i18nText("ui.sign_in_with_58d489b70f", { arg1: PROVIDER_NAMES[provider] }),
      i18nText("ui.this_device_will_play_the_account_link_94bfd0ad7e"),
      i18nText("ui.sign_in_bfd402b2f6"),
      false,
      i18nText("ui.not_now_a0e63d7c71"),
    );
    if (!ok) return;
    try {
      const nonce = await this.deps.connection.signInNonce(provider);
      await this.deps.connection.signIn(provider, await source.obtain(provider, nonce));
      this.toast(i18nText("ui.signed_in_as_baa47e175d", { arg1: this.deps.connection.player?.name ?? 'your account' }), 'success');
      this.closeAllModals();
    } catch (e) {
      this.toast(i18nMessage((e as Error).message, true), 'error');
    }
  }

  /** Show a deletion code once, with Copy (re-audit: web deletion needs it). */
  private showDeletionCode(box: HTMLElement, c: { code: string; expiresAt: number }, webForm: string): void {
    clear(box);
    const field = h('input', { class: 'text mono', type: 'text', readonly: true, value: c.code, 'aria-label': i18nText("ui.deletion_code_83fff164f3") }) as HTMLInputElement;
    field.addEventListener('focus', () => field.select());
    const copy = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.copy_e21f935f11"));
    copy.addEventListener('click', () => {
      field.select();
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(c.code).then(() => this.toast(i18nText("ui.deletion_code_copied_071e162788"), 'success'), () => this.toast(i18nText("ui.select_the_code_and_copy_it_3d218c0533"), 'info'));
      else this.toast(i18nText("ui.select_the_code_and_copy_it_3d218c0533"), 'info');
    });
    box.append(
      h('div', { class: 'chat-input-row' }, field, copy),
      h('p', { class: 'muted small' }, i18nText("ui.enter_it_with_your_player_id_on_before_9a8fb4c1c5", { arg1: webForm, arg2: i18nDate(c.expiresAt, {dateStyle: 'medium'}) })),
    );
  }

  private async signOutOthers(): Promise<void> {
    const ok = await this.confirm(i18nText("ui.sign_out_other_devices_0afb167de1"), i18nText("ui.every_other_phone_tablet_or_browser_si_cd0b426f2b"), i18nText("ui.sign_out_others_dd53370b3c"), false, i18nText("ui.cancel_19766ed6cc"));
    if (!ok) return;
    try {
      const n = await this.deps.connection.revokeOtherSessions();
      this.toast(n ? t('sessions.signedOut', { n }) : i18nText("ui.no_other_device_was_signed_in_435c3627cc"), 'success');
    } catch (e) {
      this.toast(i18nMessage((e as Error).message, true), 'error');
    }
  }

  /** Backend A16: sign out this device after a confirm step; the server's 409 (last key) is explained, nothing changes. */
  private async signOutDevice(): Promise<void> {
    const ok = await this.confirm(t('account.signOutDevice.title'), t('account.signOutDevice.body'), t('account.signOutDevice.confirm'), true, i18nText("ui.cancel_19766ed6cc"));
    if (!ok) return;
    try {
      await this.deps.connection.signOutDevice();
      this.toast(t('account.signOutDevice.done'), 'success');
      this.closeAllModals();
    } catch (e) {
      const lastKey = (e as { status?: number }).status === 409;
      // Beast Mode SAV-04: refused while actions or battle reports are still waiting to be sent.
      const pending = e as { code?: string; actions?: number; raids?: number };
      if (pending.code === 'PENDING') this.toast(t('account.signOutDevice.pending', { actions: pending.actions ?? 0, raids: pending.raids ?? 0 }), 'error');
      else this.toast(lastKey ? t('account.signOutDevice.lastKey') : i18nMessage((e as Error).message, true), 'error');
    }
  }

  /** Moderation notices (re-audit, EU DSA): what was decided, why, and how to appeal. */
  private drawNotices(box: HTMLElement, list: import('../../backend/net/protocol').NoticeView[]): void {
    clear(box);
    if (!list.length) {
      box.append(h('p', { class: 'muted small' }, i18nLabel('None.')));
      return;
    }
    for (const n of list) box.append(h('div', { class: `log-row notice${n.read ? '' : ' unread'}` }, h('div', {}, h('div', { class: 'muted small' }, i18nDate(n.at)), h('div', { dir: 'auto' }, i18nMessage(n.text)))));
    const unread = list.filter((n) => !n.read).map((n) => n.id);
    if (unread.length) void this.deps.connection.markNoticesRead(unread).catch(() => undefined);
  }

  /** Retention audit G17: News and messages (newsUi.ts). */
  openNews(): void {
    const conn = this.deps.connection;
    const env = conn.server?.environment;
    const body = newsBody({
      serverNotice: conn.server?.notice ?? null,
      testServer: env && env !== 'production' ? env : null,
      notices: conn.notices,
      refused: conn.village?.refused ?? 0,
      refusedList: conn.refusedActions.map((a) => ({ at: a.at, type: a.type, code: a.code, name: this.refusedSubject(a) })),
      event: DailyUi.chipParts(this.c.now(), this.c).text,
      recent: this.recentToasts,
      online: conn.online,
    });
    markNoticeSeen(conn.server?.notice ?? null);
    markWhatsNewSeen();
    const unread = conn.notices.filter((n) => !n.read).map((n) => n.id);
    if (unread.length) void conn.markNoticesRead(unread).catch(() => undefined);
    this.modal(t('news.title'), body, [], 'normal', () => this.updateBadges());
  }

  /** The building or warrior a refused action was about, by its display name ('' when unknown). */
  private refusedSubject(a: { building?: string; troop?: string }): string {
    const gd = localizedData(this.c.data);
    if (a.building) return gd.buildings[a.building]?.name ?? '';
    if (a.troop) return gd.troops[a.troop]?.name ?? '';
    return '';
  }

  /** GLOBAL-009: actions the server refused because the village changed elsewhere are told once, then listed in News. */
  private refusedTold = 0;
  private tellRefused(): void {
    const n = this.deps.connection.village?.refused ?? 0;
    if (n > this.refusedTold) this.toast(t('sync.refused', { n: n - this.refusedTold }), 'info');
    this.refusedTold = n;
  }

  private toldNotices = new Set<string>();
  /** A new moderation notice is shown once as a toast; all of them are in Settings → Online play → Account. */
  private showNewNotices(): void {
    for (const n of this.deps.connection.notices) {
      if (n.read || this.toldNotices.has(n.id)) continue;
      this.toldNotices.add(n.id);
      this.toast(i18nText("ui.message_d2599d42d8", { arg1: n.kind === 'report_outcome' ? i18nText("ui.about_your_report_40eecac507") : i18nText("ui.from_our_moderators_6bf6a30047"), arg2: i18nMessage(n.text) }), 'info');
    }
  }

  /** "Play offline" left an online account on a server (re-audit): it can still be deleted, connecting just for that. */
  private storedAccountBlock(url: string, redraw: () => void): HTMLElement {
    const conn = this.deps.connection;
    const box = h('div', {});
    const del = h('button', { class: 'btn danger', type: 'button' }, i18nText("ui.delete_online_account_6dcd1e6d49"));
    del.addEventListener('click', () => {
      void this.confirm(i18nText("ui.delete_your_online_account_e06b9e3bf8"), i18nText("ui.your_player_name_shared_base_alliance__b52c6061e4", { arg1: url }), i18nText("ui.delete_account_a2e20a3357"), true).then(async (ok) => {
        if (!ok) return;
        try {
          await conn.deleteStoredAccount(url);
          this.toast(i18nText("ui.your_online_account_was_deleted_a49f28bd02"), 'success');
          redraw();
        } catch (e) {
          this.toast(i18nText("ui.could_not_delete_the_account_77c3c167d5", { arg1: (e as Error).message }), 'error');
        }
      });
    });
    const code = h('button', { class: 'btn ghost', type: 'button' }, i18nText("ui.get_a_deletion_code_a28c696059"));
    code.addEventListener('click', () => void conn.storedDeletionCode(url).then((c) => this.showDeletionCode(box, c, `${url}/account/delete?lang=${language().code}`), (e: Error) => this.toast(i18nMessage(e.message, true), 'error')));
    return h('div', { class: 'account-settings' }, h('p', {}, i18nText("ui.this_device_still_holds_your_online_ac_8b04a785ce"), h('span', { class: 'mono' }, url), i18nText("ui.online_play_is_off_but_the_account_exi_583d9be7a8")), h('div', { class: 'actions' }, del, code), box);
  }

  private async deleteOnlineAccount(): Promise<void> {
    const conn = this.deps.connection;
    const ok = await this.confirm(
      i18nText("ui.delete_your_online_account_e06b9e3bf8"),
      i18nText("ui.your_player_name_shared_base_alliance__2ac437b2e4"),
      i18nText("ui.delete_account_a2e20a3357"),
      true,
    );
    if (!ok) return;
    try {
      await conn.deleteAccount();
    } catch (e) {
      this.toast(i18nText("ui.could_not_delete_the_account_77c3c167d5", { arg1: (e as Error).message }), 'error');
      return;
    }
    this.toast(i18nText("ui.your_online_account_was_deleted_restar_8d14231904"), 'success');
    void this.c.save().then(() => window.setTimeout(() => location.reload(), 1200));
  }

  private updateShield(): void {
    const left = this.c.state.shieldUntil - this.c.now();
    this.shieldBox.hidden = left <= 0;
    if (left > 0) this.shieldEl.textContent = formatDuration(left);
  }

  private everySecond(): void {
    this.updateShield();
    this.updateEventPill();
    this.updateBadges();
    const s = this.c.state;
    const bs = builderStatus(s, localizedData(this.c.data), this.c.now());
    this.buildersEl.textContent = `${bs.free}/${bs.total}`;
    this.updateCrew();
    // G-03: the first raid on the village (offline bot raids are logged at start, online ones when they arrive).
    if (!this.raidAskDone && document.getElementById('battle-hud')?.hidden !== false && s.defenseLog.length > 0) {
      if (this.deps.prefs.get('reminders')) this.raidAskDone = true;
      else void this.askNotificationsAt('village_raid').then(() => undefined);
    }
    if (!this.selectedId || this.sheet.hidden) return;
    if (this.sheetSignature() !== this.sheetSig) this.renderSheet();
    else this.updateSheetLive();
  }

  /** Changes to these values need a full rebuild of the panel; everything else updates in place. */
  private sheetSignature(): string {
    const b = this.c.state.buildings.find((v) => v.id === this.selectedId);
    if (!b) return 'none';
    const now = this.c.now();
    const busy = Boolean(b.upgrade && now < b.upgrade.endsAt);
    const q = busy ? null : upgradeQuote(this.c.state, b.id, localizedData(this.c.data), now);
    const missing = q && !q.ok && q.quote ? Object.keys(missingFor(this.c.state.resources, q.quote.cost)).join() : '';
    // Walls and traps also offer Provisions; towers show their temper (balance audit 2026-11-08).
    const dq = !busy && payableInProvisions(b.type, this.c.data) ? upgradeQuote(this.c.state, b.id, localizedData(this.c.data), now, 'dew') : null;
    // How many collectors are ready (the "Collect all" count) when this sheet is a collector's.
    const ready = buildingDef(this.c.data, b.type).produces ? this.readyCollectors().length : 0;
    return JSON.stringify([b.id, effectiveLevel(b, now), busy, q ? (q.ok ? 'ok' : q.code) : '-', missing, dq ? (dq.ok ? 'ok' : dq.code) : '-', b.temper ?? null, hallLevel(this.c.state, this.c.data), ready > 1 ? ready : 0, this.c.state.hero?.chosen ?? null]);
  }

  /** Update timers and collector amounts without replacing any buttons. */
  private updateSheetLive(): void {
    const b = this.c.state.buildings.find((v) => v.id === this.selectedId);
    if (!b) return;
    const gd = localizedData(this.c.data);
    const now = this.c.now();
    const up = this.sheet.querySelector<HTMLElement>('[data-live="upgrade"]');
    if (up && b.upgrade) {
      const u = b.upgrade;
      const pct = Math.min(100, ((now - u.startedAt) / Math.max(1, u.endsAt - u.startedAt)) * 100);
      (up.querySelector('i') as HTMLElement).style.width = `${pct}%`;
      up.querySelector('span')!.textContent = i18nText("ui.left_12f73d4584", { arg1: u.toLevel === 1 ? i18nText("ui.building_87c5912f2c") : i18nText("ui.upgrading_to_lv_98b4ee1616", { arg1: u.toLevel }), arg2: formatDuration(u.endsAt - now) });
    }
    const col = this.sheet.querySelector<HTMLElement>('[data-live="collector"]');
    if (col) {
      const level = effectiveLevel(b, now);
      const amount = Math.floor(collectorAmount(b, now, gd));
      const cap = collectorCapacity(b, level, gd);
      (col.querySelector('i') as HTMLElement).style.width = `${Math.min(100, (amount / Math.max(1, cap)) * 100)}%`;
      col.querySelector('span')!.textContent = i18nText("ui.ready_7e52cd80b5", { arg1: formatNumber(amount), arg2: formatNumber(cap) });
    }
  }

  // ------------------------------------------------------------ unlock preview

  private unlockText(u: UnlockItem): string {
    const name = buildingDef(localizedData(this.c.data), u.type).name;
    if (u.kind === 'new') return i18nText("ui.new_e0f84879f6", { arg1: name, arg2: u.to > 1 ? ` ×${u.to}` : '' });
    if (u.kind === 'more') return i18nText("ui.build_up_to_now_e9422097ce", { arg1: name, arg2: u.to, arg3: u.from });
    return i18nText("ui.up_to_level_now_60f87e0a6f", { arg1: name, arg2: u.to, arg3: u.from });
  }

  /** One short line, e.g. "+1 Coin Mint, +1 Terraced Farm, higher levels for 4 buildings". */
  private unlockSummary(items: UnlockItem[]): string {
    const gd = localizedData(this.c.data);
    const parts: string[] = [];
    for (const u of items) {
      const name = buildingDef(gd, u.type).name;
      if (u.kind === 'new') parts.push(i18nText("ui.new_7b1eddb0fc", { arg1: name }));
      else if (u.kind === 'more') parts.push(i18nText("ui.message_308af0994c", { arg1: u.to - u.from, arg2: name }));
    }
    const capped = new Set(items.filter((u) => u.kind === 'levelCap').map((u) => u.type)).size;
    const shown = parts.slice(0, 3);
    if (parts.length > 3) shown.push(i18nText("ui.more_fac9b7b214", { arg1: parts.length - 3 }));
    if (capped) shown.push(t('unlocks.capped', { n: capped }));
    const troops = troopCapUnlock(hallLevel(this.c.state, gd), gd);
    if (troops) shown.push(i18nText("ui.troop_level_0526270e0b", { arg1: troops.to }));
    return i18nList(shown);
  }

  /** The Keep level whose unlock chip the player dismissed (the chip comes back for the next level). */
  private unlockDismissed(): number {
    try {
      return Number(localStorage.getItem('tk.unlockChipHidden') ?? 0);
    } catch {
      return 0;
    }
  }

  private dismissUnlockChip(): void {
    try {
      localStorage.setItem('tk.unlockChipHidden', String(hallLevel(this.c.state, localizedData(this.c.data))));
    } catch {
      /* storage blocked: hidden for this session */
    }
    this.unlockChip.hidden = true;
    this.toast(i18nText("ui.the_full_list_of_keep_unlocks_is_on_th_c00d4ce475"), 'info');
  }

  /**
   * One short line (re-audit design item 4: the old two-line banner was truncated mid-word): "Keep Lv 3 · 7 unlocks".
   * Hidden during the tutorial, at the top level and once dismissed for this Keep level.
   */
  private renderObjective(force = false): void {
    const now = this.c.now();
    if (!force && now - this.objectiveAt < 1000) return;
    this.objectiveAt = now;
    const s = this.c.state;
    if (!s.tutorial.done) {
      this.objectiveChip.hidden = true;
      return;
    }
    const data = localizedData(this.c.data);
    const o = nextObjective(advance(s, now, data).state, now, data);
    const name = (type: string) => data.buildings[type]?.name ?? type;
    let ic = icons.star;
    let text = '';
    let action: (() => void) | null = null;
    let chips: HTMLElement | null = null;
    if (o.kind === 'chest') {
      [ic, text, action] = [icons.chest, t('objective.chest'), () => this.daily.openDaily()];
    } else if (o.kind === 'raid') {
      [ic, text, action] = [icons.swords, t('objective.raid'), () => this.deps.onAttack()];
    } else if (o.kind === 'upgrade') {
      [ic, text, action] = [icons.hammer, o.keep ? t('objective.keep', { level: o.toLevel }) : t('objective.upgrade', { building: name(o.type), level: o.toLevel }), () => this.selectAndFocus(o.buildingId)];
    } else if (o.kind === 'save') {
      // P6-05 (UIS-04): the shortfall as cost chips beside the building's name (the sentence ran to 106 characters).
      [ic, text, action] = [icons.acorns, t('objective.upgrade', { building: name(o.type), level: o.toLevel }), () => this.selectAndFocus(o.buildingId)];
      chips = costChips(o.missing);
    } else if (o.kind === 'claim') {
      const where = o.what === 'pass' ? t('rail.Pass') : o.what === 'achievement' ? t('rail.Goals') : null;
      const hall = this.c.state.buildings.find((b) => buildingDef(data, b.type).category === 'hall');
      [ic, text, action] =
        o.what === 'seal'
          ? [icons.star, t('seal.claim', { keep: hallLevel(s, data) }), () => hall && this.selectAndFocus(hall.id)]
          : [icons.star, t('objective.claim', { where: where! }), () => (o.what === 'pass' ? this.econ.openPass() : this.econ.openGoals())];
    } else if (o.kind === 'rematch') {
      [ic, text, action] = [icons.swords, i18nText("ui.settle_the_score_819ad8b9c9"), () => this.openLog()];
    } else if (o.kind === 'goalEvent') {
      [ic, text, action] = [icons.swords, o.goal === 'gauntlet' ? t('events.gauntlet.attack') : o.goal === 'festival' ? t('events.festival.attack') : i18nText("ui.attack_the_bounty_fortress_0d8fd46d63"), () => this.daily.openEvents()];
    } else if (o.kind === 'trial') {
      [ic, text, action] = [icons.leaf, i18nText("ui.scout_tier_8fde370df8", { arg1: o.tier }), () => this.openTrials()];
    } else if (o.kind === 'drill') {
      [ic, text, action] = [icons.swords, t('drill.button'), () => this.deps.onDrill?.()];
    } else if (o.kind === 'research') {
      // Growth 7 follow-up (game-theory batch 2026-11-13): existing translated lines, so every ready language keeps them.
      [ic, text, action] = [icons.star, t('research.lanesFree', { n: o.lanesFree }), () => this.openTraining()];
    } else if (o.kind === 'train') {
      [ic, text, action] = [icons.swords, t('battle.trainFirst'), () => this.openTraining()];
    } else if (o.kind === 'defendSide') {
      [ic, text, action] = [icons.shield, t('objective.defendSide', { point: pointLabel(o.point) }), () => this.openLog()];
    } else if (o.kind === 'builders') {
      [ic, text] = [icons.clock, t('objective.builders', { time: formatDuration(o.freeAt - now) })];
    }
    const sig = `${o.kind}|${text}|${o.kind === 'save' ? JSON.stringify(o.missing) : ''}`;
    this.objectiveChip.hidden = o.kind === 'none';
    this.objectiveAction = action;
    if (sig === this.objectiveSig) return;
    this.objectiveSig = sig;
    clear(this.objectiveChip);
    this.objectiveChip.append(icon(ic), h('span', {}, text));
    if (chips) this.objectiveChip.append(chips);
    if (action) this.objectiveChip.append(h('span', { 'aria-hidden': 'true' }, '▸'));
    this.objectiveChip.disabled = !action;
    this.objectiveChip.setAttribute('aria-label', t('objective.aria', { text }));
  }

  /** P6-05: select a building from the objective chip and bring it into view. */
  private selectAndFocus(id: string): void {
    this.bus.emit('select', id);
    this.bus.emit('camera:focus', { id });
  }

  private renderUnlockChip(): void {
    const s = this.c.state;
    const level = hallLevel(s, localizedData(this.c.data));
    const items = hallUnlocks(level, localizedData(this.c.data));
    clear(this.unlocksEl);
    this.unlockChip.hidden = !s.tutorial.done || !items.length || this.unlockDismissed() >= level;
    if (this.unlockChip.hidden) return;
    const troops = troopCapUnlock(level, localizedData(this.c.data)) ? 1 : 0;
    const n = items.length + troops;
    this.unlocksEl.title = i18nText("ui.clan_keep_lv_unlocks_d1e66d048e", { arg1: level + 1, arg2: this.unlockSummary(items) });
    this.unlocksEl.setAttribute('aria-label', this.unlocksEl.title);
    // Under 400 px the chip is the icon and this count (art audit F14: the top HUD took a third of a 320 px phone).
    this.unlocksEl.append(icon(icons.toadstool), h('span', { class: 'unlock-count', 'aria-hidden': 'true' }, String(n)), h('span', { class: 'unlock-text' }, h('b', {}, i18nText("ui.keep_lv_78a2d3d210", { arg1: level + 1 })), i18nText("ui.message_c2bc2bb606", { arg1: t('unlocks.chip', { n }) }), h('span', { 'aria-hidden': 'true' }, '▸')));
  }

  private openUnlocks(): void {
    const gd = localizedData(this.c.data);
    const level = hallLevel(this.c.state, gd);
    const items = hallUnlocks(level, gd);
    const hall = this.c.state.buildings.find((b) => b.type === hallType(gd));
    const body = h('div', { class: 'unlock-list' });
    if (!items.length) body.append(h('p', {}, i18nText("ui.your_clan_keep_is_at_the_highest_level_18f107aa0d")));
    else {
      body.append(h('p', { class: 'muted' }, i18nText("ui.upgrading_your_clan_keep_to_level_unlo_635a5be9cb", { arg1: level + 1 })));
      const troops = troopCapUnlock(level, gd);
      body.append(h('ul', {}, ...items.map((u) => h('li', {}, this.unlockText(u))), troops ? h('li', {}, i18nText("ui.troop_research_up_to_level_now_fe9cb9e940", { arg1: troops.to, arg2: troops.from })) : ''));
      const next = levelDef(gd, hallType(gd), level + 1);
      if (next) body.append(h('p', { class: 'row' }, i18nLabel('Cost: '), costChips(next.cost, missingFor(this.c.state.resources, next.cost)), h('span', { class: 'chip' }, icon(icons.clock), formatDuration(next.buildSeconds * 1000))));
    }
    const close = this.modal(i18nText("ui.clan_keep_91ed01e772"), body, [
      hall && {
        label: i18nText("ui.go_to_clan_keep_4d567aa33e"),
        primary: true,
        onClick: () => {
          close();
          this.bus.emit('select', hall.id);
          this.bus.emit('camera:focus', { id: hall.id });
        },
      },
    ]);
  }

  // ------------------------------------------------------------ building sheet

  private renderSheet(): void {
    const b = this.c.state.buildings.find((v) => v.id === this.selectedId);
    if (!b || this.placementActive) {
      this.sheet.hidden = true;
      this.sheetSig = '';
      return;
    }
    if (this.sheetPressed && !this.sheet.hidden && this.sheet.dataset.id === b.id) {
      window.setTimeout(() => this.renderSheet(), 120);
      return;
    }
    this.sheetSig = this.sheetSignature();
    this.sheet.dataset.id = b.id;
    // The tutorial points only at the right building's buttons (re-audit design item 3).
    this.sheet.dataset.type = b.type;
    const gd = localizedData(this.c.data);
    const now = this.c.now();
    const def = buildingDef(gd, b.type);
    const level = effectiveLevel(b, now);
    clear(this.sheet);
    this.sheet.hidden = false;
    // P6-09: a rebuilt sheet starts at its top (the head and the action row are sticky).
    this.sheet.scrollTop = 0;
    if (def.category === 'obstacle' && def.clear) {
      this.renderObstacleSheet(b, def.name, def.description, def.clear);
      return;
    }

    const title = h('div', { class: 'sheet-title' }, h('h2', {}, def.name), h('span', { class: 'level' }, level >= 1 ? i18nText("ui.level_846c9348a9", { arg1: level }) : i18nText("ui.being_built_cae1e757ba")));
    const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': i18nText("ui.close_7d9eb7acb1"), onclick: () => this.bus.emit('select', null) }, icon(icons.close));
    // Art audit F26: a picture of what is being upgraded (the sheet covers the building on a phone).
    const art = this.deps.levelThumbnail?.(b.type, Math.max(1, level)) ?? this.deps.thumbnail(b.type);
    this.sheet.append(h('div', { class: 'sheet-head' }, art ? h('img', { class: 'sheet-thumb', src: art, alt: '' }) : null, title, closeBtn));
    this.sheet.append(h('p', { class: 'muted desc' }, def.description));

    // Stats
    const stats = h('div', { class: 'stats' });
    const ld = levelDef(gd, b.type, Math.max(1, level));
    if (def.category === 'collector' && def.produces && ld?.ratePerHour) {
      stats.append(h('span', { class: 'chip' }, icon(icons[def.produces as 'acorns' | 'dew']), t('sheet.perHour', { n: formatNumber(ld.ratePerHour) })));
      stats.append(h('span', { class: 'chip' }, i18nText("ui.holds_55b8fb769a", { arg1: formatNumber(collectorCapacity(b, Math.max(1, level), gd)) })));
    }
    if (ld?.storage) {
      for (const k of RESOURCE_KINDS) {
        const v = ld.storage[k];
        if (v) stats.append(h('span', { class: 'chip' }, icon(icons[k as 'acorns' | 'dew']), i18nText("ui.stores_62a5714eb2", { arg1: formatNumber(v) })));
      }
    }
    if (def.category === 'builder') stats.append(h('span', { class: 'chip' }, icon(icons.beaver), i18nText("ui.home_of_1_village_artisan_d098b4322c")));
    if (ld?.housing) stats.append(h('span', { class: 'chip' }, icon(icons.troops), i18nText("ui.houses_55ab67abd5", { arg1: ld.housing })));
    if (def.combat && ld?.damage) {
      const dps = (ld.damage * gd.battle.ticksPerSecond) / def.combat.fireIntervalTicks;
      stats.append(h('span', { class: 'chip' }, i18nText("ui.damage_sec_0418e5cdfb", { arg1: Math.round(dps) })));
      stats.append(h('span', { class: 'chip' }, i18nText("ui.range_830739db0a", { arg1: def.combat.range })));
      stats.append(h('span', { class: 'chip' }, def.combat.targets === 'both' ? i18nText("ui.ground_air_cbc4ca18ea") : def.combat.targets === 'air' ? i18nText("ui.air_only_7e595b9df5") : i18nText("ui.ground_only_9349857086")));
    }
    if (def.category === 'hedge' && ld) stats.append(h('span', { class: 'chip' }, i18nText("ui.hp_0c9cb32a1b", { arg1: formatNumber(ld.hp) })));
    if (stats.childElementCount) this.sheet.append(stats);
    if (level >= 1 && !(b.upgrade && now < b.upgrade.endsAt)) {
      const next = this.nextLevelRow(b, level);
      if (next) this.sheet.append(next);
    }
    // Audit P8: the raid rules the player never saw (economy.raidableStoredFraction and the Keep's loot cap).
    if (ld?.storage && Object.values(ld.storage).some((v) => (v ?? 0) > 0)) {
      const keep = hallLevel(this.c.state, gd);
      this.sheet.append(h('p', { class: 'muted small raid-rule' }, t('sheet.raidRule', { pct: fmtPercent(gd.economy.raidableStoredFraction * 100), cap: formatCompact(storageLootCap(keep, gd)), level: keep, collectors: fmtPercent(gd.economy.raidableUncollectedFraction * 100) })));
    }
    // The Keep's sheet carries the unlock preview (the village screen only has a dismissible one-line chip).
    if (def.category === 'hall' && hallUnlocks(level, gd).length) {
      this.sheet.append(h('button', { class: 'btn ghost small-btn', type: 'button', onclick: () => this.openUnlocks() }, icon(icons.toadstool), i18nText("ui.what_keep_lv_unlocks_ced96de6b4", { arg1: level + 1 })));
    }
    // P3-09 (ECO-10): one plain line when the army is more than a Keep behind the village (no forced prerequisite).
    if (def.category === 'hall' && armyBehindKeep(this.c.state, gd)) this.sheet.append(h('p', { class: 'note keep-rush' }, t('keep.armyBehind')));
    // P5-08 (PAC-11): the Keep's seal: progress, the claim, or the mark.
    const seal = def.category === 'hall' ? sealProgress(this.c.state, gd) : null;
    if (seal?.sealed) this.sheet.append(h('p', { class: 'chip good keep-seal' }, t('seal.done', { keep: seal.keep })));
    else if (seal?.ready) {
      const claim = h('button', { class: 'btn gold', type: 'button' }, t('seal.claim', { keep: seal.keep }), costChips(seal.reward));
      claim.addEventListener('click', () => {
        if (this.c.dispatch({ type: 'claimKeepSeal' }).ok) {
          this.sheetSig = '';
          this.renderSheet();
        }
      });
      this.sheet.append(h('div', { class: 'actions keep-seal' }, claim));
    } else if (seal) this.sheet.append(h('p', { class: 'muted small keep-seal' }, t('seal.progress', { n: seal.done, total: seal.total })));

    // Upgrade in progress
    if (b.upgrade && now < b.upgrade.endsAt) {
      const u = b.upgrade;
      const pct = Math.min(100, ((now - u.startedAt) / Math.max(1, u.endsAt - u.startedAt)) * 100);
      this.sheet.append(
        h(
          'div',
          { class: 'progress-row', 'data-live': 'upgrade' },
          h('div', { class: 'progress' }, h('i', { style: `width:${pct}%` })),
          h('span', {}, i18nText("ui.left_12f73d4584", { arg1: u.toLevel === 1 ? i18nText("ui.building_87c5912f2c") : i18nText("ui.upgrading_to_lv_98b4ee1616", { arg1: u.toLevel }), arg2: formatDuration(u.endsAt - now) })),
        ),
      );
    }

    // Collector contents
    if (def.produces && level >= 1) {
      const amount = Math.floor(collectorAmount(b, now, gd));
      const cap = collectorCapacity(b, level, gd);
      this.sheet.append(
        h(
          'div',
          { class: 'progress-row', 'data-live': 'collector' },
          h('div', { class: `progress ${def.produces}` }, h('i', { style: `width:${Math.min(100, (amount / Math.max(1, cap)) * 100)}%` })),
          h('span', {}, i18nText("ui.ready_7e52cd80b5", { arg1: formatNumber(amount), arg2: formatNumber(cap) })),
        ),
      );
    }

    // Content batch 2026-11-14: the Hero Hall's hero picker, only while the data turns hero choice on (preview).
    const heroPicker = level >= 1 ? heroPickerSection(this.c, b.type, () => this.renderSheet(), (m, k) => this.toast(m, k)) : null;
    if (heroPicker) this.sheet.append(heroPicker);
    // Tempering (balance audit 2026-11-08): Kunai and Shuriken Towers, every one of a type at once.
    if (temperable(b.type, gd) && level >= 1) this.sheet.append(this.temperPanel(b.type));

    // Actions
    const actions = h('div', { class: 'actions' });
    if (def.produces && level >= 1) {
      actions.append(
        h('button', { class: 'btn collect', type: 'button', onclick: () => this.collect(b) }, icon(icons[def.produces as 'acorns' | 'dew']), i18nText("ui.collect_08a0c33f91")),
      );
      // Retention audit G33: every collector with something in it, in one tap.
      const ready = this.readyCollectors();
      if (ready.length > 1) actions.append(h('button', { class: 'btn ghost collect-all', type: 'button', 'data-id': 'collect-all', onclick: () => this.collectAll() }, t('sheet.collectAll', { n: ready.length })));
    }
    if (b.upgrade && now < b.upgrade.endsAt) {
      const sq = skipQuote(this.c.state, b.id, now, gd);
      if (sq) {
        actions.append(
          h(
            'button',
            { class: 'btn gold', type: 'button', onclick: () => void this.econ.spendMoonstones(i18nText("ui.finish_now_1d29b1c493"), i18nText("ui.finish_now_a84a870c3f", { arg1: def.name }), skipQuote(this.c.state, b.id, this.c.now(), gd)?.moonstones ?? sq.moonstones, () => this.c.dispatch({ type: 'skip', id: b.id }).ok, this.keepRushNote(def.category)) },
            i18nText("ui.finish_now_3e2c46dd09"),
            h('span', { class: 'chip' }, icon(icons.moonstones), String(sq.moonstones)),
          ),
        );
      }
      actions.append(h('button', { class: 'btn ghost', type: 'button', onclick: () => this.cancelUpgrade(b) }, icon(icons.close), i18nText("ui.cancel_19766ed6cc")));
    } else if (def.category !== 'decor') {
      const uq = upgradeQuote(this.c.state, b.id, gd, now);
      actions.append(this.upgradeButton(b, uq));
      // Audit P5: a collector produces nothing while it upgrades; the quote says so.
      if (def.produces && level >= 1 && uq.quote) actions.append(h('p', { class: 'note collector-pause' }, t('sheet.collectorPause', { time: formatDuration(uq.quote.seconds * 1000) })));
      // Either-currency defences: walls and traps can also be paid in Provisions.
      if (payableInProvisions(b.type, gd)) {
        const dq = upgradeQuote(this.c.state, b.id, gd, now, 'dew');
        if (dq.quote) actions.append(this.upgradeButton(b, dq, 'dew'));
      }
      if (!uq.ok && uq.code === 'NOT_ENOUGH_RESOURCES' && uq.quote) {
        const action = { type: 'upgrade', id: b.id } as const;
        const tq = topUpQuote(this.c.state, action, now, gd);
        if (tq) {
          const missing = i18nList(Object.entries(tq.missing).map(([k, v]) => i18nText("ui.message_14677cb26f", { arg1: formatNumber(v as number), arg2: RES_LABEL[k as ResourceKind] })), 'conjunction');
          actions.append(
            h(
              'button',
              {
                class: 'btn gold',
                type: 'button',
                onclick: () =>
                  void this.econ.spendMoonstones(i18nText("ui.buy_missing_resources_7c77856aa0"), i18nText("ui.buy_the_missing_and_start_the_upgrade_68b76516be", { arg1: missing }), topUpQuote(this.c.state, action, this.c.now(), gd)?.moonstones ?? tq.moonstones, () => this.c.dispatch({ type: 'topUp', then: action }).ok, this.keepRushNote(def.category)),
              },
              i18nText("ui.buy_missing_60a848c106"),
              h('span', { class: 'chip' }, icon(icons.moonstones), String(tq.moonstones)),
            ),
          );
        }
      }
    }
    if (def.category === 'military' && level >= 1) {
      actions.append(h('button', { class: 'btn sky', type: 'button', onclick: () => this.openTraining() }, icon(icons.troops), i18nText("ui.train_troops_eedc07a428")));
    }
    actions.append(h('button', { class: 'btn ghost', type: 'button', onclick: () => this.bus.emit('placement:start', { kind: 'move', id: b.id }) }, icon(icons.move), i18nText("ui.move_6ecc3df6bf")));
    this.sheet.append(actions);
  }

  private renderObstacleSheet(b: Building, name: string, description: string, clr: { cost: Cost; seconds: number; moonstones: number }): void {
    const now = this.c.now();
    const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': i18nText("ui.close_7d9eb7acb1"), onclick: () => this.bus.emit('select', null) }, icon(icons.close));
    this.sheet.append(h('div', { class: 'sheet-head' }, h('div', { class: 'sheet-title' }, h('h2', {}, name)), closeBtn), h('p', { class: 'muted desc' }, description));
    if (b.upgrade && now < b.upgrade.endsAt) {
      const u = b.upgrade;
      const pct = Math.min(100, ((now - u.startedAt) / Math.max(1, u.endsAt - u.startedAt)) * 100);
      this.sheet.append(h('div', { class: 'progress-row', 'data-live': 'upgrade' }, h('div', { class: 'progress' }, h('i', { style: `width:${pct}%` })), h('span', {}, i18nText("ui.clearing_left_dba12b0f3f", { arg1: formatDuration(u.endsAt - now) }))));
      return;
    }
    const btn = h(
      'button',
      { class: 'btn primary upgrade', type: 'button' },
      h('span', { class: 'btn-label' }, i18nText("ui.clear_it_a6cb14a6a7")),
      h('span', { class: 'btn-sub' }, costChips(clr.cost, missingFor(this.c.state.resources, clr.cost)), h('span', { class: 'chip' }, icon(icons.clock), formatDuration(clr.seconds * 1000)), h('span', { class: 'chip good' }, '+', icon(icons.moonstones), String(clr.moonstones))),
    );
    btn.addEventListener('click', () => {
      const r = this.c.dispatch({ type: 'clear', id: b.id });
      if (!r.ok) this.toast(i18nMessage(r.message, true), 'error');
    });
    this.sheet.append(h('div', { class: 'actions' }, btn));
  }

  private upgradeButton(b: Building, q: QuoteResult, pay: PayWith = 'acorns'): HTMLElement {
    if (!q.ok && !q.quote) return h('div', { class: 'note' }, i18nMessage(q.message));
    const quote = q.ok ? q.quote : q.quote!;
    const missing = missingFor(this.c.state.resources, quote.cost);
    const dew = pay === 'dew';
    const btn = h(
      'button',
      {
        // The tutorial points at `.btn.primary.upgrade`, so the Provisions button has its own class.
        class: dew ? 'btn sky upgrade-dew' : 'btn primary upgrade',
        type: 'button',
        disabled: !q.ok,
        'data-id': dew ? 'upgrade-dew' : 'upgrade',
        onclick: () => {
          const r = this.c.dispatch({ type: 'upgrade', id: b.id, ...(dew ? { pay: 'dew' as const } : {}) });
          if (!r.ok) this.toast(i18nMessage(r.message, true), 'error');
        },
      },
      h('span', { class: 'btn-label' }, icon(icons.up), dew ? t('pay.upgrade', { level: quote.toLevel }) : i18nText("ui.upgrade_to_lv_f98c8c59a3", { arg1: quote.toLevel })),
      h('span', { class: 'btn-sub' }, costChips(quote.cost, missing), h('span', { class: 'chip' }, icon(icons.clock), formatDuration(quote.seconds * 1000))),
    );
    if (q.ok) return btn;
    return h('div', { class: 'upgrade-wrap' }, btn, h('div', { class: 'note' }, i18nMessage(q.message)));
  }

  /** The draft temper being edited on a tower's sheet (applied with one command). */
  private temperDraft: { type: string; id: string | null; temper: Temper } | null = null;

  /**
   * Tempering (balance audit 2026-11-08): a stepper per axis the type can take (whole points, `steps` in total),
   * the price, and one button that tempers every building of the type. Locked below `temper.unlockKeep`.
   */
  private temperPanel(type: string): HTMLElement {
    const gd = localizedData(this.c.data);
    const def = temperDef(gd)!;
    const name = buildingDef(gd, type).name;
    const wrap = h('div', { class: 'temper', 'data-id': 'temper' }, h('h3', {}, t('temper.title')));
    if (hallLevel(this.c.state, gd) < def.unlockKeep) {
      wrap.append(h('p', { class: 'muted small' }, t('temper.locked', { level: def.unlockKeep })));
      return wrap;
    }
    const current = this.c.state.buildings.find((x) => x.type === type)?.temper ?? {};
    // A fresh draft for each opened sheet (another building, or the same one reopened after a change).
    if (!this.temperDraft || this.temperDraft.type !== type || this.temperDraft.id !== this.selectedId) this.temperDraft = { type, id: this.selectedId, temper: { ...current } };
    const draft = this.temperDraft.temper;
    const used = TEMPER_AXES.reduce((s, a) => s + (draft[a] ?? 0), 0);
    const axisName: Record<TemperAxis, string> = { reach: t('temper.axis.reach'), blast: t('temper.axis.blast'), watch: t('temper.axis.watch') };
    wrap.append(h('p', { class: 'muted small' }, t('temper.intro', { building: name })));
    if (gd.battle.temper?.troopCuts?.watch) wrap.append(h('p', { class: 'muted small' }, t('temper.watchSupport')));
    // SIM_RULES 11 (GT-07): the varied-army rule, numbers from the data (this type's Watch axis).
    const kinds = gd.battle.temper?.types[type]?.watch;
    if (kinds?.perKind) wrap.append(h('p', { class: 'muted small', 'data-id': 'temper-watch-kinds' }, t('temper.watchKinds', { free: kinds.kindsFree ?? 0, pct: fmtPercent(kinds.perKind * 100) })));
    const step = (a: TemperAxis, by: number) => {
      draft[a] = Math.max(0, (draft[a] ?? 0) + by);
      this.renderSheet();
    };
    for (const a of temperAxes(type, gd)) {
      const v = draft[a] ?? 0;
      wrap.append(
        h(
          'div',
          { class: 'temper-row', 'data-axis': a },
          h('span', { class: 'temper-axis' }, axisName[a]),
          h('button', { class: 'btn ghost small-btn', type: 'button', 'aria-label': t('temper.less', { axis: axisName[a] }), disabled: v <= 0, onclick: () => step(a, -1) }, '−'),
          h('div', { class: 'progress' }, h('i', { style: `width:${(v / def.steps) * 100}%` })),
          h('button', { class: 'btn ghost small-btn', type: 'button', 'aria-label': t('temper.more', { axis: axisName[a] }), disabled: used >= def.steps, onclick: () => step(a, 1) }, '+'),
          h('span', { class: 'temper-val' }, `${formatNumber(v)}/${formatNumber(def.steps)}`),
        ),
      );
    }
    wrap.append(h('p', { class: 'muted small' }, t('temper.left', { n: def.steps - used })));
    const q = temperQuote(this.c.state, type, draft, gd);
    const same = !q.ok && q.code === 'NOT_AVAILABLE' && !q.cost;
    const apply = h(
      'button',
      {
        class: 'btn primary',
        type: 'button',
        'data-id': 'temper-apply',
        disabled: !q.ok,
        onclick: () => {
          const r = this.c.dispatch({ type: 'temper', buildingType: type, temper: { ...draft } });
          if (!r.ok) this.toast(i18nMessage(r.message, true), 'error');
          else {
            this.temperDraft = null;
            this.toast(t('temper.done', { building: name }), 'success');
          }
        },
      },
      h('span', { class: 'btn-label' }, t('temper.apply', { building: name })),
      q.ok || q.cost ? h('span', { class: 'btn-sub' }, costChips((q.ok ? q.cost : q.cost)!, missingFor(this.c.state.resources, (q.ok ? q.cost : q.cost)!))) : null,
    );
    const row = h('div', { class: 'actions' }, apply);
    if (used > 0) row.append(h('button', { class: 'btn ghost', type: 'button', onclick: () => { for (const a of TEMPER_AXES) delete draft[a]; this.renderSheet(); } }, t('temper.reset')));
    wrap.append(row);
    if (!q.ok && !same) wrap.append(h('div', { class: 'note' }, i18nMessage(q.message)));
    return wrap;
  }

  /** What the next level changes (art audit F26): the new numbers, with how much each goes up. */
  private nextLevelRow(b: Building, level: number): HTMLElement | null {
    const gd = localizedData(this.c.data);
    const def = buildingDef(gd, b.type);
    const cur = levelDef(gd, b.type, level);
    const nxt = levelDef(gd, b.type, level + 1);
    if (!cur || !nxt) return null;
    const chips: HTMLElement[] = [];
    const chip = (text: string, from: number, to: number, ic?: string) => {
      if (to === from) return;
      chips.push(h('span', { class: 'chip up' }, ic ? icon(ic) : null, text, to > from ? h('small', {}, `+${formatNumber(to - from)}`) : null));
    };
    if (def.produces && cur.ratePerHour && nxt.ratePerHour) {
      chip(t('sheet.perHour', { n: formatNumber(nxt.ratePerHour) }), cur.ratePerHour, nxt.ratePerHour, icons[def.produces as 'acorns' | 'dew']);
      const a = collectorCapacity(b, level, gd);
      const z = collectorCapacity(b, level + 1, gd);
      chip(i18nText("ui.holds_55b8fb769a", { arg1: formatNumber(z) }), a, z);
    }
    for (const k of RESOURCE_KINDS) {
      const a = cur.storage?.[k] ?? 0;
      const z = nxt.storage?.[k] ?? 0;
      if (z) chip(i18nText("ui.stores_62a5714eb2", { arg1: formatNumber(z) }), a, z, icons[k as 'acorns' | 'dew']);
    }
    if (nxt.housing) chip(i18nText("ui.houses_55ab67abd5", { arg1: nxt.housing }), cur.housing ?? 0, nxt.housing, icons.troops);
    if (def.combat && cur.damage && nxt.damage) {
      const dps = (d: number) => Math.round((d * gd.battle.ticksPerSecond) / def.combat!.fireIntervalTicks);
      chip(i18nText("ui.damage_sec_0418e5cdfb", { arg1: dps(nxt.damage) }), dps(cur.damage), dps(nxt.damage));
    }
    if (nxt.hp && cur.hp) chip(i18nText("ui.hp_0c9cb32a1b", { arg1: formatNumber(nxt.hp) }), cur.hp, nxt.hp);
    // P6-09 (PLY-12): the Dojo says which warriors its next level unlocks (the ceremony said so only afterwards).
    if (b.type === 'burrow_barracks') {
      const names = Object.values(gd.troops).filter((tr) => tr.barracksLevel === level + 1 && (tr.unlockKeep ?? 1) <= hallLevel(this.c.state, gd)).map((tr) => tr.name);
      if (names.length) chips.push(h('span', { class: 'chip up dojo-unlocks', 'data-id': 'dojo-unlocks' }, icon(icons.troops), t('sheet.unlocksWarriors', { list: i18nList(names, 'conjunction') })));
    }
    const nextArt = this.deps.levelThumbnail?.(b.type, level + 1) ?? null;
    if (!chips.length && !nextArt) return null;
    return h('div', { class: 'stats next-level' }, nextArt ? h('img', { class: 'sheet-thumb next', src: nextArt, alt: '' }) : null, h('span', { class: 'next-label' }, t('sheet.nextLevel', { level: level + 1 })), ...chips);
  }

  /** Collectors with at least one whole unit waiting. */
  private readyCollectors(): Building[] {
    const gd = localizedData(this.c.data);
    const now = this.c.now();
    return this.c.state.buildings.filter((v) => {
      const d = buildingDef(gd, v.type);
      return d.produces && effectiveLevel(v, now) >= 1 && Math.floor(collectorAmount(v, now, gd)) >= 1;
    });
  }

  /** Retention audit G33: collect from every collector (one command each, as if tapped one by one), one toast. */
  private collectAll(): void {
    const got: Partial<Record<ResourceKind, number>> = {};
    let problem: string | null = null;
    for (const v of this.readyCollectors()) {
      const r = this.c.dispatch({ type: 'collect', id: v.id });
      if (!r.ok) {
        if (r.code !== 'NOTHING_TO_COLLECT') problem = r.message;
        continue;
      }
      for (const e of r.events) if (e.kind === 'collect') got[e.resource] = (got[e.resource] ?? 0) + e.amount;
    }
    const parts = (Object.entries(got) as [ResourceKind, number][]).filter(([, n]) => n > 0).map(([k, n]) => i18nText("ui.message_308af0994c", { arg1: formatNumber(n), arg2: RES_LABEL[k] }));
    if (parts.length) this.toast(i18nList(parts), 'success');
    if (problem) this.toast(i18nMessage(problem, true), 'info');
  }

  private collect(b: Building): void {
    const r = this.c.dispatch({ type: 'collect', id: b.id });
    if (!r.ok) this.toast(i18nMessage(r.message, true), r.code === 'NOTHING_TO_COLLECT' ? 'info' : 'error', r.code === 'NOTHING_TO_COLLECT' ? { log: false } : undefined);
    else for (const e of r.events) if (e.kind === 'collect') this.toast(i18nText("ui.message_308af0994c", { arg1: formatNumber(e.amount), arg2: RES_LABEL[e.resource] }), 'success');
  }

  private async cancelUpgrade(b: Building): Promise<void> {
    const pct = Math.round(localizedData(this.c.data).economy.cancelRefundFraction * 100);
    const ok = await this.confirm(i18nText("ui.cancel_8bda56c90a"), i18nText("ui.you_ll_get_back_of_what_you_paid_59199c43a7", { arg1: pct }), i18nText("ui.cancel_upgrade_fd0250ef15"), true);
    if (!ok) return;
    const r = this.c.dispatch({ type: 'cancel', id: b.id });
    if (!r.ok) this.toast(refusalText(r), 'error');
  }

  // ------------------------------------------------------------ shop

  private shopTab: 'resources' | 'army' | 'defense' | 'decor' = 'resources';

  private openShop(): void {
    const body = h('div', {});
    const tabs: [typeof this.shopTab, string, string[]][] = [
      ['resources', 'Resources', ['collector', 'storage', 'builder']],
      ['army', 'Army', ['military']],
      ['defense', 'Defense', ['defense', 'support', 'hedge', 'trap']],
      ['decor', 'Decor', ['decor']],
    ];
    const visible = tabs.filter(([, , cats]) => Object.values(localizedData(this.c.data).buildings).some((d) => d.inShop && cats.includes(d.category)));
    const draw = () => {
      clear(body);
      body.append(
        h('div', { class: 'shop-tabs' }, ...visible.map(([id, label]) => {
          const b = h('button', { type: 'button', class: id === this.shopTab ? 'on' : '', 'data-tab': id }, i18nLabel(label));
          b.addEventListener('click', () => {
            this.shopTab = id;
            draw();
          });
          return b;
        })),
      );
      const cats = (visible.find(([id]) => id === this.shopTab) ?? visible[0])[2];
      // Either-currency defences: walls and traps can be paid in Coins or Provisions (a per-device choice).
      if (Object.entries(localizedData(this.c.data).buildings).some(([type, d]) => d.inShop && cats.includes(d.category) && payableInProvisions(type, this.c.data))) {
        const dew = this.payWallsWithProvisions();
        const choice = (on: boolean, label: string) => {
          const b = h('button', { type: 'button', class: `chip${on === dew ? ' on' : ''}`, 'aria-pressed': String(on === dew), 'data-id': on ? 'pay-dew' : 'pay-coins' }, label);
          b.addEventListener('click', () => {
            this.setPayWallsWithProvisions(on);
            draw();
          });
          return b;
        };
        body.append(h('div', { class: 'chips pay-choice', role: 'group', 'aria-label': t('pay.label') }, h('span', { class: 'muted small' }, t('pay.label')), choice(false, t('pay.coins')), choice(true, t('pay.provisions'))));
      }
      gridCats = cats;
      gridSig = this.shopSignature(cats);
      body.append(this.shopGrid(cats, () => close()));
    };
    // P6-09 (PLY-08): the cards followed the state of the moment the panel opened ("All your Village Artisans are busy"
    // 52 s after they were free). Redraw when what a card says changes, and quote again in the click.
    let gridCats: string[] = [];
    let gridSig = '';
    draw();
    const unsub = this.c.subscribe(() => {
      if (this.shopSignature(gridCats) !== gridSig) draw();
    });
    const close = this.modal(i18nText("ui.build_bdd254b65b"), body, [], 'wide', unsub);
  }

  /** What the Build cards say (each card's verdict), to redraw them only when it changes. */
  private shopSignature(categories: string[]): string {
    const gd = localizedData(this.c.data);
    const now = this.c.now();
    const out: string[] = [];
    for (const [type, def] of Object.entries(gd.buildings)) {
      if (!def.inShop || !categories.includes(def.category)) continue;
      const pay: PayWith = payableInProvisions(type, gd) && this.payWallsWithProvisions() ? 'dew' : 'acorns';
      const q = placeQuote(this.c.state, gd, type, now, pay);
      out.push(`${type}:${q.ok ? 1 : q.code}:${countOfType(this.c.state, type)}`);
    }
    return out.join('|');
  }

  /** Walls and traps paid in Provisions in the shop (a per-device choice; Coins when storage is blocked). */
  private payWallsWithProvisions(): boolean {
    try {
      return localStorage.getItem('tk.payWalls') === 'dew';
    } catch {
      return false;
    }
  }

  private setPayWallsWithProvisions(dew: boolean): void {
    try {
      localStorage.setItem('tk.payWalls', dew ? 'dew' : 'acorns');
    } catch {
      /* storage blocked: Coins */
    }
  }

  /** Confirm the Jade, then buy what the building is missing and place it in one step. */
  private async buyAndPlace(type: string, x: number, y: number): Promise<void> {
    const gd = localizedData(this.c.data);
    const action = { type: 'place', buildingType: type, x, y } as const;
    const placed = (r: ReturnType<typeof this.c.dispatch>) => {
      if (!r.ok) {
        this.toast(i18nMessage(r.message, true), 'error');
        return false;
      }
      this.bus.emit('placement:cancel');
      this.bus.emit('select', r.state.buildings[r.state.buildings.length - 1].id);
      return true;
    };
    const tq = topUpQuote(this.c.state, action, this.c.now(), gd);
    if (!tq) {
      // A building priced in Jade (an Artisan's Hut): the same Jade confirm before anything is spent (re-audit design item 6).
      const pq = placeQuote(this.c.state, gd, type, this.c.now());
      const jade = pq.quote?.cost.moonstones ?? 0;
      if (jade > 0) {
        await this.econ.spendMoonstones(i18nText("ui.build_b4fd48fcd3", { arg1: gd.buildings[type].name }), i18nText("ui.build_here_f9878cee7f", { arg1: gd.buildings[type].name }), jade, () => placed(this.c.dispatch(action)));
        return;
      }
      // Collected enough meanwhile: no Jade needed.
      placed(this.c.dispatch(action));
      return;
    }
    const missing = i18nList(Object.entries(tq.missing).map(([k, v]) => i18nText("ui.message_14677cb26f", { arg1: formatNumber(v as number), arg2: RES_LABEL[k as ResourceKind] })), 'conjunction');
    await this.econ.spendMoonstones(i18nText("ui.buy_missing_resources_7c77856aa0"), i18nText("ui.buy_the_missing_and_build_here_c0521572b9", { arg1: missing, arg2: gd.buildings[type].name }), tq.moonstones, () => placed(this.c.dispatch({ type: 'topUp', then: action })));
  }

  private shopGrid(categories: string[], close: () => void): HTMLElement {
    const gd = localizedData(this.c.data);
    const now = this.c.now();
    const grid = h('div', { class: 'shop-grid' });
    for (const [type, def] of Object.entries(gd.buildings)) {
      if (!def.inShop || !categories.includes(def.category)) continue;
      const pay: PayWith = payableInProvisions(type, gd) && this.payWallsWithProvisions() ? 'dew' : 'acorns';
      const q = placeQuote(this.c.state, gd, type, now, pay);
      // Short only of resources: offer to buy them with Jade when the spot is confirmed (Coin prices only).
      const tq = pay === 'acorns' && !q.ok && q.code === 'NOT_ENOUGH_RESOURCES' ? topUpQuote(this.c.state, { type: 'place', buildingType: type, x: 0, y: 0 }, now, gd) : null;
      const lim = limitFor(this.c.state, gd, type);
      const have = countOfType(this.c.state, type);
      const first = def.levels[0];
      // The real price: an Artisan's Hut costs Jade (`builderHutCosts`), not its level-1 cost ("Free").
      const price = q.quote?.cost ?? first.cost;
      const thumb = this.deps.thumbnail(type);
      const card = h(
        'button',
        {
          class: `shop-card${q.ok || tq ? '' : ' disabled'}`,
          type: 'button',
          'data-type': type,
          'aria-disabled': !q.ok && !tq,
          onclick: () => {
            // P6-09: quote again at the tap (the card may be older than the state).
            const fresh = placeQuote(this.c.state, gd, type, this.c.now(), pay);
            const freshTop = pay === 'acorns' && !fresh.ok && fresh.code === 'NOT_ENOUGH_RESOURCES' ? topUpQuote(this.c.state, { type: 'place', buildingType: type, x: 0, y: 0 }, this.c.now(), gd) : null;
            if (!fresh.ok && !freshTop) {
              this.toast(i18nMessage(fresh.message, true), 'error');
              return;
            }
            close();
            // Jade-priced buildings (Artisan's Hut) also go through the HUD's confirm when the spot is chosen.
            this.bus.emit('placement:start', { kind: 'new', buildingType: type, buy: !fresh.ok || Boolean((fresh.quote?.cost ?? price).moonstones), ...(pay === 'dew' ? { pay } : {}) });
          },
        },
        thumb ? h('img', { src: thumb, alt: '' }) : h('div', { class: 'thumb-ph' }),
        h('div', { class: 'shop-name' }, def.name),
        h('div', { class: 'shop-count' }, i18nText("ui.built_999a0a5aa8", { arg1: have, arg2: lim.count })),
        h(
          'div',
          { class: 'shop-cost' },
          def.category === 'builder' && !q.quote ? null : costChips(price, missingFor(this.c.state.resources, price)),
          first.buildSeconds ? h('span', { class: 'chip' }, icon(icons.clock), formatDuration(first.buildSeconds * 1000)) : null,
        ),
        tq
          ? h('div', { class: 'shop-buy' }, i18nText("ui.buy_missing_60a848c106"), h('span', { class: 'chip' }, icon(icons.moonstones), String(tq.moonstones)))
          : !q.ok
            ? h('div', { class: 'shop-why' }, i18nMessage(q.message))
            : null,
      );
      grid.append(card);
    }
    return grid;
  }

  // ------------------------------------------------------------ army

  openTraining(): void {
    this.army.open();
  }

  /** The Build menu, on the tab with the Training Dojo and Squad Courtyard. */
  private openBuildArmy(): void {
    this.closeAllModals();
    this.shopTab = 'army';
    this.openShop();
  }

  private backupTitle(b: VillageBackup): string {
    return t('player.summary', { n: b.warriors, keep: b.keep, honor: b.honor });
  }

  private async restoreVillage(key: string): Promise<void> {
    const ok = await this.c.restoreBackup(key);
    if (!ok) {
      this.toast(i18nText("ui.that_village_could_not_be_restored_da34653697"), 'error');
      return;
    }
    this.closeAllModals();
    this.bus.emit('select', null);
    this.toast(i18nText("ui.your_earlier_village_is_back_the_one_y_c247a3cdd4"), 'success');
  }

  /** At start-up: offer back a kept village that is further along than this one, once. */
  async offerRecovery(): Promise<void> {
    const gd = localizedData(this.c.data);
    const s = this.c.state;
    const keep = hallLevel(s, gd);
    const buildings = s.buildings.filter((b) => gd.buildings[b.type]?.category !== 'obstacle').length;
    const better = (await this.c.backups()).find((b) => b.keep > keep || (b.keep === keep && b.buildings > buildings));
    if (!better) return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(RECOVERY_SEEN_KEY);
      localStorage.setItem(RECOVERY_SEEN_KEY, better.key);
    } catch {
      /* storage blocked: the offer may appear again */
    }
    if (seen === better.key) return;
    const yes = await this.confirm(i18nText("ui.your_earlier_village_is_safe_f15d817e36"), i18nText("ui.a_save_problem_started_you_on_a_new_vi_230b159409", { arg1: this.backupTitle(better), arg2: i18nDate(better.savedAt) }), i18nText("ui.restore_it_2ff3b676c1"), false, i18nText("ui.not_now_a0e63d7c71"));
    if (yes) await this.restoreVillage(better.key);
  }

  /** Another tab or window now owns this village. Stop here: nothing done in this one could be saved. */
  showTakenOver(): void {
    if (document.querySelector('.takeover')) return;
    document.body.append(
      h(
        'div',
        { class: 'takeover', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': i18nText("ui.open_somewhere_else_953fe53c0a") },
        h(
          'div',
          { class: 'modal' },
          h('div', { class: 'modal-head' }, h('h2', {}, i18nText("ui.open_somewhere_else_953fe53c0a"))),
          h(
            'div',
            { class: 'modal-body' },
            h('p', {}, i18nText("ui.your_village_was_opened_in_another_tab_ed07714afd")),
            h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onclick: () => location.reload() }, i18nText("ui.play_here_instead_ecaf1c7e2e"))),
          ),
        ),
      ),
    );
  }

  /** Every warrior class in the roster (ui/codexUi.ts, loaded on first open). */
  openCodex(): void {
    void this.codexPanel().then((m) => m?.openCodex({ c: this.c, warriorIcon: (id) => this.deps.warriorIcon(id), modal: (...a) => this.modal(...a) }));
  }

  openLeague(): void {
    const s = this.c.state;
    const gd = localizedData(this.c.data);
    const cur = leagueFor(s.trophies, gd);
    const nxt = nextLeague(s.trophies, gd);
    const body = h(
      'div',
      {},
      h('p', {}, h('b', {}, cur.name), i18nText("ui.honor_0c29c8fc2d", { arg1: s.trophies })),
      nxt ? h('p', { class: 'muted' }, i18nText("ui.more_honor_to_reach_3b60f7cad1", { arg1: nxt.min - s.trophies, arg2: nxt.name })) : h('p', { class: 'muted' }, i18nText("ui.you_are_in_the_top_league_8b390ac669")),
      seasonName(seasonOf(this.c.now()), gd) ? h('p', {}, t('season.current', { name: seasonName(seasonOf(this.c.now()), gd)! })) : null,
      h('p', { class: 'muted' }, i18nText("ui.season_ends_in_at_the_end_of_each_mont_c60052cb71", { arg1: formatDuration(seasonEndsAt(this.c.now()) - this.c.now()), arg2: gd.ranks.seasonResetFloor })),
      // P5-08: the Keeps this clan has sealed.
      s.seals?.length ? h('p', { class: 'muted' }, t('seal.count', { list: i18nList([...s.seals].sort((a, b) => a - b).map(String)) })) : null,
      h('h3', {}, i18nText("ui.league_chests_fixed_contents_82950a94cd")),
      h('p', { class: 'muted small' }, i18nText("ui.sized_for_your_clan_keep_level_won_att_efc90477c4", { arg1: hallLevel(s, gd) })),
    );
    for (const l of gd.ranks.leagues) {
      // P2-09: the three-star bonus at this Keep (flat or a share of the Keep's raid loot, whichever is larger).
      const lb = leagueBonusOf(l, 3, hallLevel(s, gd), gd);
      const bonus = Object.keys(lb).length ? h('div', { class: 'muted small' }, i18nText("ui.win_bonus_76ff020d10"), costChips(lb)) : null;
      body.append(h('div', { class: `log-row${l.id === cur.id ? ' current' : ''}` }, h('div', {}, h('b', {}, l.name), h('div', { class: 'muted small' }, i18nText("ui.honor_47034117c2", { arg1: l.min })), bonus), costChips(leagueChest(l, hallLevel(s, gd), gd))));
    }
    body.append(h('p', { class: 'muted small' }, i18nText("ui.win_raids_to_earn_honor_lose_it_when_y_a98b0bc1b5")));
    // Retention audit G15: the leaderboards from the main screen (they used to be only in Settings).
    const conn = this.deps.connection;
    if (conn.online && conn.player) body.insertBefore(this.leaderboardBlock(true), body.children[1] ?? null);
    else body.append(h('p', { class: 'muted small' }, t('league.boardOnline')), h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => this.openSettings(true) }, i18nText("ui.online_play_17a5942b34"))));
    this.modal(i18nText("ui.honor_22ea092e76"), body, [], 'normal');
  }

  openLog(): void {
    const s = this.c.state;
    const body = h('div', {});
    const attacks = [...s.battleLog, ...s.defenseLog].sort((a, b) => b.at - a.at);
    // Settle the score (sim/rematch.ts): a recent simulated raider's own base, once, labelled as generated.
    const answerable = new Set(this.deps.onRematch ? rematchable(s, this.c.now(), localizedData(this.c.data)).map((d) => d.id) : []);
    if (!attacks.length) body.append(h('p', { class: 'muted' }, i18nText("ui.no_battles_yet_tap_attack_to_raid_a_ne_5372be52a7")));
    // P6-04: the simulated raider against the village as it is now (nothing lost; device only).
    if (this.deps.onTestDefense && s.tutorial.done) body.prepend(h('div', { class: 'actions' }, h('button', { class: 'btn sky', type: 'button', 'data-id': 'test-defense', onclick: () => { this.closeAllModals(); this.deps.onTestDefense?.(); } }, icon(icons.shield), t('defense.test'))));
    for (const r of attacks) {
      const stars = h('span', { class: 'stars-mini' });
      for (let i = 0; i < 3; i++) stars.append(h('span', { class: i < r.result.stars ? '' : 'off' }, '★'));
      // A replay recorded under older battle rules would show a different fight, so it is not offered.
      const canReplay = replayable(r);
      const replay = canReplay
        ? h('button', { class: 'btn sky', type: 'button' }, i18nText("ui.replay_c8dae6371b"))
        : h('span', { class: 'muted small', title: i18nText("ui.recorded_under_older_battle_rules_the__739b854d33") }, i18nText("ui.replay_unavailable_older_rules_708e543064"));
      if (canReplay) replay.addEventListener('click', () => {
        this.closeAllModals();
        this.deps.onReplay(r);
      });
      // Growth batch 2026-11-14 (G14): share one replay, by the player's choice (never under 13).
      const g = this.deps.growth;
      const share = g?.canShareReplays && shareable(r, canReplay) && this.deps.connection.ageBand !== 'under13'
        ? h('button', { class: 'btn ghost', type: 'button', onclick: () => openShareReplay({ c: this.c, modal: (...a) => this.modal(...a), confirm: (...a) => this.confirm(...a), toast: (...a) => this.toast(...a), closeAllModals: () => this.closeAllModals() }, g, r, this.deps.connection.ageBand === 'adult') }, t('growth.share.button'))
        : null;
      // Attacks show what reached storage; old records stored that in result.loot.
      const loot = r.kind === 'attack' ? r.banked ?? r.result.loot : r.result.loot;
      // A defense pays a reward for every star it denied (`banked`). Only a raid that won no star is called held.
      const held = r.kind === 'defense' && r.banked && Object.values(r.banked).some((v) => (v ?? 0) > 0) ? h('span', { class: 'chip good held' }, r.result.stars === 0 ? i18nText("ui.held_f2e1e705b1") : i18nLabel('Reward: '), costChips(r.banked)) : null;
      // P6-03: the defense report (what holding kept, stars denied, the reward, where the raider came in, and on
      // demand the first buildings to fall, replayed only under the rules the raid was fought with).
      const report = r.kind === 'defense' ? this.defenseReportLine(r) : null;
      // P6-04: practice with this raider's army against the village as it is now (after a lost defense).
      const tryAgain = r.kind === 'defense' && r.result.stars > 0 && this.deps.onPracticeAgainst
        ? h('button', { class: 'btn ghost', type: 'button', 'data-id': 'practice-against', onclick: () => { this.closeAllModals(); this.deps.onPracticeAgainst?.(r); } }, t('defense.practiceAgainst'))
        : null;
      const settle = answerable.has(r.id)
        ? h('button', { class: 'btn danger', type: 'button', title: i18nText("ui.attack_s_own_base_a_simulated_raider_n_0be62cf5a4", { arg1: isolateName(r.opponentName) }), onclick: () => { this.closeAllModals(); this.deps.onRematch?.(r.id); } }, i18nText("ui.settle_the_score_819ad8b9c9"))
        : null;
      body.append(
        h(
          'div',
          { class: 'log-row' },
          h('div', {}, h('b', {}, r.kind === 'attack' ? i18nText("ui.you_raided_b4bf27bb8b", { arg1: isolateName(r.opponentName), arg2: r.setup.base.practice ? i18nLabel(' (practice)') : '' }) : i18nText("ui.raided_you_29f66d0636", { arg1: isolateName(r.opponentName), arg2: r.simulated ? i18nText("ui.simulated_raider_aaf83ad5d6") : '' })), h('div', { class: 'row' }, stars, r.trophies !== undefined ? h('span', { class: `chip ${r.trophies >= 0 ? 'good' : 'short'}` }, icon(icons.leaf), `${r.trophies >= 0 ? '+' : ''}${r.trophies}`) : null, h('span', { class: 'muted small' }, i18nText("ui.ago_ecf7d53ab9", { arg1: r.result.destruction, arg2: formatDuration(this.c.now() - r.at) })), Object.keys(loot).some((k) => (loot as Record<string, number>)[k] > 0) ? costChips(loot) : h('span', { class: 'chip' }, i18nText("ui.no_loot_bdac804bb2")), held), report),
          h('div', { class: 'row' }, settle, tryAgain, share, replay),
        ),
      );
    }
    this.modal(i18nText("ui.battle_log_f618f95afb"), body, [], 'wide');
  }

  /** P6-12: a shield badge with the free crew places once a crew build has happened; the first one gets a line. */
  private updateCrew(): void {
    const gd = this.c.data;
    const now = this.c.now();
    const crew = crewStatus(this.c.state, gd, now);
    const used = crew.busy > 0;
    let seen: boolean;
    try {
      seen = localStorage.getItem('tk.crewSeen') === '1';
      if (used && !seen) localStorage.setItem('tk.crewSeen', '1');
    } catch {
      seen = true;
    }
    if (used && !seen) this.toast(t('builders.crewNote'), 'info');
    this.crewEl.hidden = crew.total === 0 || (!used && !seen);
    const txt = `${crew.free}/${crew.total}`;
    if (this.crewEl.textContent !== txt) this.crewEl.replaceChildren(icon(icons.shield), txt);
  }

  /** P6-12: the builder panel: the Village Artisans and the garrison crew, each with what it is building. */
  openBuilders(): void {
    const gd = localizedData(this.c.data);
    const now = this.c.now();
    const s = this.c.state;
    const bs = builderStatus(s, gd, now);
    const crew = crewStatus(s, gd, now);
    const working = s.buildings.filter((b) => b.upgrade && b.upgrade.endsAt > now).sort((a, b) => a.upgrade!.endsAt - b.upgrade!.endsAt);
    const crewIds = new Set(working.filter((b) => onGarrisonCrew(b.type, gd)).slice(0, crew.total).map((b) => b.id));
    const row = (b: Building) => h('div', { class: 'log-row' }, h('b', {}, buildingDef(gd, b.type).name), h('span', { class: 'chip' }, icon(icons.clock), formatDuration(b.upgrade!.endsAt - now)));
    const body = h(
      'div',
      { class: 'builders-panel' },
      h('h3', {}, i18nText("ui.free_village_artisans_747cc3abe1"), ` ${bs.free}/${bs.total}`),
      ...working.filter((b) => !crewIds.has(b.id)).map(row),
      crew.total > 0 ? h('h3', {}, t('builders.crew', { free: crew.free, total: crew.total })) : null,
      crew.total > 0 ? h('p', { class: 'muted small' }, t('builders.crewNote')) : null,
      ...working.filter((b) => crewIds.has(b.id)).map(row),
    );
    this.modal(t('builders.title'), body, []);
  }

  /** P6-03: one line per defense: kept share, stars denied, entry point, and a button for the first to fall. */
  private defenseReportLine(r: BattleRecord, withFell = true): HTMLElement {
    const gd = localizedData(this.c.data);
    const k = defenseKept(r);
    const parts: (HTMLElement | string)[] = [];
    if (k.share !== null) parts.push(h('span', { class: 'chip good' }, t('defense.kept', { pct: fmtPercent(k.share * 100) })));
    if (r.result.stars < 3) parts.push(h('span', { class: 'chip' }, t('defense.denied', { n: 3 - r.result.stars })));
    const entry = raidEntry(r, this.c.data);
    if (entry) parts.push(h('span', { class: 'chip' }, t('defense.entry', { point: pointLabel(entry) })));
    // The welcome-back line also names the reward for holding (the battle log shows it as its own chip).
    if (!withFell && r.banked && Object.values(r.banked).some((v) => (v ?? 0) > 0)) parts.push(h('span', { class: 'chip good' }, i18nText("ui.held_f2e1e705b1"), costChips(r.banked)));
    const line = h('div', { class: 'row defense-report small', 'data-id': 'defense-report' }, ...parts);
    if (withFell && replayable(r)) {
      const btn = h('button', { class: 'btn ghost small-btn', type: 'button' }, t('defense.fellButton')) as HTMLButtonElement;
      btn.addEventListener('click', () => {
        const fell = firstToFall(r, this.c.data) ?? [];
        btn.replaceWith(h('span', { class: 'muted' }, fell.length ? t('defense.fell', { list: i18nList(fell.map((type) => buildingDef(gd, type).name)) }) : i18nText("ui.took_nothing_14469bdaf6")));
      });
      line.append(btn);
    }
    return line;
  }

  // ------------------------------------------------------------ welcome back

  showWelcomeBack(s: OfflineSummary, onClose?: () => void): void {
    const gd = localizedData(this.c.data);
    const body = h('div', { class: 'welcome' }, h('p', {}, i18nText("ui.you_were_away_for_5fad2a7ac4", { arg1: formatDuration(s.awayMs) })));
    const list = h('ul', {});
    for (const f of s.finished) {
      const name = buildingDef(gd, f.type).name;
      list.append(h('li', {}, f.level === 1 ? i18nText("ui.finished_building_c35f17b9de", { arg1: name }) : i18nText("ui.reached_level_643665f2d6", { arg1: name, arg2: f.level })));
    }
    const trained = i18nList(Object.entries(s.trained).map(([t, n]) => i18nText("ui.message_14677cb26f", { arg1: n, arg2: unitName(t, gd) })));
    if (trained) list.append(h('li', {}, i18nText("ui.finished_training_f0d9a0ead3", { arg1: trained })));
    const gains = RESOURCE_KINDS.filter((k) => (s.collectorGains[k] ?? 0) > 0);
    if (gains.length) {
      list.append(
        h('li', {}, i18nText("ui.your_collectors_gathered_55d534315d"), i18nList(gains.map((k) => i18nText("ui.message_14677cb26f", { arg1: formatNumber(s.collectorGains[k]!), arg2: RES_LABEL[k] })), 'conjunction'), i18nText("ui.tap_the_bubbles_to_collect_b67c21d0a9")),
      );
    }
    for (const r of s.raids) {
      const lost = i18nList(RESOURCE_KINDS.filter((k) => (r.result.loot[k] ?? 0) > 0).map((k) => i18nText("ui.message_14677cb26f", { arg1: formatNumber(r.result.loot[k]!), arg2: RES_LABEL[k] })), 'conjunction');
      list.append(h('li', {}, this.defenseReportLine(r, false), i18nText("ui.raided_you_d9e46d7bd1", { arg1: isolateName(r.opponentName), arg2: r.simulated ? i18nText("ui.simulated_raider_aaf83ad5d6") : '', arg3: '★'.repeat(r.result.stars), arg4: '☆'.repeat(3 - r.result.stars), arg5: r.result.destruction }), lost ? i18nText("ui.took_cc3b25b89b", { arg1: lost }) : i18nText("ui.took_nothing_14469bdaf6"), r.trophies ? i18nText("ui.honor_b338aaea42", { arg1: r.trophies > 0 ? '+' : '', arg2: r.trophies }) : t('text.period')));
    }
    if (this.c.state.shieldUntil > this.c.now() && s.raids.some((r) => shieldHoursFor(r.result.destruction, localizedData(this.c.data)) > 0)) {
      list.append(h('li', {}, i18nText("ui.you_have_a_shield_for_3b6f18b25b", { arg1: formatDuration(this.c.state.shieldUntil - this.c.now()) })));
    }
    for (const sr of s.seasons) {
      list.append(h('li', {}, i18nText("ui.the_season_ended_your_chest_b601d5ff95", { arg1: localizedData(this.c.data).ranks.leagues.find((l) => l.id === sr.league)?.name ?? sr.league }), costChips(sr.chest), sr.overflow ? h('span', { class: 'muted small' }, i18nText("ui.did_not_fit_in_storage_2fd00242ff"), costChips(sr.overflow), ')') : null));
    }
    if (s.scroll) {
      const sc = s.scroll;
      const gdl = localizedData(this.c.data);
      // P5-10: the season's recap card (its name, league, raids, stars, tiers) and a share the player starts.
      const name = seasonName(sc.season, gdl);
      const league = gdl.ranks.leagues.find((l) => l.id === sc.league)?.name;
      const recap = name && league !== undefined ? t('season.recap', { name, league, raids: sc.raidsWon ?? '–', stars: sc.stars ?? '–', tiers: sc.tiers ?? 0 }) : null;
      if (recap) {
        const share = typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? h('button', { class: 'btn ghost small-btn', type: 'button', onclick: () => void navigator.share({ text: recap }).catch(() => undefined) }, t('season.share')) : null;
        list.append(h('li', { class: 'season-recap' }, h('b', {}, t('season.over', { name: name! })), ' ', recap, share ? ' ' : null, share));
      }
      if (Object.values(sc.granted).some((v) => Number(v) > 0)) list.append(h('li', {}, t('welcome.scrollEnded'), ' ', costChips(sc.granted), Object.values(sc.overflow).some((v) => Number(v) > 0) ? h('span', { class: 'muted small' }, ' ', i18nText("ui.did_not_fit_in_storage_2fd00242ff"), costChips(sc.overflow), ')') : null));
    }
    if (!list.childElementCount) list.append(h('li', {}, i18nText("ui.all_quiet_in_the_village_330fd36258")));
    body.append(list);
    if (s.raids.length) {
      const btn = h('button', { class: 'btn sky', type: 'button' }, i18nText("ui.see_defense_replays_db4b59b872"));
      btn.addEventListener('click', () => {
        this.closeAllModals();
        this.openLog();
      });
      body.append(h('div', { class: 'actions' }, btn));
    }
    const close = this.modal(i18nText("ui.welcome_back_346181d6c9"), body, [{ label: i18nText("ui.great_3765ea1603"), primary: true, onClick: () => close() }], 'normal', onClose);
  }

  // ------------------------------------------------------------ settings

  /**
   * Settings, in the order players look for things (re-audit design item 8): Sound, Notifications, Graphics, Privacy
   * and help, Account (online play, age group and spending); then Advanced (save code, earlier villages, server
   * address, testing tools, frame rate, analytics, start over). Opened from the net pill, online play comes first.
   */
  /** Settings (ui/settingsUi.ts, loaded on first open). */
  private openSettings(online = false): void {
    void this.settingsPanel().then((m) => m && new m.SettingsUi(this.settingsHost()).open(online));
  }

  /** What the Settings panel reads and calls on the HUD. */
  private settingsHost(): SettingsHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host's getters read the HUD's live fields
    const hud = this;
    return {
      c: hud.c,
      deps: hud.deps,
      bus: hud.bus,
      econ: hud.econ,
      get showFps() { return hud.showFps; },
      set showFps(v: boolean) { hud.showFps = v; },
      get fpsEl() { return hud.fpsEl; },
      modal: (...a) => hud.modal(...a),
      confirm: (...a) => hud.confirm(...a),
      toast: (...a) => hud.toast(...a),
      closeAllModals: () => hud.closeAllModals(),
      refresh: () => hud.refresh(),
      onlineSection: () => hud.onlineSection(),
      serverAddressBlock: () => hud.serverAddressBlock(),
      backupTitle: (b) => hud.backupTitle(b),
      restoreVillage: (key) => hud.restoreVillage(key),
    };
  }

  // ------------------------------------------------------------ toasts and modals

  /** Toasts shown this session, newest first (the News panel lists them). */
  private recentToasts: NewsItem[] = [];

  /** `log: false` keeps a passing remark (an empty collect) out of News and messages (P6-09). */
  toast(text: string, kind: 'info' | 'error' | 'success' = 'info', opts?: { log?: boolean }): void {
    if (kind === 'error') sound.play('error');
    const shown = i18nMessage(text);
    if (opts?.log !== false) this.recentToasts.unshift({ at: Date.now(), text: shown, kind });
    if (this.recentToasts.length > 20) this.recentToasts.length = 20;
    // Beast Mode UX-06: an error (a failed purchase among them) is announced at once.
    const el = h('div', { class: `toast ${kind}`, ...(kind === 'error' ? { role: 'alert' } : {}) }, shown);
    let gone = false;
    const dismiss = () => {
      if (gone) return;
      gone = true;
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 400);
    };
    // Audit M10: long messages stay long enough to read (toastTime.ts); a tap dismisses one sooner.
    el.addEventListener('click', dismiss);
    this.toasts.append(el);
    while (this.toasts.childElementCount > 3) this.toasts.firstElementChild?.remove();
    window.setTimeout(dismiss, toastMs(shown, kind));
  }

  /** Shadow Trials: the endless practice ladder. Clearly a practice mode, not other players. */
  openTrials(): void {
    const gd = localizedData(this.c.data);
    const best = this.c.state.trials.best;
    // P3-06: the tier to attempt may be the catch-up tier (the first of the Keep two below this one).
    const next = attemptTier(this.c.state.trials, hallLevel(this.c.state, gd), gd);
    const info = trialInfo(next, gd, trialVariant(this.c.state.trials, next));
    const alternate = canTryAlternate(this.c.state.trials, gd);
    const body = h('div', {});
    body.append(
      h('p', {}, i18nText("ui.an_endless_ladder_of_practice_fortress_5c41313067", { tier: this.c.data.hall.levels.length * this.c.data.trials.tiersPerHall, pct: Math.round(this.c.data.trials.powerGrowthPerTier * 100) })),
      h('p', { class: 'muted small' }, i18nText("ui.practice_mode_these_are_generated_fort_420a3ab093", { arg1: gd.trials.starsToClear })),
      h(
        'div',
        { class: 'log-row current' },
        h(
          'div',
          {},
          h('b', {}, i18nText("ui.tier_e94add5d59", { arg1: next, arg2: i18nMessage(info.layout.name) })),
          h('div', { class: 'muted small' }, i18nText("ui.clan_keep_d38018fadb", { arg1: info.hall, arg2: info.power > 1 ? i18nText("ui.defenses_e685095619", { arg1: info.power < 100 ? fmtDecimal(info.power, 2) : formatCompact(Math.round(info.power)) }) : '', arg3: info.modifiers.length ? i18nText("ui.message_c4f174b2a5", { arg1: info.modifiers.map((m) => m.name).join(', ') }) : '' })),
          h('div', { class: 'small' }, i18nMessage(info.layout.tip)),
          ...info.modifiers.map((m) => h('div', { class: 'small' }, i18nText("ui.message_d2599d42d8", { arg1: m.name, arg2: m.description }))),
        ),
        h('div', { class: 'cost' }, ...Object.entries(trialRewardsThrough(best, next, gd)).map(([k, v]) => h('span', { class: 'chip good' }, icon(icons[k as 'acorns' | 'dew' | 'moonstones']), formatNumber(v ?? 0)))),
      ),
      h('p', { class: 'muted small' }, best > 0 ? i18nText("ui.best_tier_you_can_replay_any_cleared_t_000ba0e5d5", { arg1: best }) : i18nText("ui.you_have_not_cleared_a_tier_yet_cb231a4e2d")),
    );
    // P6-06 (UIS-11): the ladder: what is cleared, and the ten tiers beyond the next with layout and modifiers;
    // a tier that pays Jade is marked with it.
    const ladder = h('div', { class: 'trial-ladder', 'data-id': 'trial-ladder' }, h('h3', {}, t('trials.ladder')));
    if (best > 0) ladder.append(h('p', { class: 'muted small' }, t('trials.cleared', { best })));
    for (let tier = next + 1; tier <= next + 10; tier++) {
      const ti = trialInfo(tier, gd);
      const jade = trialReward(tier, gd).moonstones ?? 0;
      ladder.append(
        h(
          'div',
          { class: 'log-row trial-step' },
          h('div', {}, h('b', {}, i18nText("ui.tier_e94add5d59", { arg1: tier, arg2: i18nMessage(ti.layout.name) })), ti.modifiers.length ? h('div', { class: 'muted small' }, i18nList(ti.modifiers.map((m) => m.name))) : null),
          jade > 0 ? h('span', { class: 'chip good' }, icon(icons.moonstones), formatNumber(jade)) : null,
        ),
      );
    }
    body.append(ladder);
    // A stepper for replays (no reward): any cleared tier, not only the best.
    let replayTier = best;
    const replayBtn = h('button', { class: 'btn ghost', type: 'button', 'data-id': 'trial-replay' }, i18nText("ui.replay_tier_ba6a185124", { arg1: replayTier })) as HTMLButtonElement;
    const step = (d: number) => {
      replayTier = Math.min(best, Math.max(1, replayTier + d));
      replayBtn.textContent = i18nText("ui.replay_tier_ba6a185124", { arg1: replayTier });
    };
    if (best > 0) {
      body.append(
        h(
          'div',
          { class: 'actions trial-stepper' },
          h('button', { class: 'btn ghost', type: 'button', 'aria-label': '−', 'data-id': 'trial-down', onclick: () => step(-1) }, '−'),
          replayBtn,
          h('button', { class: 'btn ghost', type: 'button', 'aria-label': '+', 'data-id': 'trial-up', onclick: () => step(1) }, '+'),
        ),
      );
    }
    if (alternate) body.append(h('p', { class: 'note' }, i18nText("ui.stuck_on_tier_you_can_switch_it_to_a_d_36ad80b724", { arg1: next, arg2: gd.trials.maxAlternates - (this.c.state.trials.alternate ?? 0) })));
    // P3-07: the daily drill (practice against this fortress with a full camp of your own warriors; nothing spent).
    const drillOpen = Boolean(this.deps.onDrill && gd.daily.drill && Object.keys(drillArmy(this.c.state, gd)).length);
    if (drillOpen) body.append(h('p', { class: 'small drill-line' }, drillAvailable(this.c.state, this.c.now(), gd) ? t('drill.about') : t('drill.doneToday')));
    const close = this.modal(i18nText("ui.shadow_trials_340bccf3a7"), body, [
      alternate && { label: i18nText("ui.try_a_different_fortress_d0b3ff0e49"), onClick: () => { const r = this.c.dispatch({ type: 'trialAlternate' }); close(); if (r.ok) this.openTrials(); else this.toast(i18nMessage(r.message, true), 'error'); } },
      drillOpen && { label: t('drill.button'), onClick: () => { close(); this.deps.onDrill?.(); } },
      { label: i18nText("ui.scout_tier_8fde370df8", { arg1: next }), primary: true, onClick: () => { close(); this.deps.onTrial(next); } },
    ]);
    replayBtn.addEventListener('click', () => {
      close();
      this.deps.onTrial(replayTier);
    });
  }

  modal(
    title: string,
    body: HTMLElement,
    buttons: (false | undefined | null | { label: string; primary?: boolean; danger?: boolean; onClick: () => void })[] = [],
    size: 'normal' | 'wide' = 'normal',
    onClose?: () => void,
  ): () => void {
    const backdrop = h('div', { class: 'modal-backdrop' });
    let closed = false;
    sound.play('open');
    // Dialog accessibility (client re-audit item 15): named by its title, focus moves in, Tab
    // stays inside the top dialog, and focus goes back where it was when the dialog closes.
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const titleId = `modal-title-${++Hud.modalSeq}`;
    const close = () => {
      if (closed) return;
      closed = true;
      sound.play('close');
      // Art audit F10: the dialog fades and shrinks away (at once with reduced motion).
      removeWithExit(backdrop);
      document.removeEventListener('keydown', onKey);
      this.openModals.delete(close);
      onClose?.();
      // Back to the opener if it is still on screen, else into the dialog now on top.
      const below = [...this.modalRoot.querySelectorAll<HTMLElement>('.modal-backdrop:not(.out) .modal')].pop() ?? null;
      const target = opener && opener.isConnected && !opener.closest('[hidden]') ? opener : below;
      if (target && !document.querySelector('.modal-backdrop .modal:focus-within')) target.focus({ preventScroll: true });
    };
    this.openModals.add(close);
    const focusables = (): HTMLElement[] =>
      [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !el.closest('[hidden]') && el.getClientRects().length > 0,
      );
    const onKey = (e: KeyboardEvent) => {
      // Only the dialog on top answers (a confirm opened over Settings closes first).
      if (backdrop !== [...this.modalRoot.querySelectorAll('.modal-backdrop:not(.out)')].pop()) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'Tab') {
        const items = focusables();
        if (!items.length) {
          e.preventDefault();
          panel.focus();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const inside = panel.contains(document.activeElement);
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel || !inside)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const footer = h('div', { class: 'modal-foot' });
    for (const b of buttons) {
      if (!b) continue;
      footer.append(h('button', { class: `btn${b.primary ? ' primary' : ''}${b.danger ? ' danger' : ''}`, type: 'button', onclick: b.onClick }, b.label));
    }
    const panel = h(
      'div',
      { class: `modal ${size}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' },
      h('div', { class: 'modal-head' }, h('h2', { id: titleId }, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': i18nText("ui.close_7d9eb7acb1"), onclick: close }, icon(icons.close))),
      h('div', { class: 'modal-body' }, body),
      footer.childElementCount ? footer : null,
    );
    backdrop.append(panel);
    backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === backdrop) close();
    });
    document.addEventListener('keydown', onKey);
    this.modalRoot.append(backdrop);
    // The dialog itself takes focus (screen readers announce its title; no keyboard pops up for a text field).
    panel.focus({ preventScroll: true });
    return close;
  }

  private static modalSeq = 0;

  /**
   * Close whatever is on top (Android Back, client re-audit item 6): the top dialog (including the
   * in-game legal page frame), else the building sheet. Returns false when nothing was open.
   */
  closeTop(): boolean {
    const top = [...this.openModals].pop();
    if (top) {
      top();
      return true;
    }
    if (!this.sheet.hidden) {
      this.bus.emit('select', null);
      return true;
    }
    return false;
  }

  /** Close the building sheet if one is open (the tutorial's step 3, C-01); dialogs stay as they are. */
  closeSheet(): void {
    if (!this.sheet.hidden) this.bus.emit('select', null);
  }

  closeAllModals(): void {
    for (const close of [...this.openModals]) close();
  }

  confirm(title: string, message: string | HTMLElement, confirmLabel: string, danger = false, cancelLabel = i18nText("ui.keep_it_fdce5da2ce")): Promise<boolean> {
    return new Promise((resolve) => {
      let answer = false;
      const close = this.modal(
        title,
        typeof message === 'string' ? h('p', {}, message) : message,
        [
          { label: cancelLabel, onClick: () => close() },
          { label: confirmLabel, primary: !danger, danger, onClick: () => { answer = true; close(); } },
        ],
        'normal',
        // Closing with X, Escape or the backdrop counts as "no".
        () => resolve(answer),
      );
    });
  }
}
