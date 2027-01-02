import { Atmosphere } from "./atmosphere.js";

// Rasterize once at high resolution to use the same local font as Home.
async function maskBrand() {
  const mark = document.querySelector<HTMLElement>(".signature")!;
  const mask = document.createElement("canvas");
  mask.width = 1420;
  mask.height = 400;
  const ctx = mask.getContext("2d");
  if (!ctx) return;
  const font = '800 448px "DM Sans", sans-serif';
  await document.fonts.load(font, "Yobina").catch(() => {});
  ctx.font = font;
  ctx.letterSpacing = "-22px";
  ctx.textAlign = "center";
  const m = ctx.measureText("Yobina");
  ctx.fillText(
    "Yobina",
    710,
    (400 + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
    1400,
  );
  mark.style.setProperty("--wordmark", 'url("' + mask.toDataURL() + '")');
  mark.dataset.mask = "";
}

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
      // Tint the underpainting too, keeping a bright base under camera ink.
      const rgb = (i: number) =>
        "rgb(" +
        (paint.colors[i] as number[])
          .map((c) => Math.round(c * 255))
          .join(" ") +
        ")";
      document
        .getElementById("start")!
        .style.setProperty(
          "--camera",
          `color-mix(in srgb, ${rgb(1)} 42%, ${rgb(2)})`,
        );
      document.querySelector<HTMLElement>(".signature")!.style.backgroundColor =
        rgb(1);
      paint.angle = sunset.angle + (daylight.angle - 27) * 0.3;
      paint.glow = sunset.glow + (daylight.glow - 0.99) * 0.5;
      paint.warmth = daylight.warmth;
    }
    return paint;
  }
  const visible = () =>
    !document.querySelector(
      "body.scanning, .page:not([hidden]), dialog[open], main[hidden]",
    );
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
  void maskBrand();
  const effect = Atmosphere.mount(layer, {
    read,
    visible,
    origin,
    pixels: 64000,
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
  for (const node of [
    document.body,
    ...Array.from(document.querySelectorAll("main,.page,dialog")),
  ])
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["class", "open", "hidden"],
    });
}
