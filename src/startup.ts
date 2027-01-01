import { t } from "./locale.ts";
// Network progress counts only transferred bytes. Local startup uses worker milestones.
export function startup(ready: () => void) {
  const label = document.getElementById("install")!;
  const bar = document.querySelector<HTMLProgressElement>("#bar")!;
  const refresh = document.querySelector<HTMLButtonElement>("#refresh")!;
  refresh.onclick = () => location.reload();
  let updating = false,
    updated = false,
    installed = false,
    extras: number | undefined,
    failedSetup = false,
    stage = 5;
  const paint = (message: string, value?: number) => {
    label.dataset.state =
      message === "Available offline"
        ? "ready"
        : value !== undefined
          ? "working"
          : updated
            ? "update"
            : "unavailable";
    label.textContent =
      t(message) + (value !== undefined ? " · " + value + "%" : "");
    bar.hidden = value === undefined;
    if (value !== undefined) bar.value = value;
  };
  window.addEventListener("sora-language", () => local());
  function local() {
    if (updating) return;
    refresh.hidden = !updated;
    if (updated) paint("Update ready");
    else if (stage < 100) paint("Starting recognition", stage);
    else if (failedSetup) paint("Offline setup unavailable");
    else if (extras !== undefined) paint("Saving offline voices", extras);
    else if (installed) paint("Available offline");
    else paint("HTTPS required for offline use");
  }
  function finishUpdate() {
    if (!updating) return;
    updating = false;
    updated = true;
    local();
    // Only refresh a visible, idle Home.
    let idleSince = performance.now();
    const activity = () => {
      idleSince = performance.now();
    };
    for (const type of ["pointerdown", "keydown", "visibilitychange"])
      document.addEventListener(type, activity, true);
    const timer = window.setInterval(() => {
      if (
        document.hidden ||
        document.querySelector(
          "body.scanning,dialog[open],.page:not([hidden]),.speaking,.generating",
        ) ||
        history.state?.soraDepth
      )
        return activity();
      if (performance.now() - idleSince < 1800) return;
      clearInterval(timer);
      location.reload();
    }, 500);
  }
  async function install() {
    if (!("serviceWorker" in navigator)) return local();
    const sw = navigator.serviceWorker;
    const existing = !!sw.controller;
    if (existing) local();
    else paint("Preparing offline files", 0);
    sw.addEventListener("message", (e) => {
      if (e.data?.type === "yobina-extras") {
        failedSetup = !!e.data.failed;
        extras = e.data.pct === 100 ? undefined : e.data.pct;
        installed = e.data.pct === 100;
        local();
        return;
      }
      if (e.data?.type !== "sora-download" || updated) return;
      updating = !!e.data.update || existing;
      paint(
        updating ? "Updating Yobina" : "Preparing offline files",
        e.data.pct,
      );
    });
    sw.addEventListener("controllerchange", () => {
      if (existing && !updated) updating = true;
      finishUpdate();
    });
    try {
      // An offline launch already has a controller. Avoid waiting for
      // a network update check before loading local recognition assets.
      const reg = existing && !navigator.onLine
        ? await sw.ready
        : await sw.register(import.meta.env.BASE_URL + "sw.js");
      let checked = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (
          !document.hidden &&
          navigator.onLine &&
          !updated &&
          !updating &&
          Date.now() - checked > 300_000
        ) {
          checked = Date.now();
          reg.update?.().catch(() => {});
        }
      });
      const watch = () => {
        const worker = reg.installing;
        if (!worker || !reg.active) return;
        updating = true;
        paint("Updating Yobina", 0);
        worker.addEventListener("statechange", () => {
          if (worker.state === "activated") finishUpdate();
          if (worker.state === "redundant" && updating) {
            updating = false;
            paint("Update failed · Using saved version");
          }
        });
      };
      reg.addEventListener?.("updatefound", watch);
      watch();
      const worker = reg.installing;
      if (!reg.active && worker)
        await new Promise<void>((resolve, reject) => {
          const check = () => {
            if (worker.state === "activated") resolve();
            if (worker.state === "redundant") reject();
          };
          worker.addEventListener("statechange", check);
          check();
        });
      const active = await sw.ready;
      const prepare = () => active?.active?.postMessage?.("prepare-extras");
      extras = 0;
      prepare();
      window.addEventListener("online", prepare);
      ready();
    } catch {
      failedSetup = true;
    }
    local();
  }
  return {
    installation: install(),
    stage(value: number) {
      stage = value;
      local();
    },
    failed() {
      if (stage < 100) paint("Recognition failed · Reload to retry");
    },
  };
}
