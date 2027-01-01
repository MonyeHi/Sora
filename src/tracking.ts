import type { Hit, Box } from "./grounding.ts";
export type Track = Hit & {
  vector?: Float32Array;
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
    if (!a) tracks.push({ ...h, age: h.confirmed ? 2 : 1, miss: 0, since: now, key: next++ });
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

// Keep a fixed visual reference from the recognized frame. Comparing against
// that reference instead of the preceding frame limits drift over long pans.
export function anchor(
  frame: Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
) {
  const radius = Math.min(10, Math.floor((Math.min(w, h) - 1) / 2));
  if (radius < 3) return null;
  const originX = Math.max(radius, Math.min(w - radius - 1, Math.round(x)));
  const originY = Math.max(radius, Math.min(h - radius - 1, Math.round(y)));
  const offsets: number[] = [],
    values: number[] = [];
  for (let j = -radius; j <= radius; j += 2)
    for (let i = -radius; i <= radius; i += 2) {
      offsets.push(j * w + i);
      values.push(frame[(originY + j) * w + originX + i]);
    }
  const mean = values.reduce((a, b) => a + b) / values.length;
  const pattern = Float32Array.from(values, (v) => v - mean);
  const energy = pattern.reduce((sum, v) => sum + v * v, 0);
  if (energy < values.length * 16) return null;
  let px = originX,
    py = originY,
    lost = true;
  return (p: Uint8Array) => {
    let best = 0.69,
      bx = -1,
      by = -1;
    const score = (i: number, j: number) => {
      const base = j * w + i;
      let sum = 0,
        sum2 = 0,
        cross = 0;
      for (let n = 0; n < offsets.length; n++) {
        const v = p[base + offsets[n]];
        sum += v;
        sum2 += v * v;
        cross += v * pattern[n];
      }
      const variance = sum2 - (sum * sum) / offsets.length;
      if (variance < offsets.length * 9) return;
      const similarity =
        cross / Math.sqrt(variance * energy) -
        0.001 * Math.hypot(i - px, j - py);
      if (similarity > best) {
        best = similarity;
        bx = i;
        by = j;
      }
    };
    function search(cx: number, cy: number, range: number, step: number) {
      for (
        let j = Math.max(radius, cy - range);
        j <= Math.min(h - radius - 1, cy + range);
        j += step
      )
        for (
          let i = Math.max(radius, cx - range);
          i <= Math.min(w - radius - 1, cx + range);
          i += step
        )
          score(i, j);
    }
    search(px, py, 12, 1);
    if (lost || bx < 0) {
      search(px, py, Math.max(w, h), 2);
      if (bx >= 0) search(bx, by, 2, 1);
    }
    lost = bx < 0;
    if (lost) return null;
    px = bx;
    py = by;
    return { x: x + px - originX, y: y + py - originY };
  };
}
