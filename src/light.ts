import { Atmosphere } from "./atmosphere.js";

// Keep the silhouette and seed. Local time blends the studio palettes,
// without restarting the phase of the flow.
export function homeLight() {
  const layer = document.querySelector<HTMLCanvasElement>("#daylight");
  if (!layer) return;
  const sunset = Atmosphere.variants["Sunset cloud"];
  let minute = -1;
  const paint = { ...sunset, feather: 0.18 };
  function read() {
    const now = Atmosphere.localHour();
    if (Math.floor(now * 60) !== minute) {
      minute = Math.floor(now * 60);
      const daylight = Atmosphere.cycle(now);
      paint.colors = daylight.colors;
      const mid = paint.colors[1] as number[];
      const light = paint.colors[2] as number[];
      layer!.parentElement!.style.backgroundColor =
        "rgb(" +
        mid
          .map((c, i) => Math.round((c * 0.38 + light[i] * 0.62) * 255))
          .join(" ") +
        ")";
      paint.angle = sunset.angle + (daylight.angle - 27) * 0.3;
      paint.glow = sunset.glow + (daylight.glow - 0.99) * 0.5;
      paint.warmth = daylight.warmth;
    }
    return paint;
  }
  let origin;
  try {
    const saved = sessionStorage.getItem("yobina.flow");
    sessionStorage.removeItem("yobina.flow");
    if (saved) {
      const { x, y, phase, time } = JSON.parse(saved);
      if (Date.now() - time < 30000 && [x, y, phase].every(Number.isFinite))
        origin = { x, y, phase };
    }
  } catch {}
  const effect = Atmosphere.mount(layer, {
    read,
    origin,
    pixels: 36000,
    visible: () =>
      !document.querySelector(
        "body.scanning, main[hidden], .page:not([hidden]), dialog[open]",
      ),
  });
  window.addEventListener("yobina-upgrade", () => {
    try {
      sessionStorage.setItem(
        "yobina.flow",
        JSON.stringify({ ...effect.position(), time: Date.now() }),
      );
    } catch {}
  });
  layer.dataset.lit = "true";
  const observer = new MutationObserver(effect.sync);
  for (const node of Array.from(
    document.querySelectorAll("body,main,.page,dialog"),
  ))
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["hidden", "class", "open"],
    });
}
