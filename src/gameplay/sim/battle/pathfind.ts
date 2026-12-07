/**
 * A* on the tile grid. Integer costs (10 straight, 14 diagonal) keep it
 * deterministic. Hedge tiles are passable at a high cost: troops prefer to walk
 * around hedges and only break through when that is much shorter.
 */

export const BLOCKED = 255;
export const HEDGE = 254;

export interface PathGrid {
  size: number;
  /** 0 free, HEDGE standing hedge, BLOCKED standing building. */
  cells: Uint8Array;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Distance from point (px, py) to the nearest point of a rectangle (tile units). */
export function distToRect(px: number, py: number, r: Rect): number {
  const dx = px < r.x ? r.x - px : px > r.x + r.w ? px - (r.x + r.w) : 0;
  const dy = py < r.y ? r.y - py : py > r.y + r.h ? py - (r.y + r.h) : 0;
  return Math.sqrt(dx * dx + dy * dy);
}

class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, key: number): void {
    const a = this.items;
    const k = this.keys;
    a.push(item);
    k.push(key);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] < key || (k[p] === key && a[p] <= item)) break;
      a[i] = a[p];
      k[i] = k[p];
      i = p;
    }
    a[i] = item;
    k[i] = key;
  }
  pop(): number {
    const a = this.items;
    const k = this.keys;
    const top = a[0];
    const lastI = a.pop()!;
    const lastK = k.pop()!;
    if (a.length) {
      let i = 0;
      const n = a.length;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        let mk = lastK;
        let mi = lastI;
        if (l < n && (k[l] < mk || (k[l] === mk && a[l] < mi))) {
          m = l;
          mk = k[l];
          mi = a[l];
        }
        if (r < n && (k[r] < mk || (k[r] === mk && a[r] < mi))) {
          m = r;
        }
        if (m === i) break;
        a[i] = a[m];
        k[i] = k[m];
        i = m;
      }
      a[i] = lastI;
      k[i] = lastK;
    }
    return top;
  }
}

const DIRS: [number, number, number][] = [
  [1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10],
  [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14],
];

/**
 * Path from the tile under (sx, sy) to any free tile within `range` of `target`.
 * Returns tile indices to walk through (excluding the start), or null if unreachable.
 */
let searches = 0;

/** Is any tile the search would accept as its goal on the map (the same test as in `findPath`)? */
function hasGoalTile(grid: PathGrid, target: Rect, goalDist: number, ignoreHedges: boolean, hedgeGoal = false): boolean {
  const n = grid.size;
  // A tile centre (x + 0.5) within goalDist of the rect lies in this box; the box is clamped to the map.
  const x0 = Math.max(0, Math.floor(target.x - goalDist - 1));
  const y0 = Math.max(0, Math.floor(target.y - goalDist - 1));
  const x1 = Math.min(n - 1, Math.ceil(target.x + target.w + goalDist + 1));
  const y1 = Math.min(n - 1, Math.ceil(target.y + target.h + goalDist + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cell = grid.cells[y * n + x];
      const standable = cell === 0 || ((ignoreHedges || hedgeGoal) && cell === HEDGE);
      if (standable && distToRect(x + 0.5, y + 0.5, target) <= goalDist) return true;
    }
  }
  return false;
}

/** Whole-map searches run so far in this process (a cost probe for tests; never read by the battle). */
export function pathSearchCount(): number {
  return searches;
}

export function findPath(grid: PathGrid, sx: number, sy: number, target: Rect, range: number, hedgeCost: number, ignoreHedges: boolean): number[] | null {
  const n = grid.size;
  const goalDist = range + 0.25;
  // FUZ-2 (blueprint 2026-11-27): the search can only end on a standable tile within reach of the target. When no
  // such tile exists at all (walls touching the building all round), the answer is null from every start, so it is
  // given without searching. The whole-map search used to run every tick for every warrior on that target, up to
  // ~870x the battle's CPU (the search itself is unchanged: rules 11 played exactly the same with it).
  // Battle rules 12 (release audit INT-04, the rule half of FUZ-2): with no standable tile in reach, a wall tile in
  // reach is the goal, so the warrior breaks the wall touching the building instead of walking through it.
  let hedgeGoal = false;
  if (!hasGoalTile(grid, target, goalDist, ignoreHedges)) {
    if (ignoreHedges || !hasGoalTile(grid, target, goalDist, false, true)) return null;
    hedgeGoal = true;
  }
  searches++;
  const start = Math.floor(sy) * n + Math.floor(sx);
  const total = n * n;
  const g = new Int32Array(total).fill(-1);
  const came = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const heap = new Heap();
  const h = (i: number) => {
    const d = distToRect((i % n) + 0.5, Math.floor(i / n) + 0.5, target) - goalDist;
    return d > 0 ? Math.floor(d * 10) : 0;
  };
  g[start] = 0;
  heap.push(start, h(start));
  let expanded = 0;
  while (heap.size) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % n;
    const cy = (cur - cx) / n;
    const cell = grid.cells[cur];
    const standable = cell === 0 || ((ignoreHedges || hedgeGoal) && cell === HEDGE);
    if (standable && distToRect(cx + 0.5, cy + 0.5, target) <= goalDist) {
      const path: number[] = [];
      let p = cur;
      while (p !== start && p !== -1) {
        path.push(p);
        p = came[p];
      }
      return path.reverse();
    }
    if (++expanded > total * 2) break;
    for (const [dx, dy, step] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const ni = ny * n + nx;
      const c = grid.cells[ni];
      if (c === BLOCKED || closed[ni]) continue;
      if (dx !== 0 && dy !== 0) {
        // No cutting corners past buildings or hedges.
        if (grid.cells[cy * n + nx] !== 0 || grid.cells[ny * n + cx] !== 0) continue;
      }
      const extra = c === HEDGE && !ignoreHedges ? hedgeCost * 10 : 0;
      const ng = g[cur] + step + extra;
      if (g[ni] === -1 || ng < g[ni]) {
        g[ni] = ng;
        came[ni] = cur;
        heap.push(ni, ng + h(ni));
      }
    }
  }
  return null;
}
