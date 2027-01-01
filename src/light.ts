// Transparent filaments in a time-varying flow. Sample the displacement on
// a small lattice, then interpolate between neighbouring streamlines.
export function fluidLight(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const { sin, cos, PI } = Math;
  const gradient = ctx.createLinearGradient(0, 0, w, 0);
  [
    "#ff3b6400",
    "#ff445f",
    "#ff8721",
    "#ffbb00",
    "#07cfb4",
    "#0099ff",
    "#a252ff",
    "#ff44bc00",
  ].forEach((color, i) => gradient.addColorStop(i / 7, color));
  const cols = 72,
    rows = 8,
    knots = new Float32Array((cols + 1) * rows);
  return (time: number) => {
    const t = time * 0.00062;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i <= cols; i++) {
      const x = i / cols;
      const wave = 0.5 + 0.13 * sin(6 * x - t) + 0.055 * cos(x * 13 + t * 1.2);
      for (let j = 0; j < rows; j++) {
        const y = j / (rows - 1) - 0.5;
        const curl =
          sin(9 * x + 3 * y + t * 0.84) +
          0.52 * cos(19 * x + 4 * y - t) +
          0.32 * sin(35 * x + 9 * y + t * 1.7) +
          0.13 * cos(62 * x + 12 * y - t * 1.4);
        knots[j * (cols + 1) + i] =
          h * (wave + (0.4 * y + 0.113 * curl) * sin(PI * x));
      }
    }
    ctx.strokeStyle = gradient;
    ctx.lineJoin = "round";
    for (let j = 0; j < (rows - 1) * 6; j++) {
      const row = Math.floor(j / 6) * (cols + 1),
        f = (j % 6) / 6;
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        const a = knots[row + i],
          b = knots[row + cols + 1 + i];
        ctx.lineTo((w * i) / cols, a + (b - a) * f);
      }
      ctx.globalAlpha = 0.032;
      ctx.lineWidth = h * 0.082;
      ctx.stroke();
      ctx.globalAlpha = j % 5 === 0 ? 0.36 : 0.14;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
}
export function homeLight() {
  const layer = document.querySelector<HTMLCanvasElement>("#daylight");
  if (!layer) return;
  const draw = fluidLight(layer);
  if (!draw) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let timer = 0,
    frame = 0,
    elapsed = 0,
    last = 0;
  const tick = (now: number) => {
    elapsed += last ? Math.min(120, now - last) : 0;
    last = now;
    draw(elapsed);
    layer.dataset.lit = "true";
    if (!reduce.matches)
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(tick);
      }, 50);
  };
  function sync() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    last = 0;
    if (
      !document.hidden &&
      !document.querySelector(
        ".scanning, .page:not([hidden]), dialog[open], main[hidden]",
      )
    )
      frame = requestAnimationFrame(tick);
  }
  const observer = new MutationObserver(sync);
  for (const node of [
    document.body,
    ...Array.from(document.querySelectorAll("main,.page,dialog")),
  ])
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["class", "open", "hidden"],
    });
  reduce.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
}
