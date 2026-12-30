// Each open dialog or camera session owns one same-document history entry.
// A browser Back and an in-app close must consume that entry only once.
export function navigation(camera: HTMLElement, exit: HTMLButtonElement) {
  const stack: HTMLElement[] = [];
  const depth = () => history.state?.soraDepth ?? 0;
  const push = () => history.pushState({ soraDepth: stack.length }, "");
  history.replaceState({ soraDepth: 0 }, "");
  function enter(layer: HTMLElement) {
    if (stack.includes(layer)) return;
    stack.push(layer);
    push();
  }
  function leave(layer: HTMLElement) {
    if (stack.at(-1) !== layer) return;
    stack.pop();
    if (depth() > stack.length) history.back();
  }
  function show(sheet: HTMLDialogElement) {
    sheet.showModal();
    enter(sheet);
  }
  for (const sheet of Array.from(document.querySelectorAll("dialog"))) {
    // Dialog close events are queued. Observe the attribute instead so the
    // previous screen's history is restored before a new tap.
    new MutationObserver(() => {
      if (!sheet.open) leave(sheet);
    }).observe(sheet, { attributes: true, attributeFilter: ["open"] });
  }
  function back() {
    const layer = stack.at(-1);
    if (layer instanceof HTMLDialogElement) layer.close();
    else if (layer === camera) exit.click();
  }
  addEventListener("popstate", () => {
    if (depth() < stack.length) back();
    else if (depth() > stack.length)
      history.replaceState({ soraDepth: stack.length }, "");
  });
  let start: Touch | undefined;
  document.addEventListener(
    "touchstart",
    (e) => {
      start =
        e.touches.length === 1 &&
        stack.length &&
        !(e.target as Element).closest(
          ".tag,input:not([type=checkbox]),textarea",
        )
          ? e.touches[0]
          : undefined;
    },
    { passive: true },
  );
  document.addEventListener("touchcancel", () => {
    start = undefined;
  });
  document.addEventListener(
    "touchend",
    (e) => {
      const from = start;
      start = undefined;
      if (!from || e.touches.length || depth() !== stack.length) return;
      const to = e.changedTouches[0];
      const dx = from.clientX - to.clientX;
      if (dx > 72 && dx > Math.abs(to.clientY - from.clientY) * 1.8) {
        if (e.cancelable) e.preventDefault();
        back();
      }
    },
    { passive: false },
  );
  return {
    show,
    enterCamera: () => enter(camera),
    leaveCamera: () => leave(camera),
    restore: () => {
      if (depth() < stack.length) push();
    },
  };
}
