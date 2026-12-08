import { messageText as ownedText, labelText } from '../ui/i18n';
import { pointLabel, t } from '../ui/i18n';
import { scaledPx } from './textScale';
import Phaser from 'phaser';
import { BODY_FONT, canvasTextStyle, DISPLAY_FONT } from './fonts';
import { queueArt } from './artManifest';
import { drainEvents, type BattleSession } from '../../gameplay/control/battleSession';
import { buildingDef } from '../../gameplay/sim/data';
import { airborne, deployBlock, destruction, isAbility, stars as starsOf, type SimBuilding, type SmokeCloud } from '../../gameplay/sim/battle/battle';
import { coverLeft, pointAt } from '../../gameplay/sim/battle/infiltration';
import { HEROES, WARRIORS } from '../../gameplay/sim/progression';
import { isHidden } from '../../gameplay/sim/battle/warriors';
import { GROUND_PAD, Keys, TEX_SCALE, addSurroundings, groundScale, buildingOrigin, buildingScale, buildingTexture, ensureTextures, troopSize, holdBuildingTextures, releaseBuildingTextures, paintTroopFrames, removeTroopFrames, troopFrameKey } from './assets';
import { CameraControl } from './cameraControl';
import { TILE_H, TILE_W, depthFor, footprintCenter, mapBounds, tileToWorld, worldToTile } from './iso';
import { noteBattleFps, quality } from './quality';
import { expectedFps, frames, refreshHz, slowDown } from './frameRate';
import { PREP_OWNER } from './battlePrepaint';
import { addScenery, canvasRenderer, tintedTexture, debris, deathPuff, keepCollapse, makeTracer, muzzleFlash, perfectBanner, resourceBurst, ruinFamily, ruinTexture, starSlam, targetLine, troopRing, updateTracer } from './fx';
import { haptic, sound } from '../audio/sound';
import { placeCallout, type CalloutBox } from './calloutLayout';
import { OPENING_GLIDE_MS, OPENING_HOLD_MS, actionShot, battleOpening, type WorldBox } from './cameraFrame';
import { DAMAGE_TINT, calmEffects, damageStage, reducedMotion, turnToward, warriorFrame, warriorPose } from './motion';
import { chainFeel, chainNote, chainTier } from './chain';
import { fireBudget, heat } from './rampage';
import { RuinFires } from './ruinFires';
import { cycleIndex, type ArrowDir } from './keyNav';
import { fmtNumber } from '../ui/i18n';
import { BARREL_ORIGIN_X, BARREL_REACH, barrelTexture, crackTexture } from './battleMarks';

export interface BattleHooks {
  selectedTroop(): string | null;
  deployFailed(reason: 'zone' | 'full' | 'none' | 'empty'): void;
  deployed(): void;
  /**
   * The part of the screen the battle HUD leaves free, as insets from each edge in CSS px. The start camera fits
   * every open Infiltration Point inside it, and points outside it get an edge chevron (re-audit design item 1).
   */
  safeArea?(): ScreenInsets;
  /** The scene hands the HUD a view of the map: where each point is on screen, and how to show one. */
  attachView?(view: BattleView): void;
  /** A one-line message for the player (the battle HUD's toast). */
  notice?(text: string): void;
  /**
   * P6-11: a card the player can still drop from is selected (warriors left, or an ability with charges). While it is,
   * the camera stays on the entry points; once it is not, it follows the fight.
   */
  cardArmed?(): boolean;
  /** P6-01: a tap on Infiltration Point `point` with a squad formation armed; returns how many warriors were ordered in (0: not a squad tap). */
  squadTap?(point: number): number;
  /** Rampage: how hot the raid runs, 0..1 (a long wreck chain); the HUD glows at the screen's edges. 0 ends it. */
  heat?(level: number): void;
}

/** A camera position: zoom (CSS px per world px) and the world point at the canvas centre. */
interface CameraShot {
  zoom: number;
  x: number;
  y: number;
}

export interface ScreenInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** An Infiltration Point as the HUD sees it: CSS px from the viewport's top-left. */
interface EntryOnScreen {
  index: number;
  label: string;
  /** Warrior space it still hides (0: full). */
  left: number;
  x: number;
  y: number;
  /** Inside the HUD-free area (with a small margin). */
  inside: boolean;
}

export interface BattleView {
  entries(): EntryOnScreen[];
  /** Pan (keeping the zoom) until this point sits inside the free area. */
  showPoint(index: number): void;
  /** Draw the path from this point to the Keep and ring the defenses covering it (null clears it). */
  highlightPath(index: number | null): void;
  /** Fit every open point in the free area again. */
  fit(): void;
  /**
   * Blueprint A11Y-2: move the keyboard target one step (open Infiltration Points for warriors, standing defenses
   * for an ability), mark it on the map and bring it into view. Null when there is nothing to aim at.
   */
  keyAim(dir: ArrowDir, ability: boolean): KeyTarget | null;
  /** Send the selected card to the keyboard target, as a tap there would (false: no target yet). */
  keyDeploy(): boolean;
}

/** What the keyboard aims at: an Infiltration Point by index, or a defense by its building type. */
export type KeyTarget = { kind: 'point'; index: number } | { kind: 'defense'; type: string };

export interface BattleSceneInit {
  session: BattleSession;
  hooks: BattleHooks;
  renderScale: number;
}

interface BView {
  /** Dimmed with alpha because the Canvas renderer ignores the jam tint. */
  dimmed?: boolean;
  image: Phaser.GameObjects.Image;
  bar: Phaser.GameObjects.Graphics;
  destroyed: boolean;
  lastHp: number;
  /** Sabotage marker and recovery ring, created on first jam. */
  jam: Phaser.GameObjects.Image | null;
  ring: Phaser.GameObjects.Graphics | null;
  /** White hit flash ends at this scene time (0: none); `flashAt` throttles it under rapid hits. */
  flashUntil: number;
  flashAt: number;
  /** The warrior this defense last locked on to (a new lock draws a targeting line). */
  lockedOn: number;
  /** Damage stage shown (art audit F7: 0, 1 at 66 % health, 2 at 33 %), its crack overlay and next smoke puff time. */
  stage: 0 | 1 | 2;
  cracks: Phaser.GameObjects.Image | null;
  smokeAt: number;
  /** Barrel showing where a defense aims (art audit F27), its angle (radians) and the end of a recoil. */
  aim: Phaser.GameObjects.Image | null;
  aimAngle: number;
  recoilUntil: number;
}

interface SView {
  lobes: Phaser.GameObjects.Image[];
  edge: Phaser.GameObjects.Graphics;
}

interface TView {
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  bar: Phaser.GameObjects.Graphics;
  dead: boolean;
  baseScale: number;
  lastHp: number;
  /** Role-coloured ground ring (art re-audit item 1). */
  ring: Phaser.GameObjects.Image;
  /** White hit flash ends at this scene time. */
  flashUntil: number;
  /** The troop's own texture key (under the Canvas renderer the image may show a tinted copy). */
  key: string;
}

const OVER = 1_000_000;
/** Ability names by live troop id, for the floating callouts. */
// P6-08: heroes too (the Shadow Captain's Rally had no callout: the names came from roster warriors only).
const ABILITY_NAME = new Map([...WARRIORS.filter((w) => w.liveTroop).map((w) => [w.liveTroop!, w.ability.name] as const), ...HEROES.map((h) => [h.id, h.ability.name] as const)]);
const COUNTER_LABEL: Record<string, string> = { lit: 'Lit up!', repair: 'Repaired!', grounded: 'Grounded!' };
/** Milliseconds between callouts over the same troop or building, so a fight stays readable. */
const CALLOUT_GAP_MS = 1400;
const AIR_HEIGHT = 46;
/** Defense barrels at this size (world px per texture unit). */
const BARREL_SCALE = 1.1;
/**
 * Lowest start zoom (CSS px per world px) when fitting every open point: a whole 40-tile base is about 2,400 world px
 * wide, so a 390 px phone needs ~0.14. Below this a narrow phone gets edge chevrons instead (rings would be too small).
 */
const FIT_FLOOR = 0.14;
/** World margin around the map that the camera may show: the start fit looks past the island's edge, and on a tall phone
 * the bounds' height (not FIT_FLOOR) would otherwise cap how far it can zoom out. */
const BATTLE_BOUNDS_PAD = 2800;
/** A tap this close (CSS px) to an open point's ring still counts: the warriors go to the nearest free tile inside it. */
const SNAP_CSS_PX = 26;

/**
 * How hard the battle music drives (`sound.musicIntensity`): 0 while scouting, 1 once the battle
 * starts, 2 after the first star, 3 for the last stand (two stars, or the last 30 seconds).
 */
function battleMusicLevel(scouting: boolean, stars: number, secondsLeft: number): number {
  if (scouting) return 0;
  if (stars >= 2 || secondsLeft <= 30) return 3;
  return stars >= 1 ? 2 : 1;
}

export class BattleScene extends Phaser.Scene {
  private session!: BattleSession;
  private hooks!: BattleHooks;
  private renderScale = 1;
  private cam!: CameraControl;
  private bviews: BView[] = [];
  private tviews: TView[] = [];
  private lastCallout = new Map<string, number>();
  private pviews = new Map<number, Phaser.GameObjects.Image>();
  /** Tracer streaks behind projectiles, with the last drawn position. */
  private ptrails = new Map<number, { img: Phaser.GameObjects.Image; x: number; y: number }>();
  /** Stars already celebrated, the 100% banner, and the Keep-collapse slow motion (scene time it ends). */
  private starsShown = 0;
  private perfectShown = false;
  private slowUntil = 0;
  /** The ×N stamp of the running wreck chain (`render/chain.ts`): the number and its shout. */
  private chainStamp: Phaser.GameObjects.Text[] | null = null;
  /** Rampage (`rampage.ts`): the fires on fallen buildings' ruins and the heat last told to the HUD. */
  private fires: RuinFires | null = null;
  private heatShown = 0;
  private sviews = new Map<number, SView>();
  private zone!: Phaser.GameObjects.Graphics;
  /** Infiltration Points: circles on the ground and a label (letter + space left) over each. */
  private entryGfx: Phaser.GameObjects.Graphics | null = null;
  private entryLabels: Phaser.GameObjects.Text[] = [];
  private entrySig = '';
  private zoneFade: Phaser.Tweens.Tween | null = null;

