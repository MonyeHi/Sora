// Run against a local build only. Substitute the Home effect at the network boundary.
import { browser, source } from "./preview.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const out = process.env.OUT || "/workspace/review/Atmosphere";
const url = process.env.SORA_URL || "http://127.0.0.1:4342/";
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw Error("Local preview only");
const names = ["Moonlit silk", "Sunset cloud", "Luminous aurora", "Cycle"];
const size = { width: 390, height: 800 };
const b = await browser();
try {
  for (const home of process.env.HOME_ONLY ? [true] : [false, true]) {
    const p = await b.newPage({
      viewport: size,
      hasTouch: true,
      colorScheme: "dark",
      serviceWorkers: home ? "allow" : "block",
      recordVideo: { dir: "/tmp", size },
    });
    const video = p.video();
    p.on("pageerror", (e) => console.log(e.message));
    const attach = () => {
      const el = document.querySelector("#daylight");
      el.dataset.lit = "true";
      window.choose = (i) => {
        window.which = i;
        window.startAt = performance.now();
        window.material?.reset();
      };
      window.choose(0);
      const read = () => {
        const preset = Object.values(window.A.variants)[window.which];
        if (preset) return preset;
        return window.A.cycle(
          22 + (performance.now() - window.startAt) * 0.002,
        );
      };
      window.material = window.mountHome
        ? window.mountHome(read)
        : window.A.mount(el, { pixels: 145000, read });
    };
    if (home) {
      await p.addInitScript({
        content:
          source() +
          "\n" +
          fs.readFileSync("home-adapter.js", "utf8") +
          "\nwindow.attach=" +
          attach.toString(),
      });
      await p.route("**/assets/index-*.js", async (route) => {
        const res = await route.fetch();
        const orig = await res.text();
        const js = orig.replace(
          /function (\w+)\(\)\{const (\w+)=document.querySelector\("#daylight"\)/,
          'function $1(){window.attach();return;const $2=document.querySelector("#daylight")',
        );
        if (js === orig) throw Error("Home entry not found");
        await route.fulfill({ response: res, body: js });
      });
      await p.goto(url);
      await p.waitForSelector("#start:enabled", { timeout: 90000 });
      await p.waitForSelector("#install[data-state=ready]", { timeout: 90000 });
      await p.context().setOffline(true);
    } else {
      await p.setContent(
        '<style>body{margin:0;height:100svh;display:grid;place-items:center;background:#131619}canvas{width:100%;height:315px}</style><canvas id="daylight"></canvas>',
      );
      await p.addScriptTag({ content: source() });
      await p.evaluate(attach);
    }
    await p.waitForSelector('canvas#daylight[data-renderer="webgl"]');
    const marks = [];
    for (let i = 0; i < names.length; i++) {
      if (home)
        await p.emulateMedia({ colorScheme: i === 1 ? "light" : "dark" });
      else
        await p.evaluate(
          (i) =>
            (document.body.style.background = i === 1 ? "#faf8f4" : "#131619"),
          i,
        );
      const start = await p.evaluate((i) => {
        window.choose(i);
        return performance.now();
      }, i);
      marks.push(start);
      console.log(home, names[i], start);
      await p.waitForTimeout(13000);
    }
    const end = await p.evaluate(() => performance.now());
    await p.close();
    const raw = await video.path();
    const duration = Number(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-of",
        "csv=p=0",
        "-show_entries",
        "format=duration",
        raw,
      ]),
    );
    for (let i = 0; i < marks.length; i++) {
      const start = duration - (end - marks[i]) / 1000 + 0.45;
      const file =
        out + "/" + names[i].split(" ")[0] + (home ? "-Home" : "") + ".mp4";
      execFileSync("ffmpeg", [
        "-loglevel",
        "error",
        "-y",
        "-ss",
        String(start),
        "-i",
        raw,
        "-t",
        "12",
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-crf",
        "16",
        "-movflags",
        "+faststart",
        file,
      ]);
      console.log(file, start);
    }
    await video.delete();
  }
} finally {
  await b.close();
}
