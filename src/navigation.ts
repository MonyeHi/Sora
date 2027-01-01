// Each page, dialog or camera session owns one same-document history entry.
// A browser Back and an in-app close must consume that entry only once.
export function navigation(camera: HTMLElement, exit: HTMLButtonElement) {
  const stack: HTMLElement[] = [];
  const depth = () => history.state?.soraDepth ?? 0;
  history.replaceState({ soraDepth: 0 }, "");
  // A page can be replaced in the same click (Gallery → camera), or while
  // an earlier history.back() is still in flight. Reconcile the final stack
  // without interpreting our own popstate as a second user Back.
  let returning = false;
  function syncHistory() {
    if (returning) return;
    const current = depth();
    if (current > stack.length) {
      returning = true;
      history.go(stack.length - current);
    } else {
      for (let i = current + 1; i <= stack.length; i++)
        history.pushState({ soraDepth: i }, "");
    }
  }
  function enter(layer: HTMLElement) {
    if (stack.includes(layer)) return;
    stack.push(layer);
    syncHistory();
  }
  function leave(layer: HTMLElement) {
    if (stack.at(-1) !== layer) return;
    stack.pop();
    queueMicrotask(syncHistory);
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
  let opener: HTMLElement | null;
  function showPage(page: HTMLElement) {
    opener = document.activeElement as HTMLElement;
    page.hidden = false;
    enter(page);
    window.scrollTo(0, 0);
    page.querySelector("button")?.focus({ preventScroll: true });
  }
  function closePage(page: HTMLElement) {
    page.hidden = true;
    leave(page);
    page.dispatchEvent(new Event("pageclose"));
    opener?.focus({ preventScroll: true });
  }
  for (const page of Array.from(
    document.querySelectorAll<HTMLElement>(".page"),
  )) {
    page.querySelector("form button")!.addEventListener("click", () => {
      if (stack.at(-1) === page) back();
    });
    page.addEventListener("pagedismiss", () => {
      if (stack.at(-1) === page) closePage(page);
    });
  }
  addEventListener("keydown", (e) => {
    if (
      e.key !== "Escape" ||
      e.defaultPrevented ||
      !stack.at(-1)?.classList.contains("page") ||
      document.querySelector("dialog[open]")
    )
      return;
    e.preventDefault();
    if (!e.repeat) back();
  });
  function back() {
    const layer = stack.at(-1);
    if (layer instanceof HTMLDialogElement) layer.close();
    else if (layer === camera) exit.click();
    else if (layer) {
      // Gallery can consume Back to cancel selection or dismiss search.
      if (layer.dispatchEvent(new Event("pageback", { cancelable: true })))
        closePage(layer);
      else syncHistory();
    }
  }
  addEventListener("popstate", () => {
    if (returning) {
      returning = false;
      syncHistory();
    } else if (depth() < stack.length) back();
    else if (depth() > stack.length)
      history.replaceState({ soraDepth: stack.length }, "");
  });
  let start: Touch | undefined;
  let wasSelecting = false;
  document.addEventListener(
    "touchstart",
    (e) => {
      wasSelecting = !!document.querySelector("#cards.selecting");
      start =
        e.touches.length === 1 &&
        stack.length &&
        !(e.target as Element).closest(
          ".tag,#manualStage,input:not([type=checkbox]),textarea",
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
      // A long press followed by a drag selects a range of Gallery cards.
      if (!wasSelecting && document.querySelector("#cards.selecting")) return;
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
    showPage,
    enterCamera: () => enter(camera),
    leaveCamera: () => leave(camera),
    restore: () => {
      if (depth() < stack.length) syncHistory();
    },
  };
}
