// A small, deterministic light field. Advect a coordinate grid through a
// curl field once. Motion uses transforms on the result, never a render loop.
export function paintLight(canvas: HTMLCanvasElement, seed = 27) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  const image = ctx.createImageData(w, h);
  const { sin, cos, exp } = Math;
  const phase = seed * 0.13;
  // Each eddy comes from a stream function sin(ax+by+p) with perpendicular
  // velocity (b,-a) cos(ax+by+p). This keeps the local motion divergence free.
  const waves = Array.from({ length: 8 }, (_, i) => {
    const k = 2.1 * 1.77 ** i,
      angle = phase + i * 2.4;
    return [k * cos(angle), k * sin(angle), phase * i, 0.68 / (k * k)];
  });
  let pixel = 0;
  for (let row = 0; row < h; row++)
    for (let col = 0; col < w; col++) {
      const u = col / w,
        v = row / h;
      let x = 2.6 * u,
        y = v;
      for (const [a, b, p, f] of waves) {
        const velocity = cos(a * x + b * y + p) * f;
        x += b * velocity;
        y -= a * velocity;
      }
      const distance =
        (v - 0.51 + 0.26 * (u - 0.5)) * 0.6 +
        (y - 0.44) * 0.4 +
        0.095 * sin(3 * x + phase);
      const cool = (1 + cos(4 * x + 3 * y + phase)) * 0.5;
      const haze = exp(-10 * distance * distance);
      const core = exp(-90 * distance * distance);
      const ribbon = exp(-450 * (distance - 0.085) ** 2);
      const gold = exp(-210 * (distance + 0.08) ** 2);
      const thread = 0.5 + 0.5 * sin(160 * distance + 2 * sin(23 * x));
      const glow = core * (0.6 + 0.4 * thread);
      image.data[pixel++] = 248 - 182 * cool + gold * 68 + glow * 64;
      image.data[pixel++] =
        107 + 83 * cool + gold * 96 + glow * 64 - ribbon * 22;
      image.data[pixel++] = 84 + 132 * cool + ribbon * 103 + glow * 66;
      image.data[pixel++] =
        255 *
        (0.32 * haze + 0.36 * glow + 0.31 * ribbon + 0.34 * gold) *
        sin(Math.PI * v) ** 2;
    }
  ctx.putImageData(image, 0, 0);
}
export function homeLight() {
  const layer = document.querySelector<HTMLCanvasElement>("#daylight");
  if (!layer) return;
  const paint = () => {
    paintLight(layer);
    layer.dataset.lit = "true";
  };
  if ("requestIdleCallback" in window)
    window.requestIdleCallback(paint, { timeout: 1600 });
  else setTimeout(paint, 120);
}
