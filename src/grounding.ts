import type { Concept } from "./knowledge.ts";
export type Box = { x: number; y: number; size: number };
export type Hit = Box & { index: number; score: number; context: number; confirmed?: boolean };
export function search(x: Float32Array, bank: Float32Array) {
  const n = Math.hypot(...x);
  if (!n || x.length !== 768) throw Error("Invalid image encoding");
  const scores = [];
  for (let i = 0; i < bank.length; i += 768) {
    let dot = 0;
    for (let j = 0; j < 768; j++) dot += bank[i + j] * x[j];
    scores.push(dot / n);
  }
  return scores;
}
export function eligible(r: Concept) {
  return (
    r.threshold <= 1 &&
    !r.temporal &&
    !["action", "spatial"].includes(r.kind) &&
    !["苔むす", "湿る"].includes(r.name)
  );
}
export function match(scores: number[], kg: Concept[]) {
  const [a, b] = scores
    .map((_, i) => i)
    .filter((i) => eligible(kg[i]))
    .sort((a, b) => scores[b] - scores[a]);
  return scores[a] >= kg[a].threshold && scores[a] - scores[b] >= kg[a].margin
    ? a
    : -1;
}
export function crops(w: number, h: number, scale: number) {
  const size = Math.min(w, h) * scale;
  const axis = (d: number) => {
    const count = Math.ceil((d - size) / (0.72 * size));
    return Array.from(
      { length: count + 1 },
      (_, i) => size / 2 + ((d - size) * i) / (count || 1),
    );
  };
  return axis(w).flatMap((x) => axis(h).map((y) => ({ x, y, size })));
}
export function decode(bytes: Int8Array) {
  const bank = Float32Array.from(bytes);
  for (let i = 0; i < bank.length; i += 768) {
    const n = Math.hypot(...bank.subarray(i, i + 768));
    if (!n) throw Error("Empty prototype");
    for (let j = i; j < i + 768; j++) bank[j] /= n;
  }
  return bank;
}

// Confirm the center first. Then revisit each outer region twice, interleaved
// with center checks. Global similarity never creates a hit.
export function schedule(w: number, h: number, pass: number, focus: boolean) {
  const center = {
    x: w / 2,
    y: h / 2,
    size: Math.min(w, h) * (pass % 2 ? 0.76 : 0.88),
  };
  if (pass < 2 || focus) return [center];
  const grid = crops(w, h, 0.76);
  return [center, grid[Math.floor((pass - 2) / 2) % grid.length]];
}