  constructor() {
    super('battle');
  }

  init(data: BattleSceneInit): void {
    this.session = data.session;
    this.hooks = data.hooks;
    this.renderScale = data.renderScale;
    this.bviews = [];
    this.tviews = [];
    this.pviews = new Map();
    this.ptrails = new Map();
    this.starsShown = 0;
    this.perfectShown = false;
    this.slowUntil = 0;
    this.chainStamp = null;
    this.fires = null;
    this.heatShown = 0;
    this.sviews = new Map();
    this.entryGfx = null;
    this.entryLabels = [];
    this.entrySig = '';
    this.lastCallout = new Map();
    this.liveCallouts = [];
    this.opening = null;
  }

  preload(): void {
    queueArt(this);
  }

  /** Drawing with Canvas (no WebGL): tints are ignored, so some cues use alpha instead. */
  private canvasMode = false;

  /** Reduced motion (no warrior hop, lean or lunge; barrels turn at once) and whether damaged buildings smoke. */
  private reduced = false;
  private smokeOn = true;
  /** Warriors lean into steps and swings (not on the low profile, art audit F6). */
  private leanOn = true;

  create(): void {
    this.canvasMode = canvasRenderer(this);
    this.reduced = reducedMotion();
    this.smokeOn = quality().profile !== 'low' && !this.reduced;
    this.leanOn = quality().profile !== 'low';
    const gd = this.session.data;
    ensureTextures(this, gd);
    const mapSize = gd.economy.mapSize;
    const mb = mapBounds(mapSize);
    this.add.image(mb.x - GROUND_PAD, mb.y - GROUND_PAD, Keys.ground).setOrigin(0, 0).setScale(groundScale(this.textures, mapSize)).setDepth(-10);
    addSurroundings(this, mapSize, undefined, BATTLE_BOUNDS_PAD + 100);
    addScenery(this, mapSize);
    this.cam = new CameraControl(this, {
      renderScale: this.renderScale,
      onTap: (x, y) => this.tryDeployAt(x, y, true),
      onHold: (x, y) => this.tryDeployAt(x, y, false),
      onZoom: () => this.rescaleOverlays(),
      minZoom: FIT_FLOOR,
    });
    this.cam.setBounds(mb.x - BATTLE_BOUNDS_PAD, mb.y - BATTLE_BOUNDS_PAD, mb.width + BATTLE_BOUNDS_PAD * 2, mb.height + BATTLE_BOUNDS_PAD * 2);
    const cssW = this.scale.width / this.renderScale;
    this.cam.setZoom(Phaser.Math.Clamp(cssW / (18 * 64), 0.42, 1));
    const c = tileToWorld(mapSize / 2, mapSize / 2);
    this.cameras.main.centerOn(c.x, c.y);

    for (const b of this.session.sim.buildings) this.bviews.push(this.makeBuilding(b));
    // Report section 5 step 3 (device F1): this base's art stays while the battle shows it; the last
    // base's (scouting, Next, replays) can go once this scene shuts down.
    holdBuildingTextures(this.textures, 'battle', this.bviews.map((v) => v.image.texture.key));
    // Beast Mode STB-07: the prepainted looks are held by this scene now.
    releaseBuildingTextures(this.textures, PREP_OWNER);
    // Art audit F6: the army's walk and strike frames now, not on the first deploy (a paint mid-battle is a hitch).
    if (!this.canvasMode) for (const type of Object.keys(this.session.setup.army ?? {})) {
      this.framesTried.add(type);
      for (const k of paintTroopFrames(this.textures, [type])) this.frameKeys.add(k);
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      releaseBuildingTextures(this.textures, 'battle');
      for (const k of this.tintKeys) if (this.textures.exists(k)) this.textures.remove(k);
      this.tintKeys.clear();
      this.tellHeat(0);
      removeTroopFrames(this.textures, this.frameKeys);
      this.frameKeys.clear();
    });
    this.fires = new RuinFires(this, { budget: fireBudget(quality().profile, this.reduced), reduced: this.reduced, canvas: this.canvasMode, overDepth: OVER - 21 });
    this.zone = this.add.graphics().setDepth(-4).setAlpha(0);
    this.drawZone();
    this.drawEntry();
    if (this.session.mode !== 'replay') this.flashZone(2500);
    // Open on every open point (re-audit design item 1); the HUD is laid out by now.
    this.pathGfx = this.add.graphics().setDepth(-2);
    this.fitEntry();
    this.startOpening();
    const refit = () => {
      // Turning the phone before the first warrior goes in shows the whole base again.
      if (!this.session.deployments.length) this.time.delayedCall(60, () => this.fitEntry());
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, refit);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, refit));
    // P6-11: a touch on the map is the player's camera: the action frame waits 3 s after one.
    const touched = () => {
      this.lastTouchAt = this.time.now;
      this.glide?.stop();
      this.glide = null;
    };
    this.input.on('pointerdown', touched);
    this.input.on('wheel', touched);
    this.hooks.attachView?.({
      entries: () => this.entriesOnScreen(),
      showPoint: (i) => this.showPoint(i),
      highlightPath: (i) => this.highlightPath(i),
      fit: () => this.fitEntry(),
      keyAim: (dir, ability) => this.keyAim(dir, ability),
      keyDeploy: () => this.keyDeploy(),
    });
  }

  // ------------------------------------------------------------ keyboard target (blueprint A11Y-2)

  private keyGfx: Phaser.GameObjects.Graphics | null = null;
  /** The aimed target: a point index or a building index into `sim.buildings`. */
  private keyTarget: { kind: 'point' | 'defense'; index: number } | null = null;

  /** Open points (warriors) or standing, visible defenses (abilities), in a fixed order. */
  private keyCandidates(ability: boolean): number[] {
    const sim = this.session.sim;
    if (!ability) {
      const entry = sim.entry;
      if (!entry) return [];
      return entry.points.map((_, i) => i).filter((i) => coverLeft(entry, i) > 0);
    }
    return sim.buildings.map((b, i) => ({ b, i })).filter(({ b }) => b.kind === 'defense' && !b.destroyed && !b.hidden).map(({ i }) => i);
  }

  private keyWorld(t: { kind: 'point' | 'defense'; index: number }): { x: number; y: number } | null {
    const sim = this.session.sim;
    if (t.kind === 'point') {
      const p = sim.entry?.points[t.index];
      return p ? tileToWorld(p.x, p.y) : null;
    }
    const b = sim.buildings[t.index];
    return b ? footprintCenter(b.x, b.y, b.size) : null;
  }

  private keyAim(dir: ArrowDir, ability: boolean): KeyTarget | null {
    const s = this.session;
    if (s.mode !== 'live' || s.sim.ended) return null;
    const kind = ability ? 'defense' : 'point';
    const list = this.keyCandidates(ability);
    const at = this.keyTarget && this.keyTarget.kind === kind ? list.indexOf(this.keyTarget.index) : -1;
    const next = cycleIndex(at, list.length, dir);
    if (next < 0) {
      this.clearKeyTarget();
      return null;
    }
    this.keyTarget = { kind, index: list[next] };
    this.drawKeyTarget();
    this.lastTouchAt = this.time.now;
    this.glide?.stop();
    this.glide = null;
    if (kind === 'point') this.showPoint(list[next]);
    else {
      const w = this.keyWorld(this.keyTarget)!;
      if (!this.cameras.main.worldView.contains(w.x, w.y)) this.cameras.main.pan(w.x, w.y, 250, 'Sine.easeInOut');
    }
    return kind === 'point' ? { kind, index: list[next] } : { kind, type: s.sim.buildings[list[next]].type };
  }

  private drawKeyTarget(): void {
    const t = this.keyTarget;
    if (!t) return;
    const w = this.keyWorld(t);
    if (!w) return;
    const g = (this.keyGfx ??= this.add.graphics().setDepth(OVER - 40));
    g.clear();
    const z = this.cam.userZoom;
    let rx: number;
    let ry: number;
    if (t.kind === 'point') {
      const r = this.session.sim.entry!.radius;
      rx = (r * TILE_W) / Math.SQRT2 + 10 / z;
      ry = (r * TILE_H) / Math.SQRT2 + 5 / z;
    } else {
      const size = this.session.sim.buildings[t.index].size;
      rx = ((size + 1) * TILE_W) / 2;
      ry = ((size + 1) * TILE_H) / 2;
    }
    // A white-and-ink double ring: visible on grass, on rings and on smoke.
    g.lineStyle(7 / z, 0x26303d, 0.85);
    g.strokeEllipse(w.x, w.y, rx * 2, ry * 2);
    g.lineStyle(3.5 / z, 0xffffff, 1);
    g.strokeEllipse(w.x, w.y, rx * 2, ry * 2);
  }

  private clearKeyTarget(): void {
    this.keyTarget = null;
    this.keyGfx?.clear();
  }

  /** A deployable tile inside point `i`, the nearest to its centre (null when the point is full or covered). */
  private pointTile(i: number): { tx: number; ty: number } | null {
    const sim = this.session.sim;
    const entry = sim.entry;
    if (!entry) return null;
    const p = entry.points[i];
    const n = sim.grid.size;
    const r = Math.ceil(entry.radius);
    let best: { tx: number; ty: number } | null = null;
    let bestD = Infinity;
    for (let ty = Math.floor(p.y) - r; ty <= Math.floor(p.y) + r; ty++) {
      for (let tx = Math.floor(p.x) - r; tx <= Math.floor(p.x) + r; tx++) {
        if (tx < 0 || ty < 0 || tx >= n || ty >= n || !sim.deployable[ty * n + tx] || pointAt(entry, tx, ty) !== i) continue;
        const d = Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y);
        if (d < bestD) {
          bestD = d;
          best = { tx: tx + 0.5, ty: ty + 0.5 };
        }
      }
    }
    return best;
  }

  private keyDeploy(): boolean {
    const t = this.keyTarget;
    if (!t) return false;
    if (t.kind === 'point') {
      const tile = this.pointTile(t.index);
      const w = tile ? tileToWorld(tile.tx, tile.ty) : this.keyWorld(t);
      if (!w) return false;
      this.tryDeployAt(w.x, w.y, true);
    } else {
      const w = this.keyWorld(t);
      if (!w) return false;
      this.tryDeployAt(w.x, w.y, true);
    }
    // A destroyed defense or a filled point is no longer a target.
    if (t.kind === 'defense' && this.session.sim.buildings[t.index]?.destroyed) this.clearKeyTarget();
    else this.drawKeyTarget();
    return true;
  }

  // ------------------------------------------------------------ start camera, chevrons, path highlight

  private pathGfx: Phaser.GameObjects.Graphics | null = null;
  private pathIndex: number | null = null;

  /** The free area in CSS px (viewport coordinates) and the canvas's CSS size and offset. */
  private freeArea(): { left: number; top: number; right: number; bottom: number; cssW: number; cssH: number; ox: number; oy: number } {
    const r = this.game.canvas.getBoundingClientRect();
    const cssW = r.width || this.scale.width / this.renderScale;
    const cssH = r.height || this.scale.height / this.renderScale;
    const a = this.hooks.safeArea?.() ?? { top: 0, right: 0, bottom: 0, left: 0 };
    return { left: a.left, top: a.top, right: cssW - a.right, bottom: cssH - a.bottom, cssW, cssH, ox: r.left, oy: r.top };
  }

  /** World point to CSS px inside the canvas. */
  private toCss(wx: number, wy: number): { x: number; y: number } {
    const cam = this.cameras.main;
    const k = 1 / this.renderScale;
    return { x: (wx - cam.worldView.x) * cam.zoom * k, y: (wy - cam.worldView.y) * cam.zoom * k };
  }

  /** Open points (all of them once every point is full, so the camera still has something to frame). */
  private framedPoints(): { x: number; y: number }[] {
    const entry = this.session.sim.entry;
    if (!entry) return [];
    const open = entry.points.filter((_, i) => coverLeft(entry, i) > 0);
    return (open.length ? open : entry.points).map((p) => tileToWorld(p.x, p.y));
  }

  /** Zoom and world centre that put every open point's ring inside the free area (down to FIT_FLOOR), or null. */
  private entryFit(): CameraShot | null {
    const pts = this.framedPoints();
    if (!pts.length) return null;
    const entry = this.session.sim.entry!;
    const fa = this.freeArea();
    // Ring half-sizes in world px; a 22 px label sits above each ring.
    const rx = (entry.radius * TILE_W) / Math.SQRT2;
    const ry = (entry.radius * TILE_H) / Math.SQRT2;
    const minX = Math.min(...pts.map((p) => p.x)) - rx;
    const maxX = Math.max(...pts.map((p) => p.x)) + rx;
    const minY = Math.min(...pts.map((p) => p.y)) - ry;
    const maxY = Math.max(...pts.map((p) => p.y)) + ry;
    const pad = 14;
    const labelPx = 24;
    const availW = Math.max(60, fa.right - fa.left - pad * 2);
    const availH = Math.max(60, fa.bottom - fa.top - pad * 2 - labelPx);
    const z = Phaser.Math.Clamp(Math.min(availW / (maxX - minX), availH / (maxY - minY)), Math.max(FIT_FLOOR, this.cam.minZoom()), 0.9);
    // Put the middle of the points at the middle of the free area (the label band sits above it).
    const fx = (fa.left + fa.right) / 2 - fa.cssW / 2;
    const fy = (fa.top + labelPx + fa.bottom) / 2 - fa.cssH / 2;
    return { zoom: z, x: (minX + maxX) / 2 - fx / z, y: (minY + maxY) / 2 - fy / z };
  }

  private applyShot(s: CameraShot): void {
    this.cam.stop();
    this.cam.setZoom(s.zoom);
    this.cameras.main.centerOn(s.x, s.y);
    this.rescaleOverlays();
  }

  /** Zoom and pan so every open point's ring sits inside the free area (during the opening shot: where it glides to). */
  private fitEntry(): void {
    const f = this.entryFit();
    if (!f) return;
    if (this.opening) this.opening.target = f;
    else this.applyShot(f);
  }

  /** The opening shot in progress (art audit F4): the base up close, then a glide out to `target`. */
  private opening: { target: CameraShot; timer: Phaser.Time.TimerEvent | null; tween: Phaser.Tweens.Tween | null } | null = null;

  /**
   * Art audit F4: on a portrait phone the fit of every point is ~0.14 zoom (a postage-stamp base). Show the base at a
   * readable zoom first, hold, then glide out to the fit. A touch, a replay or reduced motion skips it.
   */
  private startOpening(): void {
    const target = this.entryFit();
    if (!target) return;
    const fa = this.freeArea();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of this.bviews) {
      if (!v.image.visible) continue;
      const b = v.image.getBounds();
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom);
    }
    const zoom = battleOpening({ fitZoom: target.zoom, baseW: x1 - x0, baseH: y1 - y0, freeW: fa.right - fa.left, freeH: fa.bottom - fa.top, skip: this.session.mode === 'replay' || reducedMotion() });
    if (zoom === null) return;
    const fx = (fa.left + fa.right) / 2 - fa.cssW / 2;
    const fy = (fa.top + fa.bottom) / 2 - fa.cssH / 2;
    const from: CameraShot = { zoom, x: (x0 + x1) / 2 - fx / zoom, y: (y0 + y1) / 2 - fy / zoom };
    this.applyShot(from);
    const op: NonNullable<BattleScene['opening']> = { target, timer: null, tween: null };
    this.opening = op;
    const finish = (pointer?: Phaser.Input.Pointer) => {
      // The touch that skips the shot is only that: no deploy where it landed, no held repeat (second verification 2026-11-14).
      if (this.opening !== op) return;
      if (pointer && typeof pointer.id === 'number') this.cam.swallow(pointer.id);
      op.timer?.remove();
      op.tween?.stop();
      this.opening = null;
      this.input.off('pointerdown', finish);
      this.applyShot(op.target);
    };
    this.input.once('pointerdown', finish);
    op.timer = this.time.delayedCall(OPENING_HOLD_MS, () => {
      op.tween = this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: OPENING_GLIDE_MS,
        ease: 'Cubic.easeInOut',
        onUpdate: (tw) => {
          const k = tw.getValue() ?? 0;
          const t = op.target;
          // Zoom eases in log space so the glide feels even; the centre follows the zoom.
          this.applyShot({ zoom: from.zoom * Math.pow(t.zoom / from.zoom, k), x: from.x + (t.x - from.x) * k, y: from.y + (t.y - from.y) * k });
        },
        onComplete: () => finish(),
      });
    });
  }

  private entriesOnScreen(): EntryOnScreen[] {
    const entry = this.session.sim.entry;
    if (!entry) return [];
    const fa = this.freeArea();
    // Inside means at least half the ring shows in the free area: then a tap on it works (near misses snap in).
    const z = this.cam.userZoom;
    const hx = ((entry.radius * TILE_W) / Math.SQRT2) * z * 0.5;
    const hy = ((entry.radius * TILE_H) / Math.SQRT2) * z * 0.5;
    return entry.points.map((p, i) => {
      const w = tileToWorld(p.x, p.y);
      const c = this.toCss(w.x, w.y);
      // During the opening shot the camera is on its way to frame every point: no chevrons for that moment.
      const inside = Boolean(this.opening) || (c.x - hx > fa.left && c.x + hx < fa.right && c.y - 4 > fa.top && c.y + hy < fa.bottom);
      return { index: i, label: p.label, left: coverLeft(entry, i), x: c.x + fa.ox, y: c.y + fa.oy, inside };
    });
  }

  // ------------------------------------------------------------ P6-11: the action frame

  private actionOn = false;
  private actionNextAt = 0;
  private lastTouchAt = -Infinity;
  private glide: Phaser.Tweens.Tween | null = null;

  /** Glide (log-space zoom, centre following) to a shot; instant with reduced motion. */
  private glideTo(to: CameraShot, ms: number): void {
    this.glide?.stop();
    this.glide = null;
    if (reducedMotion() || ms <= 0) return this.applyShot(to);
    const cam = this.cameras.main;
    const from: CameraShot = { zoom: this.cam.userZoom, x: cam.midPoint.x, y: cam.midPoint.y };
    this.glide = this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: ms,
      ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 0;
        this.applyShot({ zoom: from.zoom * Math.pow(to.zoom / from.zoom, k), x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
      },
    });
  }

  /** The living warriors and the buildings they are hitting, in world px. */
  private actionBox(): WorldBox | null {
    const sim = this.session.sim;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (tx: number, ty: number) => {
      const w = tileToWorld(tx, ty);
      x0 = Math.min(x0, w.x); y0 = Math.min(y0, w.y); x1 = Math.max(x1, w.x); y1 = Math.max(y1, w.y);
    };
    // The main group: the three quarters of the living warriors nearest their middle (a straggler or a far flank
    // would otherwise frame the whole base again).
    const alive = sim.troops.filter((t) => !t.dead && !t.summoned);
    if (!alive.length) return null;
    const mx = alive.reduce((a, t) => a + t.x, 0) / alive.length;
    const my = alive.reduce((a, t) => a + t.y, 0) / alive.length;
    const near = [...alive].sort((a, z) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(z.x - mx, z.y - my)).slice(0, Math.max(1, Math.ceil(alive.length * 0.75)));
    for (const t of near) {
      add(t.x, t.y);
      const b = t.target >= 0 ? sim.buildings[t.target] : undefined;
      if (b && !b.destroyed) add(b.x + b.size / 2, b.y + b.size / 2);
    }
    return x0 === Infinity ? null : { x0, y0, x1, y1 };
  }

  /**
   * Once the player has deployed and no card with warriors left is selected, follow the fight (re-framed at most once
   * a second, never within 3 s of a touch); arming a card again glides back to the entry points.
   */
  private actionCamera(time: number): void {
    const s = this.session;
    if (s.mode !== 'live' || this.opening || !s.deployments.length || s.sim.ended) return;
    const armed = this.hooks.cardArmed?.() ?? true;
    if (armed) {
      if (this.actionOn) {
        this.actionOn = false;
        const f = this.entryFit();
        if (f) this.glideTo(f, 450);
      }
      return;
    }
    if (time - this.lastTouchAt < 3000 || time < this.actionNextAt) return;
    this.actionNextAt = time + 1000;
    const box = this.actionBox();
    if (!box) return;
    const fit = this.entryFit();
    const fa = this.freeArea();
    const shot = actionShot(box, fa, Math.max(fit?.zoom ?? FIT_FLOOR, this.cam.minZoom()));
    // A small change is not worth moving for.
    const cam = this.cameras.main;
    const dz = Math.abs(Math.log(shot.zoom / this.cam.userZoom));
    const dp = Math.hypot(shot.x - cam.midPoint.x, shot.y - cam.midPoint.y) * shot.zoom;
    if (this.actionOn && dz < 0.08 && dp < 40) return;
    this.actionOn = true;
    this.glideTo(shot, 900);
  }

  /** Glide the camera (same zoom) until the point is inside the free area, a little in from its edge. */
  private showPoint(index: number): void {
    // P6-11: from the action frame, a chevron's tap first goes back to the entry points.
    if (this.actionOn) {
      this.actionOn = false;
      this.lastTouchAt = this.time.now;
      const f = this.entryFit();
      if (f) this.glideTo(f, 350);
      return;
    }
    const p = this.session.sim.entry?.points[index];
    if (!p) return;
    const fa = this.freeArea();
    const w = tileToWorld(p.x, p.y);
    const c = this.toCss(w.x, w.y);
    const inset = Math.min(90, (fa.right - fa.left) / 3, (fa.bottom - fa.top) / 3);
    const tx = Phaser.Math.Clamp(c.x, fa.left + inset, fa.right - inset);
    const ty = Phaser.Math.Clamp(c.y, fa.top + inset, fa.bottom - inset);
    const zoom = this.cam.userZoom;
    const cam = this.cameras.main;
    this.cam.stop();
    this.tweens.add({ targets: cam, scrollX: cam.scrollX + (c.x - tx) / zoom, scrollY: cam.scrollY + (c.y - ty) / zoom, duration: 280, ease: 'Cubic.easeOut' });
  }

  /**
   * Scout aid: the straight path from a point to the Keep, and a ring on each working defense whose range crosses it
   * (the same reach the scout report counts in `pointIntel`).
   */
  private highlightPath(index: number | null): void {
    this.pathIndex = index;
    this.drawPath();
  }

  private drawPath(): void {
    const g = this.pathGfx;
    if (!g) return;
    g.clear();
    const sim = this.session.sim;
    const p = this.pathIndex === null ? null : sim.entry?.points[this.pathIndex];
    if (!p) return;
    const hall = sim.buildings.find((b) => b.kind === 'hall');
    const hx = hall ? hall.x + hall.size / 2 : sim.grid.size / 2;
    const hy = hall ? hall.y + hall.size / 2 : sim.grid.size / 2;
    const z = this.cam.userZoom;
    const a = tileToWorld(p.x, p.y);
    const b = tileToWorld(hx, hy);
    g.lineStyle(9 / z, 0xfff6d8, 0.35);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(4 / z, 0xe9b44c, 0.95);
    g.lineBetween(a.x, a.y, b.x, b.y);
    for (const d of sim.buildings) {
      if (d.kind !== 'defense' || !d.combat || d.destroyed || d.hidden) continue;
      const cx = d.x + d.size / 2;
      const cy = d.y + d.size / 2;
      if (distToSegment(cx, cy, p.x, p.y, hx, hy) > d.combat.range) continue;
      const w = tileToWorld(cx, cy);
      g.lineStyle(4 / z, 0xc8402f, 0.95);
      g.strokeEllipse(w.x, w.y, (d.size + 1) * TILE_W * 0.75, (d.size + 1) * TILE_H * 0.75);
    }
  }

  /**
   * A tap just outside a point's ring (rings are small on a phone at the start zoom): the nearest deployable tile
   * inside that point, or null. Only open points count; the game still checks the deployment itself.
   */
  private snapToPoint(wx: number, wy: number): { tx: number; ty: number } | null {
    const sim = this.session.sim;
    const entry = sim.entry;
    if (!entry) return null;
    const n = sim.grid.size;
    const reach = SNAP_CSS_PX / this.cam.userZoom;
    let best: { tx: number; ty: number } | null = null;
    let bestD = Infinity;
    entry.points.forEach((p, i) => {
      if (coverLeft(entry, i) <= 0) return;
      const r = Math.ceil(entry.radius);
      for (let ty = Math.floor(p.y) - r; ty <= Math.floor(p.y) + r; ty++) {
        for (let tx = Math.floor(p.x) - r; tx <= Math.floor(p.x) + r; tx++) {
          if (tx < 0 || ty < 0 || tx >= n || ty >= n || !sim.deployable[ty * n + tx] || pointAt(entry, tx, ty) !== i) continue;
          const c = tileToWorld(tx + 0.5, ty + 0.5);
          const d = Math.hypot(c.x - wx, c.y - wy);
          if (d < bestD) {
            bestD = d;
            best = { tx: tx + 0.5, ty: ty + 0.5 };
          }
        }
      }
    });
    return best && bestD <= reach + TILE_W / 2 ? best : null;
  }


  private makeBuilding(b: SimBuilding): BView {
    const key = buildingTexture(this.textures, b.type, b.level, b.size);
    const tex = this.textures.get(key);
    const o = buildingOrigin(tex, b.size);
    const c = footprintCenter(b.x, b.y, b.size);
    const image = this.add.image(c.x, c.y, key).setOrigin(o.x, o.y).setScale(buildingScale(tex, b.size)).setDepth(depthFor(b.x, b.y, b.size));
    if (b.hidden) image.setVisible(false);
    const bar = this.add.graphics().setDepth(OVER - 10);
    return { image, bar, destroyed: false, lastHp: b.hp, jam: null, ring: null, flashUntil: 0, flashAt: -1e9, lockedOn: -1, stage: 0, cracks: null, smokeAt: 0, aim: null, aimAngle: Math.PI * 0.75, recoilUntil: 0 };
  }

  private drawZone(): void {
    const sim = this.session.sim;
    const n = sim.grid.size;
    const g = this.zone;
    g.clear();
    g.fillStyle(0xc8402f, 0.24);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (sim.deployable[y * n + x] && (!sim.entry || pointAt(sim.entry, x, y) >= 0)) continue;
        const p = [tileToWorld(x, y), tileToWorld(x + 1, y), tileToWorld(x + 1, y + 1), tileToWorld(x, y + 1)];
        g.fillPoints(p.map((q) => new Phaser.Math.Vector2(q.x, q.y)), true);
      }
    }
  }

  /**
   * Infiltration Points on the map: a glowing ring per point, its letter and the
   * warrior space it still hides. Spent points go grey. Redrawn when usage changes.
   */
  private drawEntry(): void {
    const entry = this.session.sim.entry;
    if (!entry) return;
    const sig = entry.points.map((p) => p.used).join(',');
    if (sig === this.entrySig && this.entryGfx) return;
    this.entrySig = sig;
    if (!this.entryGfx) {
      this.entryGfx = this.add.graphics().setDepth(-3);
      this.entryLabels = entry.points.map(() =>
        this.add
          .text(0, 0, '', canvasTextStyle({ fontFamily: BODY_FONT, fontSize: scaledPx(15), fontStyle: 'bold', color: '#fff6c8', stroke: '#26303d', strokeThickness: 4, align: 'center', resolution: Math.max(2, this.renderScale) }))
          .setShadow(0, 2, 'rgba(15,20,30,0.45)', 3, true, true)
          .setOrigin(0.5, 1)
          .setDepth(OVER - 50),
      );
    }
    const g = this.entryGfx;
    g.clear();
    // A circle of radius r on the tiles is an ellipse on screen (iso: x-y across, x+y down).
    const rx = (entry.radius * TILE_W) / Math.SQRT2;
    const ry = (entry.radius * TILE_H) / Math.SQRT2;
    entry.points.forEach((p, i) => {
      const left = coverLeft(entry, i);
      const open = left > 0;
      const c = tileToWorld(p.x, p.y);
      g.fillStyle(open ? 0xe9b44c : 0x9aa0aa, open ? 0.16 : 0.1);
      g.fillEllipse(c.x, c.y, rx * 2, ry * 2);
      g.lineStyle(8, open ? 0xe9b44c : 0x9aa0aa, open ? 0.22 : 0.12);
      g.strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      g.lineStyle(3, open ? 0xe9b44c : 0x9aa0aa, open ? 0.95 : 0.5);
      g.strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      g.lineStyle(1.2, 0xfff6d8, open ? 0.8 : 0.3);
      g.strokeEllipse(c.x, c.y, rx * 2 - 5, ry * 2 - 2.5);
      this.entryLabels[i]
        .setText(`${pointLabel(p.label)} · ${open ? left : t('battle.pointFull')}`)
        .setPosition(c.x, c.y - ry - 4)
        .setScale(1 / this.cam.userZoom)
        .setAlpha(open ? 1 : 0.6);
    });
  }

  private flashZone(ms: number): void {
    this.zoneFade?.stop();
    this.zone.setAlpha(1);
    this.zoneFade = this.tweens.add({ targets: this.zone, alpha: 0, delay: ms, duration: 600 });
  }

  private tryDeployAt(wx: number, wy: number, isTap: boolean): void {
    const s = this.session;
    if (s.mode !== 'live' || s.sim.ended) return;
    const troop = this.hooks.selectedTroop();
    if (!troop) {
      if (isTap) this.hooks.deployFailed('none');
      return;
    }
    const ability = isAbility(s.data, troop);
    if ((ability ? s.sim.charges[troop] ?? 0 : s.sim.remaining[troop] ?? 0) <= 0) {
      if (isTap) this.hooks.deployFailed('empty');
      return;
    }
    // A held finger keeps deploying troops, but each ability needs its own tap.
    if (ability && !isTap) return;
    let t = worldToTile(wx, wy);
    // P6-01: a tap on a ring with a formation armed sends the whole undeployed army through that point.
    if (isTap && !ability && s.sim.entry && this.hooks.squadTap) {
      const snapped = pointAt(s.sim.entry, t.tx, t.ty) >= 0 ? t : this.snapToPoint(wx, wy);
      const point = snapped ? pointAt(s.sim.entry, snapped.tx, snapped.ty) : -1;
      if (point >= 0) {
        const n = this.hooks.squadTap(point);
        if (n > 0) {
          this.hooks.deployed();
          haptic('medium');
          sound.play('deploy');
          const p = s.sim.entry.points[point];
          const w = tileToWorld(p.x, p.y);
          this.puff(w.x, w.y, 1.4);
          return;
        }
      }
    }
    // Warriors only (smoke goes anywhere): a near miss of a small ring goes to the nearest free tile inside it.
    if (!ability && s.sim.entry && pointAt(s.sim.entry, t.tx, t.ty) < 0) t = this.snapToPoint(wx, wy) ?? t;
    if (!s.tryDeploy(troop, t.tx, t.ty)) {
      if (isTap) {
        const why = deployBlock(s.sim, troop, t.tx, t.ty) ?? 'zone';
        if (why === 'zone') this.flashZone(1200);
        this.hooks.deployFailed(why);
      }
      return;
    }
    this.hooks.deployed();
    haptic('light');
    const p = tileToWorld(Math.floor(t.tx) + 0.5, Math.floor(t.ty) + 0.5);
    if (ability) {
      sound.play('smoke');
      this.puff(p.x, p.y, 2.2);
      return;
    }
    sound.play('deploy');
    this.puff(p.x, p.y, 0.6);
  }

  /** Smoke clouds: soft lobes inside a dashed boundary that thins as the cloud runs out. */
  private syncSmoke(): void {
    const sim = this.session.sim;
    const live = new Set<number>();
    for (const c of sim.smokes) {
      live.add(c.id);
      let v = this.sviews.get(c.id);
      if (!v) {
        v = this.makeSmoke(c);
        this.sviews.set(c.id, v);
      }
      const left = Math.max(0, (c.endsTick - sim.tick - this.session.alpha()) / (c.endsTick - c.startTick));
      const fade = Math.min(1, left * 4);
      for (const [i, lobe] of v.lobes.entries()) {
        lobe.setAlpha(0.78 * fade);
        lobe.rotation += 0.002 * (i % 2 ? 1 : -1);
      }
      this.drawSmokeEdge(v.edge, c, left);
    }
    for (const [id, v] of this.sviews) {
      if (live.has(id)) continue;
      for (const lobe of v.lobes) this.tweens.add({ targets: lobe, alpha: 0, scale: lobe.scale * 1.2, duration: 500, onComplete: () => lobe.destroy() });
      v.edge.destroy();
      this.sviews.delete(id);
    }
  }

  private makeSmoke(c: SmokeCloud): SView {
    const lobes: Phaser.GameObjects.Image[] = [];
    const rx = (c.radius * TILE_W) / Math.SQRT2;
    const ry = (c.radius * TILE_H) / Math.SQRT2;
    const centre = tileToWorld(c.x, c.y);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.55;
      const x = centre.x + Math.cos(a) * rx * r;
      const y = centre.y + Math.sin(a) * ry * r;
      const img = this.add.image(x, y, Keys.smoke).setDepth(OVER - 40 + y / 1000).setScale(((rx / 30) * 0.9) / TEX_SCALE, ((ry / 30) * 1.2) / TEX_SCALE).setAlpha(0);
      img.rotation = a;
      this.tweens.add({ targets: img, alpha: 0.78, duration: 300 });
      lobes.push(img);
    }
    const edge = this.add.graphics().setDepth(OVER - 41);
    return { lobes, edge };
  }

  private drawSmokeEdge(g: Phaser.GameObjects.Graphics, c: SmokeCloud, left: number): void {
    const rx = (c.radius * TILE_W) / Math.SQRT2;
    const ry = (c.radius * TILE_H) / Math.SQRT2;
    const centre = tileToWorld(c.x, c.y);
    // Review M7: redrawn only when the time-left arc gains or loses a step (48 per cloud) or the zoom changes.
    const sig = `${Math.max(2, Math.ceil(48 * left))}|${this.cam.userZoom}`;
    if (this.drawn.get(g) === sig) return;
    this.drawn.set(g, sig);
    g.clear();
    // Dashed ring marks the exact area; the bright arc shows the time left.
    g.lineStyle(2 / this.cam.userZoom, 0xe9eef5, 0.55);
    const dashes = 28;
    for (let i = 0; i < dashes; i += 2) {
      const a0 = (i / dashes) * Math.PI * 2;
      const a1 = ((i + 1) / dashes) * Math.PI * 2;
      g.beginPath();
      g.moveTo(centre.x + Math.cos(a0) * rx, centre.y + Math.sin(a0) * ry);
      g.lineTo(centre.x + Math.cos(a1) * rx, centre.y + Math.sin(a1) * ry);
      g.strokePath();
    }
    g.lineStyle(3.5 / this.cam.userZoom, 0xe9b44c, 0.9);
    g.beginPath();
    const steps = Math.max(2, Math.ceil(48 * left));
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (i / 48) * Math.PI * 2;
      const x = centre.x + Math.cos(a) * rx;
      const y = centre.y + Math.sin(a) * ry;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
  }

  /** Jammed defenses: dimmed, with a jam marker and a ring that fills toward recovery; immune ones show a thin blue ring. */
  private syncJam(b: SimBuilding, v: BView): void {
    const sim = this.session.sim;
    const jammed = !b.destroyed && sim.tick < b.disabledUntil;
    const immune = !b.destroyed && !jammed && sim.tick < b.immuneUntil;
    if (!jammed && !immune) {
      if (v.jam) {
        v.jam.destroy();
        v.ring?.destroy();
        v.jam = null;
        v.ring = null;
        this.restoreTint(v);
      }
      return;
    }
    const top = v.image.y - v.image.displayHeight * v.image.originY;
    const z = this.cam.userZoom;
    if (!v.jam) {
      v.jam = this.add.image(v.image.x, top - 14 / z, Keys.jam).setDepth(OVER - 8);
      v.ring = this.add.graphics().setDepth(OVER - 9);
    }
    v.jam.setPosition(v.image.x, top - 16 / z).setScale(1 / TEX_SCALE / z).setVisible(jammed);
    const g = v.ring!;
    const sab = this.session.data.battle.sabotage;
    const done = jammed ? 1 - (b.disabledUntil - sim.tick) / sab.disableTicks : 0;
    // Review M7: the recovery ring is redrawn when it gains a step (1/48), not every frame.
    const sig = `${jammed ? Math.round(Math.max(0.02, done) * 48) : 'immune'}|${z}`;
    if (this.drawn.get(g) === sig) {
      if (jammed) v.image.setTint(0x8a93a3); // a hit flash may have cleared it
      return;
    }
    this.drawn.set(g, sig);
    g.clear();
    if (jammed) {
      v.image.setTint(0x8a93a3);
      // Canvas renderer (no WebGL) ignores tint: dim with alpha instead (report section 5 step 3).
      if (this.canvasMode && !v.dimmed) {
        v.image.setAlpha(v.image.alpha * 0.6);
        v.dimmed = true;
      }
      g.lineStyle(3 / z, 0x8ad0ff, 1);
      g.beginPath();
      g.arc(v.image.x, top - 16 / z, 13 / z, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(1, Math.round(done * 48))) / 48);
      g.strokePath();
    } else {
      this.restoreTint(v);
      if (v.dimmed) {
        v.image.setAlpha(v.image.alpha / 0.6);
        v.dimmed = false;
      }
      g.lineStyle(2 / z, 0x8ad0ff, 0.5);
      g.strokeCircle(v.image.x, top - 16 / z, 8 / z);
    }
  }

  /** Back to the building's own colour: the damage tint (art audit F7) or none. */
  private restoreTint(v: BView): void {
    if (v.stage) v.image.setTint(DAMAGE_TINT[v.stage]);
    else v.image.clearTint();
  }

  /**
   * Art audit F7: between full health and ruins a building shows two damage stages, cracks and a darker scorched tint
   * at 66 % and more cracks with a scorch at 33 %, where (high profile, no reduced motion) it also smokes. Art audit
   * F27: a defense shows a barrel that turns toward the warrior it shoots at. Both read the battle state only.
   */
  private syncDamage(b: SimBuilding, v: BView, delta: number): void {
    const stage = damageStage(b.hp, b.maxHp);
    const im = v.image;
    const jammed = this.session.sim.tick < b.disabledUntil;
    if (stage !== v.stage) {
      v.stage = stage;
      if (!jammed) this.restoreTint(v);
      if (!stage) {
        v.cracks?.destroy();
        v.cracks = null;
      } else {
        const key = crackTexture(this, stage);
        v.cracks ??= this.add.image(0, 0, key).setAlpha(0.9);
        v.cracks.setTexture(key);
        // Over the walls (upper middle of the art), about two fifths of the building's width.
        const w = im.displayWidth * 0.42;
        v.cracks.setPosition(im.x, im.y - im.displayHeight * im.originY * 0.42).setDisplaySize(w, w * 0.75).setDepth(im.depth + 0.3);
      }
    }
    v.cracks?.setVisible(im.visible);
    if (stage === 2 && this.smokeOn && im.visible && this.time.now >= v.smokeAt) {
      v.smokeAt = this.time.now + 650 + Math.random() * 500;
      const x = im.x + (Math.random() - 0.5) * im.displayWidth * 0.3;
      const y = im.y - im.displayHeight * im.originY * 0.6;
      const p = this.add.image(x, y, Keys.puff).setScale(0.22 / TEX_SCALE).setTint(0x6a6560).setAlpha(0.55).setDepth(im.depth + 0.4);
      this.tweens.add({ targets: p, y: y - 34, x: x + 8, scale: 0.6 / TEX_SCALE, alpha: 0, duration: 1300, ease: 'Sine.easeOut', onComplete: () => p.destroy() });
    }
    if (b.kind !== 'defense' || !b.combat) return;
    if (!v.aim) {
      v.aim = this.add.image(0, 0, barrelTexture(this)).setOrigin(BARREL_ORIGIN_X, 0.5).setScale(BARREL_SCALE / TEX_SCALE);
    }
    // Mounted on the roof deck: a little above the middle of the art (its spire or banner stays above it).
    const mx = im.x;
    const my = im.y - im.displayHeight * im.originY * 0.56;
    const t = b.targetTroop >= 0 ? this.session.sim.troops[b.targetTroop] : undefined;
    if (t && !t.dead && !jammed) {
      const a = this.session.alpha();
      const tw = tileToWorld(t.px + (t.x - t.px) * a, t.py + (t.y - t.py) * a);
      const want = Math.atan2(tw.y - (airborne(this.session.sim, t) ? AIR_HEIGHT : 0) - 8 - my, tw.x - mx);
      // About 0.75 turns a second: a visible swing, never a snap (reduced motion: straight there).
      v.aimAngle = this.reduced ? want : turnToward(v.aimAngle, want, delta * 0.0047);
    }
    const back = this.time.now < v.recoilUntil ? 3 : 0;
    v.aim
      .setPosition(mx - Math.cos(v.aimAngle) * back, my - Math.sin(v.aimAngle) * back)
      .setRotation(v.aimAngle)
      .setDepth(im.depth + 0.6)
      .setVisible(im.visible)
      .setAlpha(jammed ? 0.55 : 1);
  }

  /** Art audit F6: painted walk/strike frames for the troop types in this battle (removed on shutdown). */
  private frameKeys = new Set<string>();
  private framesTried = new Set<string>();

  private makeTroop(type: string, air: boolean): TView {
    const key = Keys.troop(type);
    // Frames swap textures, which the Canvas renderer's pre-tinted copies would undo: WebGL only.
    if (!this.canvasMode && !this.framesTried.has(type)) {
      this.framesTried.add(type);
      for (const k of paintTroopFrames(this.textures, [type])) this.frameKeys.add(k);
    }
    const size = troopSize(type);
    const tex = this.textures.get(key);
    const src = tex.getSourceImage() as { width: number; height: number };
    const baseScale = (size.w / src.width) * 1.25;
    const image = this.add.image(0, 0, key).setOrigin(0.5, (size.h - 6) / size.h).setScale(baseScale);
    const shadow = this.add.image(0, 0, Keys.shadow).setScale((air ? 0.7 : 0.55) / TEX_SCALE).setDepth(-3).setAlpha(air ? 0.6 : 0.9);
    const ring = troopRing(this, type, air);
    const bar = this.add.graphics().setDepth(OVER - 9);
    image.setScale(baseScale * 0.4);
    this.tweens.add({ targets: image, scale: baseScale, duration: 260, ease: 'Back.easeOut' });
    return { image, shadow, bar, dead: false, baseScale, lastHp: -1, ring, flashUntil: 0, key };
  }

  /** Tinted copies made for the Canvas renderer in this battle (removed on shutdown). */
  private tintKeys = new Set<string>();

  /**
   * Tint a warrior: hit flash, lit stealth warrior, grounded flyer. Device F13: Phaser's Canvas
   * renderer (no WebGL) ignores tint, so these battle cues vanished there; it shows a pre-tinted
   * copy of the texture instead (`tintedTexture`).
   */
  private tintTroop(v: TView, color: number | null, fill = false): void {
    if (!this.canvasMode) {
      if (color === null) v.image.clearTint();
      else if (fill) v.image.setTint(color).setTintMode(Phaser.TintModes.FILL);
      else v.image.setTint(color).setTintMode(Phaser.TintModes.MULTIPLY);
      return;
    }
    const key = color === null ? v.key : tintedTexture(this, v.key, color, fill);
    if (key !== v.key) this.tintKeys.add(key);
    if (v.image.texture.key !== key) v.image.setTexture(key);
  }

  /** Callout labels still on screen (art audit F8: they are laid out against each other, `calloutLayout.ts`). */
  private liveCallouts: { label: Phaser.GameObjects.Text; text: string; tween: Phaser.Tweens.Tween | null }[] = [];

  /** Short floating label over a troop or building (ability names, counter effects). Throttled per key, stacked, merged. */
  private callout(key: string, x: number, y: number, text: string, color: string): void {
    const now = this.time.now;
    if (now - (this.lastCallout.get(key) ?? -Infinity) < CALLOUT_GAP_MS) return;
    this.lastCallout.set(key, now);
    const zoom = this.cam.userZoom;
    const shown = ownedText(text);
    const label = this.add
      .text(x, y, shown, canvasTextStyle({ fontFamily: BODY_FONT, fontSize: scaledPx(13), fontStyle: 'bold', color, stroke: '#26303d', strokeThickness: 4, resolution: Math.max(2, this.renderScale) }))
      .setShadow(0, 2, 'rgba(15,20,30,0.45)', 3, true, true)
      .setOrigin(0.5, 1)
      .setScale(1 / zoom)
      .setDepth(OVER);
    this.liveCallouts = this.liveCallouts.filter((c) => c.label.active);
    const box = (l: Phaser.GameObjects.Text, t: string): CalloutBox => {
      const c = this.toCss(l.x, l.y);
      return { text: t, x: c.x, y: c.y, w: l.width, h: l.height };
    };
    const at = placeCallout(this.liveCallouts.map((c) => box(c.label, c.text)), box(label, shown), this.hooks.safeArea?.().top ?? 0);
    if (at.kind !== 'place') {
      label.destroy();
      // The same words close by: show the live one again instead of printing a second copy.
      if (at.kind === 'merge') this.floatCallout(this.liveCallouts[at.index]);
      return;
    }
    label.y += (at.y - box(label, shown).y) / zoom;
    const entry = { label, text: shown, tween: null as Phaser.Tweens.Tween | null };
    this.liveCallouts.push(entry);
    this.floatCallout(entry);
  }

  /** Float a callout up and fade it out (again, when a merged copy refreshes it). */
  private floatCallout(c: { label: Phaser.GameObjects.Text; tween: Phaser.Tweens.Tween | null }): void {
    c.tween?.stop();
    const l = c.label.setAlpha(1);
    const rise = 26 / this.cam.userZoom;
    c.tween = this.tweens.add({ targets: l, y: l.y - rise, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => l.destroy() });
  }

  /**
   * Rampage: building `b` fell. Its ruin burns and the loot it gave bursts out (only what the battle really took
   * from it: `b.loot`). The count, its stamp and its sound are the wreck chain's (`wreckChain`).
   */
  private wreck(b: SimBuilding, c: { x: number; y: number }): void {
    const depth = depthFor(b.x, b.y, b.size);
    this.fires?.ignite(c.x, c.y, b.size, depth - 4.8, depth + 0.4, this.time.now);
    let top: [string, number] | null = null;
    for (const [k, v] of Object.entries(b.loot)) if (v > 0 && (!top || v > top[1])) top = [k, v];
    if (top) resourceBurst(this, c.x, c.y - 20, top[0], this.cam.userZoom, OVER - 17);
  }

  /** Tell the HUD how hot the raid runs, only when it changes (0 while scouting, with calm effects or on the low profile). */
  private tellHeat(level: number): void {
    if (this.session.mode === 'scout') level = 0;
    const shown = Math.round(level * 8) / 8;
    if (shown === this.heatShown) return;
    this.heatShown = shown;
    this.hooks.heat?.(calmEffects() || quality().profile === 'low' ? 0 : shown);
  }

  /**
   * A building fell: count it into the chain and answer by the chain's size. A lone wreck is the shake it always
   * was; from the second on a ×N stamp punches in over the wreck with a rising sting, more sparks and a harder
   * shake, and long chains get a blink of slow motion. Calm effects keep the stamp and the sound only.
   */
  private wreckChain(x: number, y: number, size: number, keep: boolean): void {
    // The simulation's own count (rules 10): the stamp shows exactly the chain the result is paid for.
    const n = this.session.sim.chain;
    const feel = chainFeel(n);
    const calm = calmEffects();
    if (!keep && !calm) this.cameras.main.shake(feel.shakeMs, feel.shake * Math.min(2, size / 2));
    if (n < 2) return;
    sound.chain(chainNote(n));
    if (!keep) haptic(n >= 3 ? 'heavy' : 'medium');
    if (!calm && !keep && feel.slowMs) this.slowUntil = Math.max(this.slowUntil, this.time.now + feel.slowMs);
    const sparks = Math.round(feel.sparks * quality().particleScale);
    if (sparks && !reducedMotion()) this.stars(x, y - 20, sparks);
    // One stamp at a time: the new count replaces the last one.
    this.chainStamp?.forEach((l) => l.destroy());
    const zoom = this.cam.userZoom;
    const s = 1 / zoom;
    const style = { stroke: '#26303d', resolution: Math.max(2, this.renderScale) };
    const top = y - 54 - size * 8;
    // The labels are worked out first: the tall-script check (LOC-1) reads each label call up to its style.
    const shoutText = t(`chain.tier${chainTier(n)}`);
    const countText = t('chain.stamp', { n: fmtNumber(n) }); // R10-6: keyed, so a language may write it its own way
    const shout = this.add
      .text(x, top, shoutText, canvasTextStyle({ ...style, fontFamily: BODY_FONT, fontStyle: 'bold', fontSize: scaledPx(13 + chainTier(n)), color: feel.color, strokeThickness: 4 }))
      .setShadow(0, 2, 'rgba(15,20,30,0.45)', 3, true, true)
      .setOrigin(0.5, 1)
      .setDepth(OVER + 1);
    const count = this.add
      .text(x, top - (shout.height - 4) / zoom, countText, canvasTextStyle({ ...style, fontFamily: DISPLAY_FONT, fontSize: scaledPx(feel.sizePx), color: feel.color, strokeThickness: Math.round(feel.sizePx / 5) }))
      .setShadow(0, 3, 'rgba(15,20,30,0.5)', 4, true, true)
      .setOrigin(0.5, 1)
      .setDepth(OVER + 1);
    const stamp = [count, shout];
    this.chainStamp = stamp;
    const done = () => {
      if (this.chainStamp === stamp) this.chainStamp = null;
      stamp.forEach((l) => l.destroy());
    };
    if (reducedMotion()) {
      stamp.forEach((l) => l.setScale(s));
      this.tweens.add({ targets: stamp, alpha: 0, delay: 1100, duration: 200, onComplete: done });
      return;
    }
    shout.setScale(s).setAlpha(0);
    count.setScale(s * 2.2).setAlpha(0).setAngle(n % 2 ? -7 : 7);
    this.tweens.add({ targets: count, scale: s, alpha: 1, angle: 0, duration: 170, ease: 'Back.easeOut' });
    this.tweens.add({ targets: shout, alpha: 1, delay: 90, duration: 120 });
    this.tweens.add({ targets: stamp, y: `-=${22 / zoom}`, alpha: 0, delay: 1150, duration: 380, ease: 'Cubic.easeIn', onComplete: done });
  }

  private puff(x: number, y: number, scale: number): void {
    const p = this.add.image(x, y, Keys.puff).setScale((scale * 0.5) / TEX_SCALE).setDepth(OVER - 20).setAlpha(0.95);
    this.tweens.add({ targets: p, scale: (scale * 1.3) / TEX_SCALE, alpha: 0, y: y - 14, duration: 450, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
  }

  private stars(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const s = this.add.image(x, y, Keys.star).setScale(0.5 / TEX_SCALE).setDepth(OVER - 19);
      const a = (i / n) * Math.PI * 2 + Math.random();
      this.tweens.add({ targets: s, x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 14 - 12, alpha: 0, angle: 180, duration: 500, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
    }
  }

  private rescaleOverlays(): void {
    // Bars are redrawn every frame using the current zoom; point labels keep a constant size on screen.
    for (const l of this.entryLabels) l.setScale(1 / this.cam.userZoom);
    this.drawPath();
    this.drawKeyTarget();
  }

  /** What each bar graphic last drew (review M7): unchanged bars only move. */
  private drawn = new WeakMap<Phaser.GameObjects.Graphics, string>();

  /** Empty a bar graphic (and forget what it showed). */
  private clearBar(g: Phaser.GameObjects.Graphics): void {
    if (!this.drawn.has(g)) return;
    this.drawn.delete(g);
    g.clear();
  }

  /**
   * A health bar centred on (x, y), with an optional shield ring `shieldDy` below it. Review M7:
   * bars were retessellated every frame (4 rounded rects each, for every damaged building and
   * troop); now a bar is drawn around its own origin and only moved, and redrawn only when its
   * health (in 1/64 steps), colour, shield or the zoom changes.
   */
  private drawBar(g: Phaser.GameObjects.Graphics, x: number, y: number, frac: number, color: number, shieldDy?: number): void {
    const z = this.cam.userZoom;
    const sig = `${Math.round(frac * 64)}|${color}|${z}|${shieldDy ?? ''}`;
    g.setPosition(x, y);
    if (this.drawn.get(g) === sig) return;
    this.drawn.set(g, sig);
    frac = Math.round(frac * 64) / 64;
    x = 0;
    y = 0;
    const w = 34 / z;
    const h = 6 / z;
    g.clear();
    // A negative fraction: no bar (full health), only the shield ring.
    if (frac >= 0) {
      // Ink frame and a dark track; the fill gets a lighter top half so it reads as a glossy bar.
      g.fillStyle(0x26303d, 0.92);
      g.fillRoundedRect(x - w / 2 - 1.5 / z, y - h / 2 - 1.5 / z, w + 3 / z, h + 3 / z, (h + 3 / z) / 2);
      g.fillStyle(0x4a5262, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
      const fw = Math.max(h, w * frac);
      const low = frac < 0.3;
      g.fillStyle(low ? 0xc8402f : color, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, fw, h, h / 2);
      g.fillStyle(0xffffff, 0.35);
      g.fillRoundedRect(x - w / 2 + 1 / z, y - h / 2 + 0.8 / z, Math.max(0, fw - 2 / z), h * 0.38, h * 0.19);
    }
    if (shieldDy !== undefined) {
      g.lineStyle(2 / z, 0x8ad0ff, 0.8);
      g.strokeCircle(0, shieldDy, 24);
    }
  }

  /** When the next frame-rate sample is due (report section 5 step 3, device F2). */
  private nextFpsSample = 0;

  update(time: number, delta: number): void {
    this.cam.update(delta);
    this.actionCamera(time);
    // While the battle runs (never idle-throttled), sample the frame rate once a second.
    if (this.session.running && time >= this.nextFpsSample) {
      this.nextFpsSample = time + 1000;
      // Frames drawn, judged against what this display and profile can show (device F2).
      const msg = noteBattleFps(frames.fps(performance.now()), expectedFps(quality().fps, refreshHz()));
      if (msg) {
        slowDown(this.game.loop as unknown as Parameters<typeof slowDown>[0]);
        this.hooks.notice?.(msg);
      }
    }
    // The path highlight is a scouting aid: gone once the battle starts.
    if (this.pathIndex !== null && this.session.mode !== 'scout') this.highlightPath(null);
    const s = this.session;
    // The Keep's fall plays in slow motion for a moment (the battle clock is in ticks, so nothing is lost).
    s.update(this.time.now < this.slowUntil ? delta * 0.3 : delta);
    this.handleEvents();
    const sim = s.sim;
    const a = s.alpha();
    this.celebrate();
    sound.musicIntensity(battleMusicLevel(s.mode === 'scout', starsOf(sim), s.secondsLeft()));
    this.drawEntry();

    this.syncSmoke();
    this.fires?.update(this.time.now);
    // The heat follows the simulation's running wreck chain (rules 10), so the glow and the ×N stamp agree.
    const chainDef = sim.data.battle.chain;
    const liveChain = chainDef && sim.chain > 0 && sim.tick - sim.chainTick <= chainDef.windowTicks ? sim.chain : 0;
    this.tellHeat(sim.ended ? 0 : heat(liveChain));

    // Buildings: health bars, rubble and sabotage state.
    sim.buildings.forEach((b, i) => {
      const v = this.bviews[i];
      if (b.kind === 'defense') this.syncJam(b, v);
      if (b.destroyed && !v.destroyed) {
        v.destroyed = true;
        this.clearBar(v.bar);
        v.cracks?.destroy();
        v.cracks = null;
        v.aim?.destroy();
        v.aim = null;
        if (b.kind === 'trap') {
          v.image.setVisible(false);
          return;
        }
        const c = footprintCenter(b.x, b.y, b.size);
        // Ruins by building family (art re-audit item 4); walls keep the small generic rubble.
        const key = b.kind === 'hedge' ? Keys.rubble(b.size) : ruinTexture(this, b.size, ruinFamily(b.kind, b.type));
        const tex = this.textures.get(key);
        const o = buildingOrigin(tex, b.size);
        v.image.setTexture(key).setOrigin(o.x, o.y).setScale(buildingScale(tex, b.size)).setDepth(depthFor(b.x, b.y, b.size) - 5);
        this.puff(c.x, c.y - 10, b.size * 0.9);
        this.stars(c.x, c.y - 20, 5);
        v.image.clearTint();
        v.flashUntil = 0;
        if (b.kind === 'hall') {
          keepCollapse(this, c.x, c.y - 10, b.size, OVER - 18);
          if (!calmEffects()) this.slowUntil = this.time.now + 900;
          sound.play('collapse');
          haptic('heavy');
        } else if (b.kind !== 'hedge') {
          debris(this, c.x, c.y - 10, b.size, OVER - 18);
          sound.play('boom');
          haptic('medium');
        } else sound.play('hit');
        // Walls never count toward a chain; the Keep does, but keeps its own collapse (shake, slow motion, drum).
        if (b.kind !== 'hedge') this.wreckChain(c.x, c.y, b.size, b.kind === 'hall');
        if (b.kind !== 'hedge') this.wreck(b, c);
      } else if (!b.destroyed && b.hp < b.maxHp && b.kind !== 'hedge') {
        const top = v.image.y - v.image.displayHeight * v.image.originY;
        this.drawBar(v.bar, v.image.x, top - 6 / this.cam.userZoom, b.hp / b.maxHp, 0x5aa85e);
      }
      // A 60 ms white flash on a hit, then back to normal (a jammed defense re-tints next frame).
      if (v.flashUntil && this.time.now >= v.flashUntil) {
        v.flashUntil = 0;
        if (!b.destroyed) this.restoreTint(v);
      }
      if (!b.destroyed && b.kind !== 'hedge' && b.kind !== 'trap') this.syncDamage(b, v, delta);
      v.lastHp = b.hp;
    });

    // Troops: create, interpolate, bob.
    while (this.tviews.length < sim.troops.length) {
      const t = sim.troops[this.tviews.length];
      this.tviews.push(this.makeTroop(t.summoned && !t.decoyUntil ? `${t.type}.companion` : t.type, t.air));
    }
    const now = this.time.now;
    sim.troops.forEach((t, i) => {
      let v = this.tviews[i];
      if (!t.dead && v.dead) {
        this.tweens.killTweensOf([v.image, v.shadow, v.ring]);
        v.image.destroy(); v.shadow.destroy(); v.bar.destroy(); v.ring.destroy();
        v = this.tviews[i] = this.makeTroop(t.type, t.air);
      }
      if (t.dead) {
        if (!v.dead) {
          v.dead = true;
          this.clearBar(v.bar);
          const ix = v.image.x;
          const iy = v.image.y;
          deathPuff(this, ix, iy - 8, OVER - 20);
          // Art audit F6: a fallen warrior topples away from where it faced before it fades (not with reduced motion).
          if (!this.reduced && !t.air) {
            this.tweens.killTweensOf(v.image);
            v.image.setTexture(v.key);
            this.tweens.add({ targets: v.image, angle: (v.image.flipX ? 1 : -1) * 70, y: iy + 4, duration: 220, ease: 'Quad.easeIn' });
          }
          this.tweens.add({ targets: [v.image, v.shadow, v.ring], alpha: 0, delay: this.reduced || t.air ? 0 : 120, duration: 300, onComplete: () => { v.image.destroy(); v.shadow.destroy(); v.bar.destroy(); v.ring.destroy(); } });
        }
        return;
      }
      const x = t.px + (t.x - t.px) * a;
      const y = t.py + (t.y - t.py) * a;
      const w = tileToWorld(x, y);
      const moving = t.x !== t.px || t.y !== t.py;
      const flying = airborne(sim, t);
      // Art audit F6: a procedural step/swing cycle on the single-frame sprite (motion.ts); flyers keep their float.
      const state = t.attacking ? 'attack' : moving ? 'walk' : 'idle';
      const pose = warriorPose(state, now, i, { reduced: this.reduced, lean: this.leanOn && !t.air });
      if (!this.canvasMode && this.frameKeys.size) {
        const frame = t.air ? null : warriorFrame(state, now, i, { reduced: this.reduced });
        const fk = frame ? troopFrameKey(t.type, frame) : v.key;
        const show = this.frameKeys.has(fk) ? fk : v.key;
        if (v.image.texture.key !== show) v.image.setTexture(show);
      }
      const face = t.facing < 0 ? -1 : 1;
      const bob = flying ? (this.reduced ? 0 : Math.sin(now / 220 + i) * 4) : pose.dy;
      // A grounded flyer (Kite-Cutter Ballista) drops most of the way down while it is tangled.
      const lift = flying ? AIR_HEIGHT : t.air ? AIR_HEIGHT * 0.25 : 0;
      v.image.setPosition(w.x + (t.air ? 0 : pose.dx * face), w.y - lift + bob).setDepth(t.air ? OVER - 30 + y : depthFor(x - 0.5, y - 0.5, 1) + 1);
      v.image.setFlipX(face < 0).setAngle(pose.lean * face);
      v.image.setAlpha(t.decoyUntil ? 0.45 : isHidden(sim, t) ? 0.6 : 1);
      if (now < v.flashUntil) this.tintTroop(v, 0xffffff, true);
      else if (t.litUntil > sim.tick) this.tintTroop(v, 0xfff0b0);
      else if (t.air && !flying) this.tintTroop(v, 0xc8c8c8);
      else this.tintTroop(v, null);
      if (!this.tweens.isTweening(v.image)) v.image.setScale(v.baseScale * pose.sx, v.baseScale * pose.sy);
      v.shadow.setPosition(w.x, w.y + 1);
      v.ring.setPosition(w.x, w.y + 1).setVisible(!isHidden(sim, t) || Boolean(t.decoyUntil));
      const shield = t.shieldUntil > sim.tick ? 16 : undefined;
      if (t.hp < t.maxHp || shield !== undefined) this.drawBar(v.bar, w.x, w.y - lift - 34, t.hp < t.maxHp ? t.hp / t.maxHp : -1, 0xe9b44c, shield);
      else this.clearBar(v.bar);
    });

    // Projectiles: drawn larger when zoomed out (never under ~18 CSS px long) with a tracer streak,
    // so a shot reads on a phone (art re-audit item 5).
    const alive = new Set<number>();
    const pz = this.cam.userZoom;
    const pScale = Math.max(1.3, 0.72 / pz) / TEX_SCALE;
    for (const p of sim.projectiles) {
      alive.add(p.id);
      let img = this.pviews.get(p.id);
      if (!img) {
        img = this.add.image(0, 0, Keys.projectile(p.kind)).setDepth(OVER - 15);
        this.pviews.set(p.id, img);
      }
      img.setScale(pScale);
      const prog = Math.min(1, (p.total - p.left + a) / p.total);
      const x = p.fromX + (p.toX - p.fromX) * prog;
      const y = p.fromY + (p.toY - p.fromY) * prog;
      const w = tileToWorld(x, y);
      const startH = p.targetBuilding >= 0 ? 10 : 40;
      const arc = p.arc ? 4 * 70 * prog * (1 - prog) : 0;
      const px = w.x;
      const py = w.y - startH * (1 - prog) - arc - 8;
      img.setPosition(px, py);
      let tr = this.ptrails.get(p.id);
      if (!tr) {
        tr = { img: makeTracer(this, p.kind, OVER - 16), x: px, y: py };
        this.ptrails.set(p.id, tr);
      }
      updateTracer(tr.img, tr.x, tr.y, px, py, pz);
      if (p.kind === 'pinecone' || p.kind === 'seedbomb') img.setAngle(prog * 360);
      else if (p.kind === 'bolas') img.setAngle(prog * 720);
      else if (Math.hypot(px - tr.x, py - tr.y) > 0.5) img.setRotation(Math.atan2(py - tr.y, px - tr.x));
      tr.x = px;
      tr.y = py;
    }
    for (const [id, img] of this.pviews) {
      if (alive.has(id)) continue;
      img.destroy();
      this.pviews.delete(id);
      const tr = this.ptrails.get(id);
      if (tr) {
        this.ptrails.delete(id);
        this.tweens.add({ targets: tr.img, alpha: 0, duration: 90, onComplete: () => tr.img.destroy() });
      }
    }
  }

  /** Stars and 100%: a slam for each new star, a banner at full destruction (art re-audit item 4). */
  private celebrate(): void {
    const sim = this.session.sim;
    if (this.session.mode === 'scout') return;
    const won = starsOf(sim);
    while (this.starsShown < won) {
      starSlam(this, this.starsShown, this.renderScale);
      sound.play('starSlam');
      haptic('success');
      this.starsShown++;
    }
    if (!this.perfectShown && destruction(sim) >= 100) {
      this.perfectShown = true;
      perfectBanner(this, this.renderScale);
      this.time.delayedCall(250, () => sound.play('perfect'));
    }
  }

  private handleEvents(): void {
    const sim = this.session.sim;
    for (const e of drainEvents(this.session)) {
      if (e.k === 'hit') {
        sound.play('hit');
        const w = tileToWorld(e.x, e.y);
        if (e.splash > 0) {
          this.puff(w.x, w.y, 1 + e.splash);
          this.stars(w.x, w.y - 6, 4);
          if (e.kind === 'pinecone' && !calmEffects()) this.cameras.main.shake(100, 0.003);
        } else {
          this.stars(w.x, w.y - 16, 2);
        }
      } else if (e.k === 'troopHit') {
        const tv = this.tviews[e.troop];
        if (tv) tv.flashUntil = this.time.now + 60;
      } else if (e.k === 'buildingHit') {
        const v = this.bviews[e.building];
        if (v && !v.destroyed && this.time.now - v.flashAt > 400) {
          // A 60 ms white flash: an additive white copy at partial strength, so the building lights
          // up without turning into a flat silhouette (its ground plate included).
          v.flashAt = this.time.now;
          const im = v.image;
          const glow = this.add.image(im.x, im.y, im.texture.key).setOrigin(im.originX, im.originY).setScale(im.scaleX, im.scaleY).setDepth(im.depth + 0.5).setTint(0xffffff).setTintMode(Phaser.TintModes.FILL).setAlpha(0.32).setBlendMode(Phaser.BlendModes.ADD);
          this.time.delayedCall(60, () => glow.destroy());
        }
        if (v && !v.destroyed && !this.tweens.isTweening(v.image)) {
          const sx = v.image.scaleX;
          const sy = v.image.scaleY;
          this.tweens.add({ targets: v.image, scaleX: sx * 1.03, scaleY: sy * 0.97, duration: 60, yoyo: true });
        }
      } else if (e.k === 'fire') {
        const v = this.bviews[e.building];
        const b = sim.buildings[e.building];
        if (v && b) {
          // Muzzle flash at the top of the tower, and a brief line when it locks on to a new warrior.
          const z = this.cam.userZoom;
          let mx = v.image.x;
          let my = v.image.y - v.image.displayHeight * v.image.originY * 0.75;
          if (v.aim) {
            // From the barrel's mouth, which kicks back (art audit F27).
            mx = v.aim.x + Math.cos(v.aimAngle) * BARREL_REACH * BARREL_SCALE;
            my = v.aim.y + Math.sin(v.aimAngle) * BARREL_REACH * BARREL_SCALE;
            v.recoilUntil = this.time.now + 90;
          }
          muzzleFlash(this, mx, my, z, OVER - 14);
          const target = b.targetTroop >= 0 ? sim.troops[b.targetTroop] : undefined;
          if (target && b.targetTroop !== v.lockedOn) {
            const tw = tileToWorld(target.x, target.y);
            targetLine(this, mx, my, tw.x, tw.y - (target.air ? AIR_HEIGHT : 0) - 12, z, OVER - 16);
          }
          v.lockedOn = b.targetTroop;
        }
        if (v && !this.tweens.isTweening(v.image)) {
          const sy = v.image.scaleY;
          this.tweens.add({ targets: v.image, scaleY: sy * 0.94, duration: 70, yoyo: true });
        }
      } else if (e.k === 'deploy' && this.session.mode === 'replay') {
        sound.play('deploy');
      } else if (e.k === 'sabotage') {
        sound.play('jam');
        const b = sim.buildings[e.building];
        const c = footprintCenter(b.x, b.y, b.size);
        this.stars(c.x, c.y - 30, 6);
        this.puff(c.x, c.y - 10, 1.2);
      } else if (e.k === 'recovered') {
        sound.play('recover');
      } else if (e.k === 'smoke' && this.session.mode === 'replay') {
        sound.play('smoke');
      } else if (e.k === 'ability') {
        const t = sim.troops[e.troop];
        const name = labelText(ABILITY_NAME.get(t.type) ?? '');
        if (name) {
          const w = tileToWorld(t.x, t.y);
          this.callout(`t${e.troop}`, w.x, w.y - (t.air ? AIR_HEIGHT : 0) - 44, name, '#ffe08a');
        }
      } else if (e.k === 'counter') {
        const label = labelText(COUNTER_LABEL[e.what] ?? '');
        if (e.what === 'lit') this.bviews[e.building]?.image.setVisible(true).setAlpha(1);
        if (label) {
          const at = e.troop >= 0 ? sim.troops[e.troop] : null;
          const b = sim.buildings[e.target >= 0 ? e.target : e.building];
          const w = at ? tileToWorld(at.x, at.y) : footprintCenter(b.x, b.y, b.size);
          this.callout(`c${e.building}:${e.troop}:${e.target}`, w.x, w.y - (at ? 44 : 60), `${labelText(buildingDef(this.session.data, sim.buildings[e.building].type).name)}: ${label}`, '#9fd8ff');
        }
      } else if (e.k === 'trap') {
        sound.play('boom');
        const b = sim.buildings[e.building];
        const v = this.bviews[e.building];
        v.image.setVisible(true).setAlpha(1);
        const c = footprintCenter(b.x, b.y, b.size);
        this.puff(c.x, c.y, 1.6);
        this.tweens.add({ targets: v.image, alpha: 0, delay: 400, duration: 400 });
      }
    }
    void buildingDef;
  }
}

/** Distance (tiles) from (px, py) to the segment a-b. */
function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Phaser.Math.Clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
