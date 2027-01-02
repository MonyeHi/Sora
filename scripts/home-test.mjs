import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 780 },
    colorScheme: "dark",
  });
  await page.goto(process.env.SORA_URL);
  await page.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    null,
    { timeout: 120000 },
  );
  await page.waitForSelector('#install[data-state="ready"]', {
    timeout: 120000,
  });
  // Hold only the browser update check. Cached recognition must run while
  // the check is unresolved, and late activation cannot reload Home.
  await page.addInitScript(() => {
    if (!navigator.onLine) return;
    ServiceWorkerRegistration.prototype.update = function () {
      window.checkStarted = performance.now();
      return new Promise((resolve) => {
        window.finishCheck = () => {
          const sw = navigator.serviceWorker;
          Object.defineProperty(sw, "controller", {
            value: {},
            configurable: true,
          });
          sw.dispatchEvent(new Event("controllerchange"));
          resolve(this);
        };
      });
    };
    const original = window.Worker;
    window.Worker = class extends original {
      constructor(...args) {
        super(...args);
        if (String(args[0]).includes("perception"))
          window.modelStarted = performance.now();
      }
    };
    new MutationObserver(() => {
      if (
        window.checkStarted &&
        document.body &&
        !document.body.classList.contains("booting")
      )
        window.released ??= performance.now();
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  await page.reload();
  await page.waitForFunction(
    () => window.released && window.modelStarted && window.checkStarted,
    null,
    { timeout: 60000 },
  );
  const timing = await page.evaluate(() => {
    window.finishCheck();
    return [
      window.checkStarted,
      window.modelStarted,
      window.released,
      performance.timeOrigin,
    ];
  });
  assert.ok(timing[2] - timing[0] >= 1900, JSON.stringify(timing));
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => performance.timeOrigin), timing[3]);
  console.log(
    "Delayed update, concurrent model and launch times (ms)",
    timing.slice(0, 3),
  );
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(() => !document.querySelector("#start").disabled);
  const shot = async (n) => {
    await page.waitForTimeout(400);
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + "/" + n + ".png" });
  };
  let anchor;
  for (const [lang, study, image] of [
    ["en", "ja", "fuji"],
    ["ja", "ja", "fuji"],
    ["zh", "ja", "fuji"],
    ["en", "en", "rockies"],
    ["ja", "en", "rockies"],
    ["zh", "en", "rockies"],
  ]) {
    await page.click("#settings");
    await page.selectOption("#language", lang);
    await page.selectOption("#study", study);
    if (lang === "ja" && study === "en") {
      await page.click("#tabCamera");
      await page
        .locator("#scan")
        .evaluate((el) => el.scrollIntoView({ block: "center" }));
      await shot("settings");
    }
    await page.click("#prefs .pageBar button");
    const [x, y, url] = await page.evaluate(async () => {
      const scene = document.querySelector(".scene"),
        bubble = document.querySelector(".sample").getBoundingClientRect();
      const url = getComputedStyle(
        scene,
        document.documentElement.dataset.study === "ja" ? "::before" : null,
      ).backgroundImage.slice(5, -2);
      const img = new Image();
      img.src = url;
      await img.decode();
      const rect = scene.getBoundingClientRect();
      if (
        Math.abs(bubble.bottom - rect.y - rect.height * 0.46) > 1 ||
        Math.abs(bubble.x + bubble.width / 2 - rect.x - rect.width / 2) > 1
      )
        throw Error("Off-center sample");
      return [
        bubble.x + bubble.width / 2 - rect.x,
        bubble.bottom - rect.y,
        url,
      ];
    });
    assert.ok(url.includes(image), url);
    if (anchor)
      assert.ok(Math.abs(x - anchor[0]) < 1 && Math.abs(y - anchor[1]) < 1);
    anchor = [x, y];
    const hint = await page.locator(".sample span").allTextContents();
    assert.deepEqual(
      hint,
      study === "en"
        ? lang === "en"
          ? []
          : ["山"]
        : [lang === "ja" ? "やま" : lang === "zh" ? "山峰" : "mountain"],
    );
    await shot(lang + "-" + study);
    if (lang === "zh" && study === "en") {
      await page.emulateMedia({ colorScheme: "light" });
      await shot("light");
      await page.emulateMedia({ colorScheme: "dark" });
    }
  }
  await page.click("#settings");
  await page.evaluate(() =>
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange")),
  );
  await page.waitForTimeout(2700);
  assert.ok(await page.locator("#prefs").isVisible());
  const before = await page.evaluate(() => performance.timeOrigin);
  await page.click("#prefs .pageBar button");

  await page.waitForTimeout(2600);
  assert.equal(await page.evaluate(() => performance.timeOrigin), before);
  assert.equal(await page.locator("#study").inputValue(), "en");
  console.log(
    "Offline paintings, fixed bubble and simulated controller change without a mid-session reload passed",
  );
} finally {
  await browser.close();
}
