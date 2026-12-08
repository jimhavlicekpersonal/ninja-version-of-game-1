/**
 * Blueprint A11Y-2: keyboard play on the map. Pure helpers (no Phaser) so the choices are tested on their own:
 * which building an arrow key moves the selection to, how an arrow key moves a placement ghost, and which key
 * events the map may take (never one typed into a field or aimed at a dialog).
 */

export type ArrowDir = 'up' | 'down' | 'left' | 'right';

/** The arrow a key event names, or null. */
export function arrowOf(key: string): ArrowDir | null {
  switch (key) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    default:
      return null;
  }
}

const UNIT: Record<ArrowDir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export interface NavItem {
  id: string;
  /** Screen-direction position (world x across, world y down). */
  x: number;
  y: number;
}

/**
 * The item an arrow key moves to from `from`: the nearest one in that screen direction (within 60° of it), the
 * sideways offset counting double so a building straight ahead wins over a nearer one off to the side. With nothing
 * selected, the item nearest `origin` (the middle of the view). Null when nothing lies that way.
 */
export function nextInDirection(items: readonly NavItem[], fromId: string | null, dir: ArrowDir, origin: { x: number; y: number }): string | null {
  const from = fromId ? items.find((i) => i.id === fromId) : undefined;
  if (!from) {
    let best: NavItem | null = null;
    let bestD = Infinity;
    for (const i of items) {
      const d = Math.hypot(i.x - origin.x, i.y - origin.y);
      if (d < bestD || (d === bestD && best && i.id < best.id)) {
        best = i;
        bestD = d;
      }
    }
    return best?.id ?? null;
  }
  const u = UNIT[dir];
  let best: NavItem | null = null;
  let bestScore = Infinity;
  for (const i of items) {
    if (i.id === from.id) continue;
    const dx = i.x - from.x;
    const dy = i.y - from.y;
    const along = dx * u.x + dy * u.y;
    if (along <= 0) continue;
    const across = Math.abs(dx * u.y - dy * u.x);
    // tan 60° ≈ 1.732: anything wider than that is another direction.
    if (across > along * 1.732) continue;
    const score = along + across * 2;
    if (score < bestScore || (score === bestScore && best && i.id < best.id)) {
      best = i;
      bestScore = score;
    }
  }
  return best?.id ?? null;
}

/**
 * How an arrow key moves a placement ghost, one tile at a time. On the iso map a tile step is diagonal on screen,
 * so each arrow takes the tile axis closest to its screen direction: up is −y (up and right), down +y, left −x
 * (up and left), right +x. One axis per key keeps every tile reachable (two-axis steps would skip half of them).
 */
export function ghostStep(dir: ArrowDir): { dx: number; dy: number } {
  switch (dir) {
    case 'up':
      return { dx: 0, dy: -1 };
    case 'down':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
    case 'right':
      return { dx: 1, dy: 0 };
  }
}

/**
 * Whether the map may take a key: not with a modifier, not while focus is in a field or a dialog, and only while
 * focus is on the page itself or the map (a focused HUD button keeps its own keys, a scrolled panel its arrows).
 */
export function mapOwnsKey(e: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; target: EventTarget | null }, doc: Document, canvas: HTMLCanvasElement | null): boolean {
  if (e.altKey || e.ctrlKey || e.metaKey) return false;
  if (doc.querySelector('.modal-backdrop:not(.out)')) return false;
  const active = doc.activeElement;
  return !active || active === doc.body || active === doc.documentElement || (canvas !== null && active === canvas);
}

/**
 * The ring an arrow key moves the battle's keyboard target through: next (right/down) or previous (left/up), wrapping.
 * −1 for an empty list; from −1 the first or last.
 */
export function cycleIndex(current: number, count: number, dir: ArrowDir): number {
  if (count <= 0) return -1;
  const step = dir === 'right' || dir === 'down' ? 1 : -1;
  if (current < 0 || current >= count) return step > 0 ? 0 : count - 1;
  return (current + step + count) % count;
}
