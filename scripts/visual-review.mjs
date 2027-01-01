import { chromium } from "playwright-core";
import fs from "node:fs";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 780 },
    serviceWorkers: "block",
    hasTouch: true,
  });
  p.on("pageerror", (e) => console.log(e.message));
  if (process.env.LOCALE)
    await p.addInitScript(
      (l) => (localStorage["sora.locale"] = l),
      process.env.LOCALE,
    );
  await p.goto(process.env.SORA_URL || "http://127.0.0.1:4352/");
  await p.waitForSelector("#settings:enabled");
  if (process.env.EXTRA)
    for (const f of process.env.EXTRA.split(","))
      await p.addStyleTag({ path: f });
  const dir = process.env.DIR || "/tmp/visual";
  fs.mkdirSync(dir, { recursive: true });
  for (const [width, height, colorScheme] of [
    [390, 780, "light"],
    [320, 568, "dark"],
    [844, 390, "light"],
    [1160, 810, "light"],
    [430, 932, "dark"],
  ]) {
    await p.setViewportSize({ width, height });
    await p.emulateMedia({ colorScheme });
    for (const view of ["home", "settings", "camera", "account"]) {
      if (view === "settings") await p.click("#settings");
      if (view === "camera") await p.click("#tabCamera");
      if (view === "account") await p.click("#tabAccount");
      await p.waitForTimeout(480);
      await p.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {})),
        ),
      );
      console.log(
        view,
        width,
        await p.evaluate(() => [
          document.documentElement.scrollHeight - innerHeight,
          document.documentElement.scrollWidth - innerWidth,
          ...[".scene", "#download", "#prefs .pageBody"].map((s) =>
            Math.round(
              document.querySelector(s).getBoundingClientRect().bottom,
            ),
          ),
        ]),
      );
      await p.screenshot({ path: dir + "/" + view + width + ".png" });
      if (view === "account") await p.click("#prefs .pageBar button");
    }
  }
} finally {
  await b.close();
}
