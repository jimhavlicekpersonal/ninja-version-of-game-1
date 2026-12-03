/**
 * Wreck chains on screen: buildings brought down in quick succession count up (×2, ×3, …) and the battle answers
 * louder each time. The count is the simulation's (`BattleSim.chain`, battle rules 10: the longest one pays a little
 * loot, `raids.chain`); this file only decides how a count looks, sounds and shakes. Pure arithmetic, no Phaser.
 */

/** 0 = no chain yet (a single wreck), then 1 (×2), 2 (×3–4), 3 (×5–7) and 4 (×8 and up). */
export type ChainTier = 0 | 1 | 2 | 3 | 4;

export function chainTier(count: number): ChainTier {
  return count >= 8 ? 4 : count >= 5 ? 3 : count >= 3 ? 2 : count >= 2 ? 1 : 0;
}

export interface ChainFeel {
  /** Stamp colour and size (CSS px before the render scale). */
  color: string;
  sizePx: number;
  /** Camera shake for the wreck (never with calm effects). */
  shakeMs: number;
  shake: number;
  /** A short slow-motion punch in ms (0 = none; never with calm effects). */
  slowMs: number;
  /** Extra sparks around the wreck, before the quality profile's particle multiplier. */
  sparks: number;
}

const COLORS = ['#ffffff', '#ffe08a', '#ffb347', '#ff7a45', '#ff4d3d'] as const;

/** How hard the battle answers a wreck at this chain count. Grows by tier and stops growing at the top one. */
export function chainFeel(count: number): ChainFeel {
  const tier = chainTier(count);
  return {
    color: COLORS[tier],
    sizePx: 22 + tier * 6,
    shakeMs: 140 + tier * 45,
    shake: 0.0035 * (1 + tier * 0.4),
    slowMs: tier >= 3 ? 140 + (tier - 3) * 60 : 0,
    sparks: tier * 3,
  };
}

/** Scale steps above the chain's root note for its rising sting: a pentatonic climb that tops out after two octaves. */
export function chainNote(count: number): number {
  const scale = [0, 2, 4, 7, 9];
  const step = Math.min(Math.max(0, count - 2), 10);
  return Math.floor(step / scale.length) * 12 + scale[step % scale.length];
}
