import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const size = {
  width: Number(process.env.W || 390),
  height: Number(process.env.H || 800),
};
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
    viewport: size,
    colorScheme: process.env.THEME || "light",
    hasTouch: true,
    serviceWorkers: process.env.INSTALL ? "allow" : "block",
    recordVideo: { dir: "/tmp", size },
  });
  const wait = (ms) => p.waitForTimeout(ms),
    tap = (s) => p.locator(s).first().tap(),
    video = p.video();
  p.setDefaultTimeout(15000);
  if (process.env.RECOGNIZE)
    await p.addInitScript(() => (localStorage["sora.lang"] = "en"));
  await p.addInitScript(() => {
    const draw = WebGLRenderingContext.prototype.drawArrays;
    window.framesDrawn = 0;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      if (this.canvas.id === "daylight") window.framesDrawn++;
      return draw.apply(this, args);
    };
  });
  await p.goto(process.env.SORA_URL);
  await p.waitForSelector("#start:enabled", { timeout: 90000 });
  const signature = () => p.evaluate(() => window.framesDrawn);
  assert.equal(await p.locator("#splash").count(), 0);
  const wave = await signature();
  assert.ok(wave > 0);
  await wait(2400);
  assert.ok(await signature() > wave);
  assert.equal(await p.locator("#start canvas").count(), 1);
  await p.evaluate(() => {
    const rect = (s) => document.querySelector(s).getBoundingClientRect();
    const scene = rect(".scene"),
      launch = rect(".launch"),
      title = rect("h1");
    if (
      Math.abs(rect("#start").width - rect("#choose").width) > 1 ||
      Math.abs(rect("#start").right - launch.right) > 1 ||
      Math.abs(rect("#choose").left - launch.left) > 1
    )
      throw Error("Inconsistent action rails");
    if (innerWidth < 620 && Math.abs(scene.left - title.left) > 4)
      throw Error("Photo alignment");
  });
  await tap("#settings");
  await wait(950);
  const paused = await signature();
  await tap("#tabCamera");
  await wait(1550);
  await tap("#tabAccount");
  await wait(1500);
  await tap("#tabGeneral");
  await wait(550);
  assert.equal(await signature(), paused);
  await tap("#prefs .pageBar button");
  await wait(1300);
  await p
    .locator("main input")
    .setInputFiles(process.env.PHOTO || "art/rockies.webp");
  if (!process.env.RECOGNIZE) {
    await tap("#addRecord");
    await p.fill("#manualWord", "山");
    await p.fill("#manualReading", "やま");
    await tap("#manualSave");
  }
  await p.waitForSelector("#labels .name", { timeout: 90000 });
  await wait(500);
  await tap("#exit");
  await tap("#gallery");
  await wait(500);
  await tap("#cards article button");
  await wait(800);
  const card = p.locator("#wordCard");
  const y = async (s) => (await p.locator(s).boundingBox()).y;
  const top = await y("#wordCard .sheetHead"),
    fold = await y("#foldPhoto");
  await tap("#foldPhoto");
  await wait(450);
  assert.equal(await y("#wordCard .sheetHead"), top);
  assert.equal(await y("#foldPhoto"), fold);
  await tap("#foldPhoto");
  await wait(400);
  await tap("#more summary");
  await wait(280);
  await card.evaluate((e) =>
    e.scrollTo({ top: e.scrollHeight, behavior: "smooth" }),
  );
  await wait(800);
  assert.equal(await y("#wordCard .sheetHead"), top);
  await tap("#wordCard form button");
  await wait(650);
  assert.ok(await p.locator("#album").isVisible());
  await p.close();
  await video.saveAs(process.env.MOVIE || "/tmp/flow.webm");
} finally {
  await b.close();
}
