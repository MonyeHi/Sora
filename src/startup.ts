import { t } from "./locale.ts";
// Network progress counts only transferred bytes. Local startup uses worker milestones.
export function startup(ready: () => void) {
  const label = document.getElementById("install")!;
  const bar = document.querySelector<HTMLProgressElement>("#bar")!;
  const refresh = document.querySelector<HTMLButtonElement>("#refresh")!;
  const splash = document.getElementById("splash")!;
  const progress = splash.querySelector("progress")!;
  const status = document.getElementById("bootStatus")!;
  const skip = document.getElementById("skipBoot")!;
  const home = document.querySelectorAll<HTMLElement>(
    "body > header, body > main",
  );
  if (!document.documentElement.classList.contains("resuming"))
    home.forEach((el) => (el.inert = true));
  function reveal() {
    if (!document.body.classList.contains("booting")) return;
    const mark = splash.querySelector<HTMLElement>(".signature")!;
    const finish = () => {
      document
        .getElementById("start")!
        .prepend(document.getElementById("daylight")!);
      splash.hidden = true;
    };
    if (
      document.documentElement.classList.contains("resuming") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.hidden
    ) {
      finish();
    } else {
      // Limit the jump on a slow first composite without holding up Home.
      const began = performance.now();
      let previous = began,
        elapsed = 0;
      const zoom = (now: number) => {
        elapsed += Math.max(0, Math.min(65, now - previous));
        previous = now;
        const t = elapsed / 440;
        if (t >= 1 || now - began > 900) return finish();
        mark.style.transform = `scale(${1 + 1.55 * t * t})`;
        splash.style.opacity = String(1 - t * t * (3 - 2 * t));
        requestAnimationFrame(zoom);
      };
      requestAnimationFrame(zoom);
    }
    document.documentElement.classList.remove("resuming");
    document.body.classList.remove("booting");
    splash.inert = true;
    home.forEach((el) => (el.inert = false));
  }
  skip.onclick = reveal;
  function reload() {
    if (updated) {
      window.dispatchEvent(new Event("yobina-upgrade"));
      if (splash.inert) {
        try {
          sessionStorage.setItem("yobina.upgrade", String(Date.now()));
        } catch {}
      }
    }
    location.reload();
  }
  refresh.onclick = reload;
  let updating = false,
    updated = false,
    installed = false,
    extras: number | undefined,
    failedSetup = false,
    recognitionFailed = false,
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
    if (!splash.inert) {
      status.textContent = label.textContent;
      if (value === undefined) progress.removeAttribute("value");
      else progress.value = value;
    }
    bar.hidden = value === undefined;
    if (value !== undefined) bar.value = value;
  };
  window.addEventListener("sora-language", () => local());
  function local() {
    if (updating) return;
    if (recognitionFailed) {
      refresh.hidden = false;
      return paint("Recognition failed · Reload to retry");
    }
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
    // Never swap a visible Home out from under a tap. If activation
    // misses the launch screen, wait for an idle Home to leave view.
    function applyWhenSafe() {
      if (splash.inert && (!document.hidden || stage < 100)) return;
      if (
        document.querySelector(
          "body.scanning,dialog[open],.page:not([hidden]),.speaking,.generating",
        ) ||
        history.state?.soraDepth
      )
        return;
      document.removeEventListener("visibilitychange", applyWhenSafe);
      reload();
    }
    document.addEventListener("visibilitychange", applyWhenSafe);
    applyWhenSafe();
  }
  async function install() {
    if (!("serviceWorker" in navigator)) return local();
    const sw = navigator.serviceWorker;
    const existing = !!sw.controller;
    let controlled = existing;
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
      if (controlled && !updated) updating = true;
      controlled = true;
      finishUpdate();
    });
    try {
      // An offline launch already has a controller. Avoid waiting for
      // a network update check before loading local recognition assets.
      const reg =
        existing && !navigator.onLine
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
      if (stage >= 18) skip.hidden = false;
      if (stage >= 100) reveal();
      local();
    },
    failed() {
      if (stage < 100) {
        recognitionFailed = true;
        reveal();
        local();
      }
    },
  };
}
