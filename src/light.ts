import { Atmosphere } from "./atmosphere.js";

// Keep the selected pigment and seed. Local time changes illumination slowly,
// without changing the silhouette or restarting the phase of the flow.
export function homeLight() {
  const layer = document.querySelector<HTMLCanvasElement>("#daylight");
  if (!layer) return;
  const sunset = Atmosphere.variants["Sunset cloud"];
  let minute = -1;
  const paint = { ...sunset };
  function read() {
    const now = Atmosphere.localHour();
    if (Math.floor(now * 60) !== minute) {
      minute = Math.floor(now * 60);
      const daylight = Atmosphere.cycle(now);
      paint.angle = sunset.angle + (daylight.angle - 27) * 0.3;
      paint.glow = sunset.glow + (daylight.glow - 0.99) * 0.5;
      paint.warmth = sunset.warmth + (daylight.warmth - 0.86) * 0.25;
    }
    return paint;
  }
  const visible = () =>
    !document.querySelector(
      "body.scanning, .page:not([hidden]), dialog[open], main[hidden]",
    );
  const effect = Atmosphere.mount(layer, { read, visible, pixels: 64000 });
  layer.dataset.lit = "true";
  const observer = new MutationObserver(effect.sync);
  for (const node of [
    document.body,
    ...Array.from(document.querySelectorAll("main,.page,dialog")),
  ])
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["class", "open", "hidden"],
    });
}
