// The native disclosure remains the source of truth for keyboard and AT.
// Animate only the space it occupies. A second tap reverses from the live height.
export function disclosures() {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  for (const group of Array.from(document.querySelectorAll("details"))) {
    const summary = group.querySelector("summary");
    if (!summary) continue;
    let motion: Animation | undefined;
    const clear = () => {
      motion?.cancel();
      motion = undefined;
      group.style.removeProperty("overflow");
      delete group.dataset.phase;
    };
    summary.addEventListener("click", (event) => {
      if (reduce.matches || !group.animate || event.defaultPrevented) return;
      event.preventDefault();
      const open = group.dataset.phase === "closing" || !group.open;
      const from = group.getBoundingClientRect().height;
      clear();
      group.open = true;
      group.dataset.phase = open ? "opening" : "closing";
      const to = open
        ? group.getBoundingClientRect().height
        : summary.offsetHeight + group.offsetHeight - group.clientHeight;
      group.style.overflow = "clip";
      motion = group.animate([{ height: from + "px" }, { height: to + "px" }], {
        duration: open ? 220 : 155,
        easing: "cubic-bezier(.22,1,.36,1)",
      });
      motion.onfinish = () => {
        if (!open) group.open = false;
        clear();
      };
    });
    group.addEventListener("toggle", () => {
      if (!group.open) clear();
    });
  }
}
