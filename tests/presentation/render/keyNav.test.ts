/**
 * Blueprint A11Y-2: keyboard play on the map. The pure choices behind the arrow keys: which building comes next,
 * how a placement ghost steps, which keys the map may take and how the battle target cycles.
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { arrowOf, cycleIndex, ghostStep, mapOwnsKey, nextInDirection } from '../../../src/presentation/render/keyNav';
import { tileToWorld } from '../../../src/presentation/render/iso';

const grid = [
  { id: 'c', x: 0, y: 0 },
  { id: 'r', x: 100, y: 0 },
  { id: 'rFar', x: 300, y: 10 },
  { id: 'l', x: -120, y: 5 },
  { id: 'u', x: 10, y: -90 },
  { id: 'd', x: -5, y: 80 },
  { id: 'diag', x: 60, y: 60 },
];

describe('arrow keys move the selection to the next building that way', () => {
  it('takes the nearest building straight ahead in each direction', () => {
    expect(nextInDirection(grid, 'c', 'right', { x: 0, y: 0 })).toBe('r');
    expect(nextInDirection(grid, 'c', 'left', { x: 0, y: 0 })).toBe('l');
    expect(nextInDirection(grid, 'c', 'up', { x: 0, y: 0 })).toBe('u');
    expect(nextInDirection(grid, 'c', 'down', { x: 0, y: 0 })).toBe('d');
    expect(nextInDirection(grid, 'r', 'right', { x: 0, y: 0 })).toBe('rFar');
  });

  it('returns null at the edge, so the selection stays', () => {
    expect(nextInDirection(grid, 'rFar', 'right', { x: 0, y: 0 })).toBeNull();
  });

  it('with nothing selected, starts at the building nearest the middle of the view', () => {
    expect(nextInDirection(grid, null, 'left', { x: 280, y: 0 })).toBe('rFar');
    expect(nextInDirection(grid, 'gone', 'up', { x: 1, y: 1 })).toBe('c');
    expect(nextInDirection([], null, 'up', { x: 0, y: 0 })).toBeNull();
  });

  it('every building in a village row can be reached with the arrows', () => {
    const row = Array.from({ length: 8 }, (_, i) => ({ id: `b${i}`, ...tileToWorld(i * 3, 10) }));
    let at: string | null = 'b0';
    const seen = new Set([at]);
    for (let i = 0; i < 10 && at; i++) {
      // Down-right along the iso row.
      at = nextInDirection(row, at, 'right', { x: 0, y: 0 });
      if (at) seen.add(at);
    }
    expect(seen.size).toBe(8);
  });
});

describe('arrow keys move a placement one tile on one axis', () => {
  it('each arrow changes one tile coordinate by one, so every tile is reachable', () => {
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      const s = ghostStep(dir);
      expect(Math.abs(s.dx) + Math.abs(s.dy)).toBe(1);
    }
    // Opposite arrows undo each other.
    expect(ghostStep('up').dy + ghostStep('down').dy).toBe(0);
    expect(ghostStep('left').dx + ghostStep('right').dx).toBe(0);
  });

  it('left and up move the ghost towards the top of the screen, as the iso map draws it', () => {
    const from = tileToWorld(10, 10);
    const left = tileToWorld(10 + ghostStep('left').dx, 10 + ghostStep('left').dy);
    const up = tileToWorld(10 + ghostStep('up').dx, 10 + ghostStep('up').dy);
    expect(left.x).toBeLessThan(from.x);
    expect(left.y).toBeLessThan(from.y);
    expect(up.x).toBeGreaterThan(from.x);
    expect(up.y).toBeLessThan(from.y);
  });

  it('names only the four arrows', () => {
    expect(arrowOf('ArrowUp')).toBe('up');
    expect(arrowOf('ArrowLeft')).toBe('left');
    expect(arrowOf('a')).toBeNull();
    expect(arrowOf('Enter')).toBeNull();
  });
});

describe('the map takes keys only when nothing else should', () => {
  const key = (target: EventTarget | null, mods: Partial<{ altKey: boolean; ctrlKey: boolean; metaKey: boolean }> = {}) => ({ altKey: false, ctrlKey: false, metaKey: false, target, ...mods });

  it('takes keys with focus on the page or the map, not in a field, on a button or under a dialog', () => {
    document.body.innerHTML = '<canvas tabindex="0"></canvas><button>Upgrade</button><input>';
    const canvas = document.querySelector('canvas')!;
    (document.activeElement as HTMLElement | null)?.blur();
    expect(mapOwnsKey(key(document.body), document, canvas)).toBe(true);
    canvas.focus();
    expect(mapOwnsKey(key(canvas), document, canvas)).toBe(true);
    expect(mapOwnsKey(key(canvas, { ctrlKey: true }), document, canvas)).toBe(false);
    document.querySelector('button')!.focus();
    expect(mapOwnsKey(key(document.activeElement), document, canvas)).toBe(false);
    document.querySelector('input')!.focus();
    expect(mapOwnsKey(key(document.activeElement), document, canvas)).toBe(false);
    canvas.focus();
    document.body.insertAdjacentHTML('beforeend', '<div class="modal-backdrop"></div>');
    expect(mapOwnsKey(key(canvas), document, canvas)).toBe(false);
    // A dialog on its way out no longer counts.
    document.querySelector('.modal-backdrop')!.classList.add('out');
    expect(mapOwnsKey(key(canvas), document, canvas)).toBe(true);
  });
});

describe('the battle target cycles through its list', () => {
  it('forward and back, wrapping, starting at either end', () => {
    expect(cycleIndex(-1, 3, 'right')).toBe(0);
    expect(cycleIndex(-1, 3, 'left')).toBe(2);
    expect(cycleIndex(0, 3, 'down')).toBe(1);
    expect(cycleIndex(2, 3, 'right')).toBe(0);
    expect(cycleIndex(0, 3, 'up')).toBe(2);
    expect(cycleIndex(5, 3, 'right')).toBe(0);
    expect(cycleIndex(0, 0, 'right')).toBe(-1);
  });
});
