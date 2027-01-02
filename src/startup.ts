import { t } from "./locale.ts";

// A cached launch races recognition against a bounded update check. First
// installation still needs the core files before the model can be opened.
export function startup(ready: () => void) {
  const label = document.getElementById("install")!;
  const bar = document.querySelector<HTMLProgressElement>("#bar")!;
  const refresh = document.querySelector<HTMLButtonElement>("#refresh")!;
  refresh.onclick = () => location.reload();
  // Home is visible immediately. Never let a fast update interrupt a tap.
  let active = false;
  const interact = () => {
    active = true;
  };
  window.addEventListener("pointerdown", interact, {
    once: true,
    capture: true,
  });
  window.addEventListener("keydown", interact, { once: true, capture: true });
  function complete() {
    active = true;
    document.body.classList.remove("booting");
  }

  let installed = false,
    failedSetup = false,
    recognitionFailed = false;
  let stage = 5,
    extras: number | undefined;
  const sw = navigator.serviceWorker;
  const original = sw?.controller;
  const deadline = performance.now() + 2000;
  let checking = !!original && navigator.onLine;
  let replacing = false;
  const paint = (message: string, value?: number) => {
    label.dataset.state =
      message === "Available offline"
        ? "ready"
        : value !== undefined
          ? "working"
          : "unavailable";
    label.textContent =
      t(message) + (value !== undefined ? " · " + value + "%" : "");
    bar.hidden = value === undefined;
    if (value !== undefined) bar.value = value;
  };
  function local() {
    if (replacing) return;
    if (recognitionFailed) {
      refresh.hidden = false;
      paint("Recognition failed · Reload to retry");
      complete();
      return;
    }
    if (stage < 100) return paint("Starting recognition", stage);
    if (checking) return paint("Checking for updates");
    complete();
    if (failedSetup) paint("Offline setup unavailable");
    else if (extras !== undefined) paint("Saving offline voices", extras);
    else if (installed) paint("Available offline");
    else paint("HTTPS required for offline use");
  }
  window.addEventListener("sora-language", local);
  function checked() {
    checking = false;
    local();
  }
  async function install() {
    if (!sw) return local();
    sw.addEventListener("message", (e) => {
      if (e.data?.type === "yobina-extras") {
        failedSetup = !!e.data.failed;
        extras = e.data.pct === 100 ? undefined : e.data.pct;
        installed = e.data.pct === 100;
        local();
      } else if (
        e.data?.type === "sora-download" &&
        !original &&
        !e.data.update
      ) {
        paint("Preparing offline files", e.data.pct);
      }
    });
    if (checking) {
      const activated = () => {
        if (
          !checking ||
          active ||
          performance.now() >= deadline ||
          sw.controller === original ||
          !sw.controller
        )
          return;
        replacing = true;
        checking = false;
        paint("Updating Yobina");
        window.dispatchEvent(new Event("yobina-upgrade"));
        location.reload();
      };
      sw.addEventListener("controllerchange", activated);
      const timer = setTimeout(
        checked,
        Math.max(0, deadline - performance.now()),
      );
      // Let the browser finish installing after the deadline. A late worker
      // will serve the next navigation, never refresh the running app.
      void sw.ready
        .then(async (reg) => {
          if (!reg.installing && !reg.waiting) await reg.update();
          const worker = reg.installing || reg.waiting || reg.active;
          if (
            worker &&
            worker !== original &&
            worker.state !== "redundant" &&
            sw.controller === original
          ) {
            await new Promise<void>((resolve) => {
              const done = () => {
                if (
                  worker.state === "redundant" ||
                  sw.controller !== original
                ) {
                  worker.removeEventListener("statechange", done);
                  sw.removeEventListener("controllerchange", done);
                  resolve();
                }
              };
              worker.addEventListener("statechange", done);
              sw.addEventListener("controllerchange", done);
              done();
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          activated();
          clearTimeout(timer);
          sw.removeEventListener("controllerchange", activated);
          checked();
        });
    }
    try {
      if (!original) {
        paint("Preparing offline files", 0);
        const reg = await sw.register(import.meta.env.BASE_URL + "sw.js");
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
      }
      const active = await sw.ready;
      const prepare = () => active.active?.postMessage("prepare-extras");
      extras = 0;
      prepare();
      window.addEventListener("online", prepare);
      ready();
    } catch {
      failedSetup = true;
    }
    local();
  }
  const setup = install();
  return {
    installation: original ? Promise.resolve() : setup,
    stage(value: number) {
      stage = value;
      local();
    },
    failed() {
      if (stage < 100) {
        recognitionFailed = true;
        local();
      }
    },
  };
}
