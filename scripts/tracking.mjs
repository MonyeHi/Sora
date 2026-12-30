import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 740 } });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => console.log(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        addEventListener() {},
        register: async () => ({ active: true }),
        ready: Promise.resolve(),
      },
    });
    window.count = 0;
    const c = document.createElement("canvas");
    c.width = 390;
    c.height = 740;
    const ctx = c.getContext("2d");
    window.move = (x) => {
      ctx.fillStyle = "#355";
      ctx.fillRect(0, 0, 390, 740);
      ctx.fillStyle = "white";
      ctx.fillRect(x - 21, 340, 42, 60);
      ctx.fillStyle = "#111";
      ctx.fillRect(x, 351, 11, 35);
    };
    window.move(195);
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const stream = c.captureStream(30);
        window.move(195);
        return stream;
      },
    });
    window.Worker = class {
      constructor() {
        setTimeout(() => this.onmessage({ data: { ready: true } }), 50);
      }
      postMessage({ epoch, frame }) {
        window.count++;
        let box = {
          x: frame.width / 2,
          y: frame.height / 2,
          size: Math.min(frame.width, frame.height) * 0.8,
        };
        frame.close();
        setTimeout(
          () =>
            this.onmessage({
              data: {
                epoch,
                ms: 50,
                provider: "mock",
                boxes: [box],
                hits: [{ ...box, score: 0.4, context: 0.2, index: 0 }],
              },
            }),
          25,
        );
      }
    };
  });
  await page.goto(process.env.SORA_URL || "http://localhost:4181/Sora/");
  await page.waitForFunction(() => !document.querySelector("#start").disabled);
  const loc = (x) => page.locator(x);
  const click = (x) => loc(x).click();

  await click("#start");
  await loc("#again").waitFor();
  const pos = async () => loc(".dot").boundingBox();
  const initial = await pos();
  await page.evaluate(() => window.move(224));
  await page.waitForFunction(
    () => document.querySelector(".dot")?.getBoundingClientRect().x > 210,
  );
  assert.ok(Math.abs((await pos()).x - initial.x - 29) < 4);
  await page.evaluate(() => window.move(-200));
  await loc(".lost button").waitFor();
  await page.evaluate(() => window.move(192));
  await loc(".dot").waitFor();
  assert.equal(await page.evaluate(() => window.count), 2);
  await click("#again");
  await page.waitForFunction(() => window.count === 4);
  await loc("#again").waitFor();
  console.log("lock + tracking + rescan passed");
} finally {
  await browser.close();
}
