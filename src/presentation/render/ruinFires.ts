/**
 * Burning ruins (Rampage, 2026-11-30): a building that falls catches fire, so a raided base looks raided.
 *
 * Decoration only, read from nothing but where and when a building fell. Bounded for cheap phones
 * (`fireBudget` in `rampage.ts`): at most 12 ruins at full burn on high (3 flames and a ground light
 * each) and 4 on low (1 flame; no light, embers or smoke); one more catching makes the oldest sink,
 * and every fire sinks by itself after `FIRE_BURN_MS`. A fire that has sunk is removed whole: nothing
 * of it is drawn for the rest of the battle (the ruin art has its own painted embers). Flames are
 * plain images moved from the scene clock in `update` (no tween per flame); embers come from one
 * shared emitter at a fixed rate whatever the number of fires. With reduced motion the flames stand
 * still and nothing rises.
 *
 * Textures are painted in colour (never a tinted white shape): Phaser's Canvas renderer ignores tint.
 */
import Phaser from 'phaser';
import { Keys, TEX_SCALE, paintArtTexture } from './assets';
import { TILE_W } from './iso';
import { quality } from './quality';
import { FIRE_BURN_MS, fireStrength, flamesFor, flicker, type FireBudget } from './rampage';

const FLAME = 'fx.flame';
const GLOW = 'fx.fireglow';
const EMBER = 'fx.ember';
/** Flame art: 24 x 34 units, its foot at the origin. */
const FLAME_W = 24;
const FLAME_H = 34;
const FLAME_FOOT = 32;
const GLOW_SIZE = 64;

function ensureFireTextures(scene: Phaser.Scene): void {
  paintArtTexture(scene.textures, FLAME, FLAME_W, FLAME_H, FLAME_FOOT, (ctx) => {
    const tongue = (k: number, fill: string | CanvasGradient, stroke?: string) => {
      ctx.save();
      ctx.scale(k, k);
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.bezierCurveTo(-12, 0, -10, -14, -3, -22);
      ctx.bezierCurveTo(-2, -17, 2, -19, 1, -30);
      ctx.bezierCurveTo(9, -20, 12, -2, 0, 1);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
      ctx.restore();
    };
    const body = ctx.createLinearGradient(0, 0, 0, -30);
    body.addColorStop(0, '#ff9a2e');
    body.addColorStop(1, '#e8452a');
    tongue(1, body, '#8a2a14');
    tongue(0.62, '#ffd45a');
    tongue(0.32, '#fff3c0');
  });
  paintArtTexture(scene.textures, GLOW, GLOW_SIZE, GLOW_SIZE, GLOW_SIZE / 2, (ctx) => {
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, GLOW_SIZE / 2);
    g.addColorStop(0, 'rgba(255,170,70,0.6)');
    g.addColorStop(0.5, 'rgba(255,120,40,0.22)');
    g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-GLOW_SIZE / 2, -GLOW_SIZE / 2, GLOW_SIZE, GLOW_SIZE);
  }, 1);
  if (!scene.textures.exists(EMBER)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xff7a2a, 0.5);
    g.fillCircle(5, 5, 5);
    g.fillStyle(0xffd27a, 1);
    g.fillCircle(5, 5, 2.4);
    g.generateTexture(EMBER, 10, 10);
    g.destroy();
  }
}

interface Flame {
  img: Phaser.GameObjects.Image;
  scale: number;
  ox: number;
  oy: number;
  phase: number;
}

interface Fire {
  x: number;
  y: number;
  born: number;
  dieAt: number;
  flames: Flame[];
  /** Light on the ground (not on the low profile). */
  glow: Phaser.GameObjects.Image | null;
  smokeAt: number;
}

export interface FireOptions {
  budget: FireBudget;
  /** Reduced motion: still flames, nothing rising. */
  reduced: boolean;
  /** Canvas renderer: no smoke (its grey is a tint, which Canvas ignores). */
  canvas: boolean;
  /** Draw depth of rising embers and smoke (over the field). */
  overDepth: number;
}

