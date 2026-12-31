export function appearance() {
  const system = matchMedia("(prefers-color-scheme: dark)");
  const menu = document.querySelector<HTMLSelectElement>("#theme")!;
  const tint = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )!;
  menu.value = localStorage["sora.theme"] || "system";
  function paint() {
    const dark =
      menu.value === "system" ? system.matches : menu.value === "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const camera = document.body.classList.contains("scanning");
    const layer = document.querySelector("dialog[open]");
    tint.content = camera
      ? "#161919"
      : layer
        ? dark
          ? "#0c0e0f"
          : "#cccdca"
        : dark
          ? "#121516"
          : "#faf8f4";
  }
  menu.onchange = () => {
    localStorage["sora.theme"] = menu.value;
    paint();
  };
  system.addEventListener("change", paint);
  const observer = new MutationObserver(paint);
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  for (const modal of Array.from(document.querySelectorAll("dialog")))
    observer.observe(modal, { attributes: true, attributeFilter: ["open"] });
  const card = document.querySelector<HTMLDialogElement>("#wordCard")!;
  const grip = card.querySelector<HTMLElement>(".sheetHead")!;
  let start: number | undefined;
  grip.addEventListener("pointerdown", (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      (e.target as Element).closest("button") ||
      innerWidth > 560
    )
      return;
    grip.setPointerCapture(e.pointerId);
    start = e.clientY;
  });
  grip.addEventListener("pointermove", (e) => {
    if (start !== undefined && grip.hasPointerCapture(e.pointerId))
      card.style.translate = "0 " + Math.max(0, e.clientY - start) + "px";
  });
  grip.addEventListener("pointerup", (e) => {
    if (start !== undefined && e.clientY - start > 72) card.close();
  });
  grip.addEventListener("lostpointercapture", () => {
    if (start === undefined) return;
    start = undefined;
    const translate = card.style.translate;
    card.style.translate = "";
    if (
      translate &&
      card.open &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      card.animate([{ translate }, { translate: "0 0" }], {
        duration: 190,
        easing: "cubic-bezier(.18,.8,.24,1)",
      });
  });
  paint();
}
