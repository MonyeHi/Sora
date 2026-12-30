import type { Hit, Box } from "./grounding.ts";
export type Track = Hit & {
  age: number;
  miss: number;
  since: number;
  key: number;
  checked?: number;
};
let next = 0;
export function merge(prev: Track[], hits: Hit[], now: number, boxes?: Box[]) {
  const tracks: Track[] = prev
    .filter((t) => now - (t.checked ?? t.since) < 20000)
    .map((t) => ({
      ...t,
      miss:
        t.miss +
        Number(
          !boxes ||
            boxes.some((b) => Math.hypot(b.x - t.x, b.y - t.y) < b.size * 0.24),
        ),
    }));
  const used = new Set<number>();
  for (const h of hits.sort((a, b) => b.score - a.score)) {
    const a = tracks.find(
      (t) =>
        t.index === h.index &&
        Math.hypot(h.x - t.x, h.y - t.y) < 0.58 * Math.max(h.size, t.size),
    );
    if (!a) tracks.push({ ...h, age: 1, miss: 0, since: now, key: next++ });
    else if (a.since !== now && !used.has(a.key)) {
      used.add(a.key);
      a.checked = now;
      a.miss = 0;
      a.age++;
      a.x += (h.x - a.x) * 0.32;
      a.y += (h.y - a.y) * 0.32;
      a.score = (a.score + h.score) / 2;
      a.context = h.context;
    }
  }
  return tracks.filter((t) => t.miss < (t.age > 1 ? 2 : 1));
}
// Block matching on downsampled luma. Prefer no motion in textureless patches.
export function flow(
  before: Uint8Array,
  after: Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
) {
  let best = Infinity,
    dx = 0,
    dy = 0;
  if (x < 7 || y < 7 || x >= w - 7 || y >= h - 7) return [0, 0];
  for (let j = -3; j <= 3; j++)
    for (let i = -3; i <= 3; i++) {
      let cost = 30 * (Math.abs(i) + Math.abs(j));
      for (let b = -4; b <= 4; b++)
        for (let a = -4; a <= 4; a++) {
          const k = (y + b) * w + x + a;
          cost += Math.abs(before[k] - after[k + j * w + i]);
        }
      if (cost < best) {
        best = cost;
        dx = i;
        dy = j;
      }
    }
  return best > 2200 ? [0, 0] : [dx, dy];
}
