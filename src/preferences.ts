// Sections are peers on a single Settings page. Back still returns to Home.
export function preferences(root: HTMLElement, stopSpeech: () => void) {
  const tabs = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  );
  const panels = Array.from(
    root.querySelectorAll<HTMLElement>('[role="tabpanel"]'),
  );
  function select(index: number) {
    const target = tabs[index];
    if (target.getAttribute("aria-selected") === "true") return;
    stopSpeech();
    tabs.forEach((button, i) => {
      button.setAttribute("aria-selected", String(i === index));
      button.tabIndex = i === index ? 0 : -1;
    });
    for (const panel of panels)
      panel.hidden = panel.id !== target.getAttribute("aria-controls");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => select(i);
    tab.onkeydown = (event) => {
      const next = {
        ArrowLeft: i - 1,
        ArrowRight: i + 1,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const index = (next + tabs.length) % tabs.length;
      select(index);
      tabs[index].focus({ preventScroll: true });
    };
  });
  root.addEventListener("pageclose", () => select(0));
  return { account: () => select(2) };
}
