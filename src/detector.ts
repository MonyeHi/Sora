import type { Box } from "./grounding.ts";
export type Point = { x: number; y: number };
export type Detection = Box & {
  width: number;
  height: number;
  confidence: number;
  label: number;
};
type Output = { dims: readonly number[]; data: unknown };
const edge = 416;
export function tensor(rgba: Uint8ClampedArray) {
  const area = edge * edge,
    pixels = new Float32Array(3 * area);
  const mean = [103.53, 116.28, 123.675],
    std = [57.375, 57.12, 58.395];
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < area; i++)
      pixels[c * area + i] = (rgba[i * 4 + c] - mean[c]) / std[c];
  return pixels;
}
// NanoDet-Plus 416 has three feature grids. Decode the expected distance
// to each edge from its eight logits and undo the input letterboxing.
export function locate(
  outputs: Output[],
  w: number,
  h: number,
  point: Point,
): Detection | undefined {
  const scale = edge / Math.max(w, h),
    ox = (edge - w * scale) / 2,
    oy = (edge - h * scale) / 2;
  let best = 0,
    chosen: Detection | undefined;
  for (const stride of [8, 16, 32]) {
    const side = edge / stride;
    const head = (channels: number) =>
      outputs.find((t) => t.dims[1] === side * side && t.dims[2] === channels)
        ?.data as Float32Array;
    const scores = head(80),
      offsets = head(32);
    if (!scores || !offsets) throw Error("Incompatible NanoDet outputs");
    for (let i = 0; i < side * side; i++) {
      let label = 0,
        confidence = 0.3;
      for (let k = 0; k < 80; k++)
        if (scores[i * 80 + k] > confidence) {
          label = k;
          confidence = scores[i * 80 + k];
        }
      if (confidence <= 0.3) continue;
      function dist(k: number) {
        const start = i * 32 + k * 8;
        let sum = 0,
          value = 0;
        for (let j = 0; j < 8; j++) {
          const p = Math.exp(offsets[start + j]);
          sum += p;
          value += p * j;
        }
        return (value * stride) / sum;
      }
      const cx = ((i % side) + 0.5) * stride - 0.5 - ox,
        cy = (Math.floor(i / side) + 0.5) * stride - 0.5 - oy;
      const left = Math.max(0, (cx - dist(0)) / scale),
        top = Math.max(0, (cy - dist(1)) / scale);
      const right = Math.min(w, (cx + dist(2)) / scale),
        bottom = Math.min(h, (cy + dist(3)) / scale);
      const width = right - left,
        height = bottom - top,
        x = (left + right) / 2,
        y = (top + bottom) / 2;
      if (
        Math.min(width, height) < 12 ||
        Math.abs(x - point.x) > width * 0.55 ||
        Math.abs(y - point.y) > height * 0.55
      )
        continue;
      const priority =
        confidence -
        0.24 * Math.hypot((point.x - x) / width, (point.y - y) / height) -
        (0.18 * width * height) / (w * h) -
        (label === 0 ? 0.23 : 0);
      if (priority > best) {
        best = priority;
        chosen = {
          x,
          y,
          width,
          height,
          label,
          confidence,
          size: Math.max(width, height),
        };
      }
    }
  }
  return chosen;
}
export function region(w: number, h: number, center: Point, size: number): Box {
  size = Math.min(w, h, size);
  const clamp = (v: number, max: number) =>
    Math.max(size / 2, Math.min(max - size / 2, v));
  return { x: clamp(center.x, w), y: clamp(center.y, h), size };
}
