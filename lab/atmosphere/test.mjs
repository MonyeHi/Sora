import assert from "node:assert/strict";
import { browser, source } from "./preview.mjs";
import fs from "node:fs";
const b = await browser();
const file = "http://127.0.0.1/studio",
  serve = (page) =>
    page.route(file, (r) =>
      r.fulfill({
        contentType: "text/html",
        body: fs.readFileSync(process.argv[2] ?? "Atmosphere.html"),
      }),
    );
try {
  const errors = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 870 } });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.url() !== file && r.url().startsWith("http")) errors.push(r.url());
  });
  await serve(p);
  await p.goto(file);
  const read = () => p.evaluate(() => JSON.stringify(p));
  const tap = (s) => p.locator(s).click({ timeout: 3000 });
  await tap("#pause");
  await p.selectOption("#variant", "Luminous aurora");
  await p.selectOption("#palette", "silk");
  await p.fill("#seed", "871");
  await p.locator("#seed").blur();
  await p.fill("#name", "Light 871");
  await tap("#save");
  const saved = await read();
  await p.reload();
  await p.selectOption("#saved", "0");
  assert.equal(await read(), saved);
  await tap("#reset");
  assert.notEqual(await read(), saved);
  await tap('[data-h="6"]');
  assert.equal(await p.innerText("#time"), "06:00");
  await tap("#play");
  await p.waitForTimeout(500);
  assert.notEqual(await p.innerText("#time"), "06:00");
  await tap("#local");
  assert.equal(
    await p.evaluate(() => Math.abs(+hour.value - 60 * A.localHour()) < 2),
    true,
  );
  await tap("#local");
  for (const form of ["card", "button", "logo", "free"])
    await p.selectOption("#form", form);
  for (const width of [320, 390, 430, 1024]) {
    await p.setViewportSize({ width, height: 800 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForTimeout(300);
  const same = await p.evaluate(async () => {
    const a = canvas.toDataURL();
    await new Promise((r) => setTimeout(r, 250));
    return a === canvas.toDataURL();
  });
  assert.ok(same);
  assert.deepEqual(errors, []);
  await p.close();
  const f = await b.newPage();
  await f.addInitScript(
    () => (HTMLCanvasElement.prototype.getContext = () => null),
  );
  await serve(f);
  await f.goto(file);
  await f.waitForSelector("canvas[data-renderer=static]", { timeout: 2500 });
  await f.waitForTimeout(150);
  assert.ok(
    await f.evaluate(() => canvas.style.background.includes("gradient")),
  );
  await f.close();
  console.log(
    "Studio, persistence, layout, clock, offline and static fallback passed",
  );
  const t = await b.newPage();
  await t.setContent(
    "<style>body{margin:0}canvas{display:block}</style><canvas></canvas>",
  );
  await t.addScriptTag({ content: source() });
  const check = await t.evaluate(() => {
    const values = (p) => Object.values(p).flat(2);
    for (let h = 0; h <= 24; h += 6) {
      const a = values(A.cycle(h - 0.00001)),
        b = values(A.cycle(h + 0.00001));
      if (a.some((x, i) => Math.abs(b[i] - x) > 0.000001)) return false;
    }
    return true;
  });
  assert.ok(check);
  const reproducible = await t.evaluate(async () => {
    const el = document.querySelector("canvas");
    el.style.width = "300px";
    el.style.height = "140px";
    const sample = (seed, opacity = 1) =>
      new Promise((resolve) => {
        const effect = A.mount(el, {
          read: () => ({ ...A.variants["Sunset cloud"], seed, opacity }),
          onFrame(gl) {
            const pixels = new Uint8Array(16 * 16 * 4);
            gl.readPixels(142, 62, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            queueMicrotask(() => {
              effect.dispose();
              resolve(Array.from(pixels));
            });
          },
        });
        effect.pause(true);
      });
    const a = await sample(79),
      b = await sample(181),
      c = await sample(79),
      off = await sample(79, 0);
    return (
      a.every((v, i) => v === c[i]) &&
      a.some((v, i) => v !== b[i]) &&
      off.every((v, i) => i % 4 !== 3 || v === 0)
    );
  });
  assert.ok(reproducible);
  console.log(
    "Matched seeds, distinct variations, zero alpha and clock boundaries passed",
  );
  for (const width of [320, 390, 430]) {
    await t.setViewportSize({
      width,
      height: width === 320 ? 640 : width === 390 ? 800 : 932,
    });
    const result = await t.evaluate(async () => {
      const canvas = document.querySelector("canvas");
      canvas.style.width = innerWidth * 0.945 + "px";
      canvas.style.height = "148px";
      let samples = [],
        last,
        alpha,
        live = true,
        frames = 0;
      const instance = A.mount(canvas, {
        pixels: 64000,
        visible: () => live,
        onFrame(gl) {
          const now = performance.now();
          frames++;
          const pixel = new Uint8Array(4);
          if (!alpha) {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            alpha = [pixel[3]];
            gl.readPixels(
              gl.drawingBufferWidth >> 1,
              gl.drawingBufferHeight >> 1,
              1,
              1,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              pixel,
            );
            alpha.push(pixel[3]);
          }
          if (frames > 6) samples.push(now - last);
          last = now;
        },
      });
      while (samples.length < 60) await new Promise((r) => setTimeout(r, 50));
      live = false;
      instance.sync();
      const count = frames;
      await new Promise((r) => setTimeout(r, 180));
      if (frames !== count) throw Error("animation did not stop");
      instance.dispose();
      return {
        viewport: [innerWidth, innerHeight],
        buffer: [canvas.width, canvas.height],
        alpha,
        frameCount: samples.length,
        median: samples.sort((a, b) => a - b)[30],
        p95: samples[56],
      };
    });
    assert.equal(result.alpha[0], 0);
    assert.ok(result.alpha[1] > 0);
    console.log(JSON.stringify(result));
  }
} finally {
  await b.close();
}
