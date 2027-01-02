import { t } from "./locale.ts";

// A cached launch races recognition against a bounded update check. First
// installation still needs the core files before the model can be opened.
export function startup(ready: () => void) {
  const label = document.getElementById("install")!;
  const bar = document.querySelector<HTMLProgressElement>("#bar")!;
  const refresh = document.querySelector<HTMLButtonElement>("#refresh")!;
  const splash = document.getElementById("splash")!;
  const progress = splash.querySelector("progress")!;
  const status = document.getElementById("bootStatus")!;
  const home = document.querySelectorAll<HTMLElement>(
    "body > header, body > main",
  );
  home.forEach((el) => (el.inert = true));
  refresh.onclick = () => location.reload();

  function reveal() {
    if (splash.inert) return;
    splash.inert = true;
    document.body.classList.remove("booting");
    const finish = () => {
      window.dispatchEvent(new Event("yobina-enter"));
      splash.hidden = true;
      home.forEach((el) => {
        el.inert = false;
        el.style?.removeProperty("clip-path");
      });
    };
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.hidden
    )
      return finish();

    // The lens, the artwork and the cutout travel on the same optical axis.
    const mark = splash.querySelector<HTMLElement>(".signature")!;
    const lens = mark.querySelector(".lens")!.getBoundingClientRect();
    const scene = document.querySelector<HTMLElement>(".welcome .scene")!;
    const frame = scene.getBoundingClientRect();
    const x = lens.left + lens.width / 2,
      y = lens.top + lens.height / 2;
    const cx = frame.left + frame.width / 2,
      cy = frame.top + frame.height / 2;
    const bounds = mark.getBoundingClientRect();
    mark.style.transformOrigin = `${x - bounds.left}px ${y - bounds.top}px`;
    const edge = Math.hypot(
      Math.max(cx, innerWidth - cx),
      Math.max(cy, innerHeight - cy),
    );
    const smooth = (v: number) => v * v * (3 - 2 * v);
    // Keep the glass, aperture and painting on one clock. A slow first
    // composite should never skip the entire passage through the lens.
    const planes = Array.from(home, (el) => ({
      el,
      bounds: el.getBoundingClientRect(),
    }));
    const began = performance.now();
    let previous = began,
      elapsed = 0;
    const tick = (now: number) => {
      elapsed += Math.max(0, Math.min(64, now - previous));
      previous = now;
      const t = elapsed / 770;
      if (t >= 1 || now - began > 2800 || document.hidden) {
        scene.style.removeProperty("transform");
        return finish();
      }
      const move = smooth(Math.min(1, t / 0.73));
      const dx = (cx - x) * move,
        dy = (cy - y) * move;
      const push = Math.max(0, (t - 0.13) / 0.87);
      const open = Math.max(0, (t - 0.16) / 0.84);
      const radius = edge * smooth(Math.pow(open, 1.52));
      // Keep a narrow band of cloud around the painting before Home overtakes it.
      const focus = 1 - 0.04 * Math.sin(Math.PI * Math.min(1, t / 0.26));
      const scale = focus + Math.min(10, 2 * radius / lens.width);
      mark.style.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
      scene.style.transform = `translate(${x + dx - cx}px,${y + dy - cy}px) scale(${1 + 0.16 * (1 - smooth(push))})`;
      for (const { el, bounds } of planes) {
        el.style.clipPath = `circle(${radius}px at ${x + dx - bounds.left}px ${y + dy - bounds.top}px)`;
      }
      requestAnimationFrame(tick);
    };
    tick(began);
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
    if (!splash.inert) {
      status.textContent = label.textContent;
      if (value === undefined) progress.removeAttribute("value");
      else progress.value = value;
    }
    bar.hidden = value === undefined;
    if (value !== undefined) bar.value = value;
  };
  function local() {
    if (replacing) return;
    if (recognitionFailed) {
      refresh.hidden = false;
      paint("Recognition failed · Reload to retry");
      reveal();
      return;
    }
    if (stage < 100) return paint("Starting recognition", stage);
    if (checking) return paint("Checking for updates");
    reveal();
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
          splash.inert ||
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
