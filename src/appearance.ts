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
    tint.content =
      layer?.id === "wordCard" && matchMedia("(max-width: 680px)").matches
        ? getComputedStyle(layer).backgroundColor
        : camera
          ? "#161919"
          : layer
            ? dark
              ? "#0c0e0f"
              : "#cccdca"
            : getComputedStyle(document.documentElement)
                .getPropertyValue("--paper")
                .trim();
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
  paint();
}
