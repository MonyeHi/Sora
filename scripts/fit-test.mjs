import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const p = await b.newPage({
    serviceWorkers: "block",
    reducedMotion: "reduce",
    hasTouch: true,
  });
  await p.goto(process.env.SORA_URL);
  await p.waitForSelector("#start:enabled", { timeout: 90000 });
  let checked = 0;
  for (const language of ["en", "zh", "ja"]) {
    await p.click("#settings");
    await p.selectOption("#language", language);
    await p.focus("#tabGeneral");
    await p.keyboard.press("ArrowRight");
    await p.waitForSelector("#panelCamera");
    await p.keyboard.press("End");
    await p.waitForSelector("#panelAccount");
    await p.keyboard.press("Home");
    await p.waitForSelector("#panelGeneral");
    await p.click("#prefs .pageBar button");
    for (const [width, height] of [
      [320, 480],
      [320, 568],
      [360, 740],
      [390, 844],
      [430, 932],
      [568, 320],
      [640, 360],
      [844, 390],
      [768, 1024],
      [1024, 768],
      [1366, 768],
    ]) {
      await p.setViewportSize({ width, height });
      const issues = await p.evaluate(() => {
        const bar = document.querySelector("#bar"),
          install = document.querySelector("#installApp"),
          refresh = document.querySelector("#refresh"),
          label = document.querySelector("#install");
        const result = [];
        const messages = {
          en: ["Available offline", "Preparing offline files", "Update ready"],
          ja: [
            "オフラインで利用可能",
            "オフラインデータを準備中",
            "更新準備完了",
          ],
          zh: ["离线可用", "正在准备离线文件", "更新就绪"],
        }[document.documentElement.lang.slice(0, 2)];
        for (const state of ["ready", "working", "update"]) {
          bar.hidden = state !== "working";
          install.hidden = state === "update";
          refresh.hidden = !install.hidden;
          label.textContent = {
            ready: messages[0],
            working: messages[1] + " · 100%",
            update: messages[2],
          }[state];
          const selectors = [
            "#settings",
            "#gallery",
            "#choose",
            "#start",
            install.hidden ? "#refresh" : "#installApp",
          ];
          const targets = selectors.map((s) =>
            document.querySelector(s).getBoundingClientRect(),
          );
          const root = document.documentElement;
          if (
            root.scrollWidth > innerWidth ||
            root.scrollHeight > innerHeight ||
            targets.some(
              (t) =>
                t.top < 0 ||
                t.bottom > innerHeight + 1 ||
                t.height < 44 ||
                t.width < 44,
            )
          )
            result.push([
              state,
              root.scrollWidth - innerWidth,
              root.scrollHeight - innerHeight,
              targets.map((t) => [t.height, t.width]),
            ]);
        }
        return result;
      });
      if (issues.length)
        console.log(language, width, height, JSON.stringify(issues));
      assert.deepEqual(issues, []);
      checked += 3;
    }
  }
  console.log(checked, "Home layouts fit; Settings keyboard traversal passed");
} finally {
  await b.close();
}