export class RuinFires {
  /** Fires with flames still showing (burning or sinking), oldest first. */
  private live: Fire[] = [];
  private emitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private nextEmber = 0;
  private turn = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly opts: FireOptions) {}

  /** Ruins with flames right now, sinking ones included. */
  get burning(): number {
    return this.live.length;
  }

  /**
   * Set the ruin of a `size`-tile building alight. (`x`, `y`) is the middle of its footprint, `groundDepth` just over
   * the ruin's own image (the glow lies on it), `depth` where the flames sort among warriors and buildings.
   */
  ignite(x: number, y: number, size: number, groundDepth: number, depth: number, now: number): void {
    const { scene, opts } = this;
    ensureFireTextures(scene);
    // Over budget: the oldest fire starts sinking now.
    const burning = this.live.filter((f) => f.dieAt > now);
    if (burning.length >= opts.budget.maxBurning) burning[0].dieAt = now;
    const glowScale = (size * TILE_W * 0.95) / GLOW_SIZE;
    const glow = opts.budget.glow ? scene.add.image(x, y, GLOW).setScale(glowScale, glowScale * 0.5).setDepth(groundDepth).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD) : null;
    const n = flamesFor(size, opts.budget);
    const base = Math.min(2.3, 0.6 + size * 0.45);
    const flames: Flame[] = [];
    for (let k = 0; k < n; k++) {
      // Spread along the footprint's wide diagonal, the middle flame tallest.
      const spread = n === 1 ? 0 : (k / (n - 1) - 0.5) * size * TILE_W * 0.42;
      const mid = 1 - Math.abs(n === 1 ? 0 : k / (n - 1) - 0.5) * 0.6;
      const scale = (base * mid * (0.9 + Math.random() * 0.2)) / TEX_SCALE;
      const img = scene.add.image(x + spread, y, FLAME).setOrigin(0.5, FLAME_FOOT / FLAME_H).setScale(0).setDepth(depth + k * 0.01).setFlipX(Math.random() < 0.5);
      flames.push({ img, scale, ox: spread + (Math.random() - 0.5) * 6, oy: (Math.random() - 0.5) * size * 5 - 2, phase: Math.random() * 6.28 });
    }
    this.live.push({ x, y, born: now, dieAt: now + FIRE_BURN_MS, flames, glow, smokeAt: now + 300 + Math.random() * 500 });
  }

  /** Move the flames, let burnt-out fires go, and send up embers and smoke. Call every frame with the scene clock. */
  update(now: number): void {
    if (!this.live.length) return;
    const { reduced, budget, canvas, overDepth } = this.opts;
    let kept = 0;
    for (const f of this.live) {
      const s = fireStrength(now, f.born, f.dieAt);
      if (s <= 0 && now > f.dieAt) {
        // Burnt out: nothing of the fire stays on the field (the ruin's painted embers do).
        for (const fl of f.flames) fl.img.destroy();
        f.glow?.destroy();
        continue;
      }
      this.live[kept++] = f;
      for (const fl of f.flames) {
        const w = flicker(now, fl.phase, reduced);
        fl.img.setPosition(f.x + fl.ox + w.dx, f.y + fl.oy).setScale(fl.scale * w.sx * (0.5 + 0.5 * s), fl.scale * w.sy * s).setAlpha(Math.min(1, s * 1.5));
      }
      const pulse = reduced ? 1 : 1 + 0.08 * Math.sin(now / 170 + f.born);
      f.glow?.setAlpha(Math.min(1, 0.9 * s * pulse));
      if (budget.embers && !canvas && s > 0.4 && now >= f.smokeAt) {
        f.smokeAt = now + 1000 + Math.random() * 700;
        this.smoke(f.x + (Math.random() - 0.5) * 14, f.y - 26, overDepth);
      }
    }
    this.live.length = kept;
    if (budget.embers && kept && now >= this.nextEmber) {
      // One ember per beat for the whole field, from each fire in turn: the cost does not grow with the fires.
      this.nextEmber = now + 130 / Math.max(0.25, quality().particleScale);
      const f = this.live[this.turn++ % kept];
      this.emitter ??= this.scene.add
        .particles(0, 0, EMBER, {
          emitting: false,
          lifespan: { min: 700, max: 1300 },
          speedY: { min: -78, max: -34 },
          speedX: { min: -16, max: 16 },
          scale: { start: 0.9, end: 0.1 },
          alpha: { start: 1, end: 0 },
          blendMode: Phaser.BlendModes.ADD,
        })
        .setDepth(overDepth);
      this.emitter.emitParticleAt(f.x + (Math.random() - 0.5) * 30, f.y - 8 - Math.random() * 18, 1);
    }
  }

  private smoke(x: number, y: number, depth: number): void {
    const p = this.scene.add.image(x, y, Keys.puff).setScale(0.26 / TEX_SCALE).setTint(0x3d3a38).setAlpha(0.5).setDepth(depth);
    this.scene.tweens.add({ targets: p, y: y - 64, x: x + 16, scale: 0.85 / TEX_SCALE, alpha: 0, duration: 1900, ease: 'Sine.easeOut', onComplete: () => p.destroy() });
  }
}
