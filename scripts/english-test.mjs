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
        ready: Promise.resolve(),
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
    const original = window.fetch;
    window.fetch = async (url, init) => {
      if (!String(url).startsWith("https://api.deepinfra.com/"))
        return original(url, init);
      const body = JSON.parse(init.body);
      window.calls.push(body);
      if (window.failCloud) return new Response("", { status: 503 });
      if (body.voice) {
        const audio = await (await original("./japanese.bin")).arrayBuffer();
        const [start, size] = (
          await (await original("./japanese.json")).json()
        )["ねこ"];
        return new Response(audio.slice(start, start + size), {
          headers: { "Content-Type": "audio/mpeg" },
        });
      }
      return Response.json({
        choices: [
          {
            message: {
              content: body.model.endsWith("OCR")
                ? "cat"
                : body.messages[0].content.includes("Translate")
                  ? "新しい訳"
                  : "cat",
            },
          },
        ],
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
  await tap("#cloudSettings summary");
  await loc("#apiKey").fill("fixture-only");
  await tap("#apiSettings button");
  await tap("#prefs .pageBar button");
  await loc("main input").setInputFiles(
    process.env.PHOTO || "/tmp/photos/chelsea.png",
  );
  await loc("#labels button").waitFor({ timeout: 90000 });
  assert.equal(await loc("#labels .name").textContent(), "cat");
  await shot("camera");
  await checkLabel("#labels button");
  await hold("#again");
  await loc("#ocr").waitFor();
  assert.equal(await p.evaluate(() => window.calls.length), 0);
  await tap("#sendImage");
  await loc("#translateOcr").waitFor();
  await tap("#translateOcr");
  await loc("#ocrTranslation").waitFor();
  await hold("#ocrTranslation");
  assert.equal(await p.evaluate(() => window.calls.length), 3);
  await tap("#ocr .sheetHead button");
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
  assert.ok(await p.evaluate(() => window.calls.every((c) => !c.voice)));
  await tap("#wordCard .cloudVoice");
  await loc("#sentences button.speaking").waitFor();
  assert.equal(await p.evaluate(() => window.calls.at(-1).voice), "Ryan");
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
  const pin = (selector) => loc(selector).evaluate((el) => {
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
  assert.deepEqual(await pin("#cards .bubbleOverlay"), { ...originalPin, stem: "hidden" });
  assert.equal(await loc("#cards .bubbleOverlay").isVisible(), false);
  await shot("hidden");
  const originalPhoto = await loc("#cards img").elementHandle();
  await tap("#cards img");
  await loc("#photoFrame .bubbleOverlay").waitFor();
  assert.equal(await loc("#cards .bubbleOverlay").isVisible(), false);
  await shot("reveal");
  const detailPin = await pin("#photoFrame .bubbleOverlay");
  await tap("#photoFrame .labelToggle");
  assert.deepEqual(await pin("#photoFrame .bubbleOverlay"), { ...detailPin, stem: "hidden" });
  await shot("detail-pin");
  await loc("#photoFrame img").waitFor();
  assert.equal(await loc("#photoFrame .bubbleOverlay").isVisible(), false);
  await tap("#photoFrame .labelToggle");
  assert.ok(await loc("#photoFrame .bubbleOverlay").isVisible());
  await tap("#wordCard form button");
  await p.waitForTimeout(350);
  assert.ok(await originalPhoto.evaluate(img => img.isConnected && img.complete));
  assert.equal(await loc("#cards .bubbleOverlay").isVisible(), false);
  await tap("#toggleLabels");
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
  await loc("#forgetExamples").scrollIntoViewIfNeeded();
  await shot("data");
  await loc("#study").selectOption("ja");
  await tap("#prefs .pageBar button");
  await tap("#gallery");
  assert.equal(await loc("#cards article").count(), 0);
  assert.equal(
    await p.evaluate(() =>
      JSON.stringify(localStorage).includes("fixture-only"),
    ),
    false,
  );
  console.log(
    "EN real image, separate JA gallery, simulated local speech, hold retries, OCR consent and cloud failure recovery passed",
  );
} finally {
  await b.close();
}
