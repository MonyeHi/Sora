import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    colorScheme: "dark",
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => console.log(e));
  const loc = (s) => p.locator(s),
    tap = (s) => loc(s).click(),
    hold = (s) => loc(s).first().click({ delay: 680 });
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await p.waitForTimeout(350);
      await p.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
    }
  };
  async function checkLabel(selector) {
    const ratio = await loc(selector)
      .first()
      .evaluate((el) => {
        const rgba = (value) => value.match(/[\d.]+/g).map(Number);
        const lum = (rgb) =>
          rgb.slice(0, 3).reduce((v, c, i) => {
            const s = c / 255;
            return (
              v +
              [0.2126, 0.7152, 0.0722][i] *
                (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
        const style = getComputedStyle(el);
        const bg = rgba(style.backgroundColor),
          alpha = bg[3] ?? 1;
        // Worst case for light text is white beneath the translucent tag.
        return (
          (lum(rgba(style.color)) + 0.05) /
          (lum(bg.map((c) => c * alpha + 255 * (1 - alpha))) + 0.05)
        );
      });
    console.log(selector, ratio.toFixed(1));
    assert.ok(ratio >= 4.5);
  }
  await p.addInitScript(() => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        addEventListener() {},
        register: async () => ({ active: true }),
        ready: Promise.resolve({active: { postMessage() {} }}),
      },
    });
    window.calls = [];
    window.spoken = [];
    speechSynthesis.getVoices = () => [{ lang: "en-US", localService: true }];
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    speechSynthesis.speak = (u) => {
      window.spoken.push([u.text, u.lang, u.rate]);
      u.onstart();
      if (u.text.startsWith("Welcome")) window.preview = u;
      else u.onend();
    };
    speechSynthesis.pause = () => (window.paused = true);
    speechSynthesis.resume = () => (window.paused = false);
    localStorage["yobina.signedIn"] = "1";
    const original = window.fetch;
    window.fetch = async (url, init) => {
      if (!String(url).startsWith("/api/account/")) return original(url, init);
      if (url.endsWith("/session"))
        return Response.json({
          authenticated: true,
          email: "student@example.test",
          available: true,
        });
      const body = JSON.parse(init.body);
      const action = url.split("/").pop();
      window.calls.push({ action, body });
      if (window.failCloud) return new Response("", { status: 503 });
      return Response.json({
        text: action === "translate" ? "新しい訳" : "cat",
      });
    };
  });
  await p.goto(process.env.SORA_URL);
  assert.equal(await loc("#studyToggle").count(), 0);
  await tap("#settings");
  await loc("#study").selectOption("en");
  await tap("#prefs .pageBar button");
  await p.reload();
  await p.waitForFunction(
    () => !document.querySelector("#start").disabled,
    null,
    { timeout: 120000 },
  );
  assert.equal(await loc("#study").inputValue(), "en");
  await shot("home");
  await tap("#settings");
  assert.equal(await loc("#export").isVisible(), false);
  await loc("#previewVoice").evaluate((el) =>
    el.scrollIntoView({ block: "center" }),
  );
  await tap("#previewVoice");
  assert.ok(await loc("#previewVoice .pauseIcon").isVisible());
  await shot("playing");
  await tap("#previewVoice");
  assert.ok(await p.evaluate(() => window.paused));
  assert.ok(await loc("#previewVoice .playIcon").isVisible());
  await tap("#previewVoice");
  assert.equal(await p.evaluate(() => window.paused), false);
  await p.evaluate(() => window.preview.onend());
  assert.equal(await loc("#previewVoice").getAttribute("data-state"), "idle");
  assert.deepEqual(await p.evaluate(() => window.spoken.splice(0)), [
    ["Welcome to Yobina, your world of English.", "en-US", 1],
  ]);
  assert.equal(await loc("#apiKey,#cloudKey").count(), 0);
  assert.equal(await loc("#apiStatus").textContent(), "student@example.test");
  await tap("#tabAccount");
  await loc("#accountButton").scrollIntoViewIfNeeded();
  await shot("account");
  await tap("#prefs .pageBar button");
  await loc("main input").setInputFiles(
    process.env.PHOTO || "/tmp/photos/chelsea.png",
  );
  await loc("#labels button").waitFor({ timeout: 90000 });
  assert.equal(await loc("#labels .name").textContent(), "cat");
  await shot("camera");
  await checkLabel("#labels button");
  assert.equal(await p.evaluate(() => window.calls.length), 0);
  await tap("#labels button");
  assert.equal(await loc("#surface").textContent(), "cat");
  assert.match(await loc("#meaning").textContent(), /猫.*ねこ/);
  await shot("card");
  await tap("#listen");
  await shot("cloud");
  assert.deepEqual(await p.evaluate(() => window.spoken[0]), [
    "cat",
    "en-US",
    1,
  ]);
  await hold("#sentences small");
  assert.equal(await loc("#sentences small").first().textContent(), "新しい訳");
  await p.evaluate(() => (window.failCloud = true));
  await hold("#sentences small");
  assert.equal(await loc("#sentences small").first().textContent(), "新しい訳");
  await p.evaluate(() => (window.failCloud = false));
  await hold("#sentences button > span");
  assert.equal(await p.evaluate(() => window.spoken.at(-1)[2]), 0.5);
  assert.ok(
    await p.evaluate(() => window.calls.every((c) => c.action !== "reading")),
  );
  await tap("#wordCard .cloudVoice");
  await p.waitForFunction(() => window.calls.at(-1)?.action === "reading");
  assert.equal(await p.evaluate(() => window.calls.at(-1).action), "reading");
  await tap("#more summary");
  await tap("#quizbtn");
  assert.match(await loc("#quiz").innerText(), /cat/);
  await tap("#wordCard form button");
  await tap("#exit");
  await tap("#gallery");
  await loc("#cards img").first().waitFor();
  await checkLabel("#cards .bubbleOverlay");
  await shot("grid");
  for (const width of [320, 360, 430, 390]) {
    await p.setViewportSize({ width, height: 780 });
    await p.waitForTimeout(150);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width === 320) await shot("narrow");
  }
  const pin = (selector) =>
    loc(selector).evaluate((el) => {
      const marker = el.parentElement.querySelector(".galleryPin");
      if (marker) {
        const {x,y} = marker.getBoundingClientRect();
        return {x,y,dot:getComputedStyle(marker).visibility,stem:getComputedStyle(el).visibility};
      }
      const dot = getComputedStyle(el, "::before");
      const stem = getComputedStyle(el, "::after");
      const box = el.getBoundingClientRect();
      return {
        x: box.left + parseFloat(dot.left),
        y: box.top + parseFloat(dot.top),
        dot: dot.visibility,
        stem: stem.visibility,
      };
    });
  const originalPin = await pin("#cards .bubbleOverlay");
  assert.equal(originalPin.dot, "visible");
  await tap("#toggleLabels");
  await loc("#cards .bubbleOverlay").waitFor({state:"hidden"});
  assert.deepEqual(await pin("#cards .bubbleOverlay"), {
    ...originalPin,
    stem: "hidden",
  });
  assert.equal(await loc("#cards .bubbleOverlay").isVisible(), false);
  await shot("hidden");
  const originalPhoto = await loc("#cards img").elementHandle();
  await tap("#cards img");
  await loc("#photoFrame .bubbleOverlay").waitFor();
  assert.equal(await loc("#cards .bubbleOverlay").isVisible(), false);
  await shot("reveal");
  await loc("#wordCard").evaluate((el) => Promise.all(el.getAnimations({subtree:true}).map((a) => a.finished)));
  const detailPin = await pin("#photoFrame .bubbleOverlay");
  await tap("#photoFrame .labelToggle");
  const hiddenPin = await pin("#photoFrame .bubbleOverlay");
  assert.equal(hiddenPin.stem, "hidden");
  assert.equal(hiddenPin.dot, "visible");
  // Composited transforms can differ from the final layout by fractions of a CSS pixel.
  assert.ok(Math.hypot(hiddenPin.x-detailPin.x,hiddenPin.y-detailPin.y)<0.05);
  await shot("detail-pin");
  await loc("#photoFrame img").waitFor();
  assert.equal(await loc("#photoFrame .bubbleOverlay").isVisible(), false);
  await tap("#photoFrame .labelToggle");
  assert.ok(await loc("#photoFrame .bubbleOverlay").isVisible());
  await tap("#wordCard form button");
  await p.waitForTimeout(350);
  assert.ok(
    await originalPhoto.evaluate((img) => img.isConnected && img.complete),
  );
  assert.equal(await loc("#cards .bubbleOverlay").isVisible(), false);
  await tap("#toggleLabels");
  await loc("#cards .bubbleOverlay").waitFor({ state: "visible" });
  assert.ok(await loc("#cards .bubbleOverlay").isVisible());
  await tap("#listMode");
  await loc("#cards strong").first().waitFor();
  assert.equal(await loc("#cards strong").first().textContent(), "cat");
  await shot("gallery");
  await tap("#cards strong");
  await loc("#removePhoto").waitFor();
  await shot("record");
  await checkLabel("#photoFrame .bubbleOverlay");
  await tap("#wordCard form button");
  await tap("#album form button");
  await tap("#settings");
  await tap("#tabCamera");
  await loc("#forgetExamples").scrollIntoViewIfNeeded();
  await shot("data");
  await tap("#tabGeneral");
  await loc("#study").selectOption("ja");
  await tap("#prefs .pageBar button");
  await tap("#gallery");
  assert.equal(await loc("#cards article").count(), 0);
  assert.equal(
    await p.evaluate(() =>
      JSON.stringify(localStorage).includes("student@example.test"),
    ),
    false,
  );
  console.log(
    "EN real image, separate JA gallery, simulated local speech, hold retries, and cloud failure recovery passed",
  );
} finally {
  await b.close();
}
