import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu", "--disk-cache-size=1"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 780 },
    serviceWorkers: process.env.OFFLINE ? "allow" : "block",
    hasTouch: true,
  });
  page.on("pageerror", (e) => console.log(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("onnxruntime"))
      console.log(m.text().slice(0, 180));
  });
  page.setDefaultTimeout(45000);
  const root = process.env.SORA_URL || "http://localhost:4197/";
  await page.goto(root);
  await page.waitForSelector("#choose:enabled");
  if (process.env.OFFLINE) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.waitForFunction(() =>
      document
        .querySelector("#install")
        .textContent.includes("Available offline"),
    );
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForSelector("#choose:enabled");
  }
  const calls = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/")) calls.push(r.url());
  });
  const dir = process.env.OCR_FIXTURES || "/tmp";
  for (const [file, expected] of [
    ["japanese.jpg", "禁止"],
    ["chinese.jpg", "园路"],
    ["english.png", "coronavirus"],
  ]) {
    await page.locator("main input").setInputFiles(dir + "/" + file);
    await page.click("#readText");
    const start = Date.now();
    await page.waitForSelector("#ocr:not([aria-busy=true])");
    console.log(await page.textContent("#cloudStatus"));
    await page.waitForSelector(
      "#ocr:not([aria-busy=true]) #ocrText:not(:empty)",
    );
    const text = await page.textContent("#ocrText");
    console.log(file, Date.now() - start, text);
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + "/" + file + ".png" });
    assert.ok(text.replace(/\s/g, "").includes(expected));

    assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
    if (file === "chinese.jpg") assert.match(text, /\bW\b[\s\S]+\bE\b/);
    if (file === "japanese.jpg") {
      const box = await page.locator("#ocrPreview").boundingBox();
      await page.mouse.move(
        box.x + 0.08 * box.width,
        box.y + 0.12 * box.height,
      );
      await page.mouse.down();
      await page.mouse.move(
        box.x + 0.91 * box.width,
        box.y + 0.34 * box.height,
        { steps: 6 },
      );
      await page.mouse.up();
      await page.waitForSelector("#ocr:not([aria-busy=true])");
      const cropped = await page.textContent("#ocrText");
      console.log("Crop", cropped);
      assert.ok(cropped.includes("禁止") && !cropped.includes("LITTER"));
      await page.click("#ocrEdit");
      await page.fill("#ocrEditor", "猫");
      await page.click("#ocrEdit");
      assert.ok((await page.textContent("#ocrMatches")).includes("猫"));
      await page.click("#ocrRotate");
      await page.click("#readLocal");
      assert.equal(await page.isVisible("#ocrProgress"), false);
    }
    await page.click("#ocr .sheetHead button");
    await page.click("#exit");
    await page.waitForSelector("main:not([hidden])");
  }
  assert.deepEqual(calls, []);
} finally {
  await browser.close();
}
