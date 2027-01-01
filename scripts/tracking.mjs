import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 740 },
  });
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
      ctx.fillStyle = window.background || "#355";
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
      postMessage({ epoch, frame, tap, examples }) {
        if (examples) window.saved = examples.length;
        if (tap) window.lastTap = tap;
        if (!frame) return;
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
                choices: window.uncertain
                  ? [
                      { index: 0, score: 0.12 },
                      { index: 1, score: 0.119 },
                    ]
                  : [],
                proposalVector: Float32Array.from({ length: 768 }, (_, i) =>
                  Number(i === 0),
                ),
                hits: window.uncertain
                  ? []
                  : [{ ...box, score: 0.4, context: 0.2, index: 0 }],
              },
            }),
          25,
        );
      }
    };
  });
  await page.addInitScript(() => (localStorage["yobina.signedIn"] = "1"));
  await page.route("**/api/account/session", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        email: "student@example.test",
        available: true,
      },
    }),
  );
  await page.goto(process.env.SORA_URL || "http://localhost:4181/Sora/");
  await page.waitForFunction(() => !document.querySelector("#start").disabled);
  const loc = (x) => page.locator(x);
  const click = (x) => loc(x).click();

  await loc("#installApp").waitFor();
  await click("#installApp");
  await loc("#installGuide").waitFor();
  await click("#installGuide form button");
  await depth(0);
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    event.prompt = async () => {
      window.prompted = true;
    };
    event.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(event);
  });
  await click("#installApp");
  assert.equal(await page.evaluate(() => window.prompted), true);
  assert.equal(await loc("#installApp").isVisible(), false);
  await page.evaluate(() => {
    window.uncertain = true;
  });
  await click("#settings");
  await loc("#remember").check();
  await click("#prefs .pageBar button");
  await click("#start");
  await loc("#choices").waitFor();
  let calls = 0;
  await page.route("**/api/account/ocr", async (route) => {
    const data = route.request().postDataJSON();
    assert.ok(data.image.startsWith("data:image/jpeg;base64,"));
    calls++;
    await route.fulfill({ json: { text: "壁と猫" } });
  });
  await click("#cloud");
  await click("#ocr .sheetHead button");
  assert.equal(calls, 0);
  await click("#cloud");
  assert.equal(await loc("#cloudKey").count(), 0);
  await click("#sendImage");
  await loc("#ocrMatches button").first().waitFor();
  assert.equal(calls, 1);
  await loc("#ocrMatches button").first().click();
  assert.equal(await loc("#recognitionFeedback").isVisible(), false);
  await click("#wordCard form button");
  await click("#ocr .sheetHead button");
  assert.equal(await loc("#choices").isVisible(), true);
  assert.equal(await loc("#labels button").count(), 0);
  const held = await page.evaluate(() => {
    window.background = "#fff";
    window.move(46);
    return window.count;
  });
  await page.mouse.click(114, 280);
  await page.waitForTimeout(850);
  assert.equal(await page.evaluate(() => window.count), held);
  assert.equal(await loc("#choices").isVisible(), true);
  await page.evaluate(() => {
    window.background = "";
    window.move(195);
    document.querySelector("#again").click();
    document
      .querySelector("#labels")
      .dispatchEvent(new MouseEvent("click", { clientX: 114, clientY: 280 }));
  });
  await page.waitForFunction(() => !!window.lastTap);
  assert.ok(
    await page.evaluate(
      () => Math.abs(window.lastTap.x - (114 * 768) / 740) < 2,
    ),
  );
  await loc("#choices").waitFor();
  await click("#exit");
  await click("#gallery");
  assert.equal(await loc("#cards button").count(), 0);
  await click("#album form button");
  await click("#start");
  await loc("#choices").waitFor();
  await loc("#candidates button").first().click();
  await loc("#labels button").waitFor();
  await page.waitForFunction(() => window.saved === 1);
  await click("#exit");
  await click("#settings");
  await click("#forgetExamples");
  await click("#accept");
  await page.waitForFunction(() => window.saved === 0);
  await loc("#remember").uncheck();
  await click("#prefs .pageBar button");
  await page.evaluate(() => {
    window.uncertain = false;
    window.count = 0;
  });
  console.log(
    "Tap, unconfirmed suggestions, selection and local memory deletion passed",
  );
  await click("#start");
  await loc("#again").waitFor();
  const pos = async () => loc(".dot").boundingBox();
  await page.waitForFunction(
    () => document.querySelector(".dot")?.getBoundingClientRect().x >= 189,
  );
  const initial = await pos();
  await page.evaluate(() => window.move(224));
  await page.waitForFunction(
    () => document.querySelector(".dot")?.getBoundingClientRect().x > 217,
  );
  assert.ok(Math.abs((await pos()).x - initial.x - 29) < 4);
  await page.evaluate(() => window.move(-200));
  await loc(".lost button").waitFor();
  await page.evaluate(() => window.move(192));
  await loc(".dot").waitFor();
  assert.equal(await page.evaluate(() => window.count), 2);
  assert.match(await loc("#again").innerText(), /Retry/);
  await click("#again");
  await page.waitForFunction(() => window.count === 4);
  await loc("#again").waitFor();

  await page.waitForFunction(
    () => document.querySelector(".dot")?.getBoundingClientRect().y >= 364,
  );
  await click("#stop");
  await loc("#still").waitFor();
  await page.evaluate(() => window.move(-200));
  const box = await loc(".tag button").boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 115, y + 130, { steps: 10 });
  await page.mouse.up();
  assert.equal(await loc("dialog[open]").count(), 0);
  const pin = await pos();
  assert.ok(
    await loc(".tag .reading").evaluate((el) => el.offsetHeight < 24),
    "reading stays on one line",
  );
  assert.ok(Math.abs(pin.y - 495) < 4);
  const stream = await page.evaluate(
    () => document.querySelector("video").srcObject.id,
  );
  await click("#next");
  await page.waitForFunction(() => !document.querySelector(".tag"));
  await page.waitForTimeout(550);
  assert.equal(await page.evaluate(() => window.count), 4);
  assert.equal(
    await page.evaluate(() => document.querySelector("video").srcObject.id),
    stream,
  );
  await page.evaluate(() => {
    window.background = "#489";
    window.move(195);
  });
  await page.waitForFunction(() => window.count === 6);
  await loc("#next").waitFor();
  assert.equal(
    await page.evaluate(() => document.querySelector("video").srcObject.id),
    stream,
  );
  // End the retry before the fake worker can recognize the same word again.
  await page.evaluate(() => {
    document.querySelector("#again").click();
    document.querySelector("#exit").click();
  });
  await depth(0);
  console.log(
    "Install guide, prompt, Retry and Next on the same camera stream passed",
  );

  await click("#gallery");
  await loc("#cards img").waitFor();
  await click("#cards button");
  const photo = loc(".composition");
  await photo.waitFor();
  assert.equal(
    await photo.evaluate((i) => getComputedStyle(i).objectFit),
    "cover",
  );
  assert.equal(await page.evaluate(() => window.saved), 0);
  const [color, background] = await photo.evaluate(async (img, pin) => {
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 390;
    c.height = 740;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, 390, 740);
    return [
      [pin.x + 5, pin.y + 5],
      [180, 370],
    ].map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data));
  }, pin);
  assert.ok(color[0] - color[1] <= 70, "no tag burned into the photo");
  const saved = await loc("#photoFrame .bubbleOverlay").evaluate(
    (el) => parseFloat(el.style.top) / 100,
  );
  assert.ok(
    Math.abs(saved * 740 - pin.y) < 10,
    "live tag saved at drag location",
  );
  assert.ok(background[0] > 210, "frozen camera target preserved");
  assert.equal(await loc("#photoPreview img").count(), 1);
  assert.equal(
    await photo.evaluate((i) => Math.max(i.naturalWidth, i.naturalHeight)),
    640,
  );
  const session = await page.context().newCDPSession(page);
  async function swipe(x = 310, y = 300) {
    for (const [type, touchPoints] of [
      ["touchStart", [{ x, y }]],
      ["touchMove", [{ x: x - 50, y }]],
      ["touchMove", [{ x: x - 130, y }]],
      ["touchEnd", []],
    ]) {
      await session.send("Input.dispatchTouchEvent", { type, touchPoints });
    }
  }
  async function depth(n) {
    await page.waitForFunction((n) => history.state.soraDepth === n, n);
  }
  await swipe();
  await depth(1);
  assert.equal(await loc("#album").isVisible(), true);
  await page.goBack();
  await depth(0);
  assert.equal(await loc("dialog[open]").count(), 0);
  await click("#settings");
  assert.equal(await loc("#tags").isChecked(), true);
  await loc("#photos").uncheck();
  assert.equal(await loc("#tags").isVisible(), false);
  await loc("#photos").check();
  await loc("#tags").uncheck();
  await swipe();
  await depth(0);
  await click("#start");
  await loc("#again").waitFor();
  await page.waitForTimeout(500);
  const bubble = await loc(".tag button").boundingBox();
  await swipe(bubble.x + bubble.width / 2, bubble.y + bubble.height / 2);
  await loc("#still").waitFor();
  await depth(1);
  await swipe(300, 140);
  await depth(0);
  await click("#gallery");
  await loc("#cards img").waitFor();
  await click("#cards button");
  await photo.waitFor();
  const orange = await photo.evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] - pixels[i + 1] > 80) return true;
    return false;
  });
  assert.equal(orange, false);
  assert.equal(await loc("#photoFrame .bubbleOverlay").count(), 0);
  const savedKeys = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("sora");
        request.onsuccess = () => {
          const keys = request.result
            .transaction("memory")
            .objectStore("memory")
            .getAllKeys();
          keys.onsuccess = () =>
            resolve(keys.result.filter((k) => /^(picture|labeled):/.test(k)));
        };
      }),
  );
  assert.equal(savedKeys.length, 1);
  await page.goBack();
  await depth(1);
  await click("#album form button");
  await depth(0);
  await click("#start");
  await loc("#again").waitFor();
  await page.goBack();
  await loc("#start").waitFor();
  console.log(
    "Back, swipe, bubble drag, single 640px photo and optional tags passed",
  );
  console.log("tracking, lock, drag and live photo tag passed");
} finally {
  await browser.close();
}
