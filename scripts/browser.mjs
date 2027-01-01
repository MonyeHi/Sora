import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const page = await browser.newPage({ viewport: { width: 420, height: 750 } });
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (m) => console.log(m.text().slice(0, 220)));
  page.on("response", (r) => {
    if (!r.ok()) console.log(r.status(), r.url());
  });
  await page.addInitScript(() => {
    window.playbacks = [];
    const startAudio = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.playbacks.push([this.buffer.duration, this.playbackRate.value]);
      return startAudio.apply(this, args);
    };
    const Original = window.Worker;
    window.Worker = class extends Original {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", ({ data }) => {
          if (data.detectorAvailable && data.detected === 15)
            window.foundCat = true;
        });
      }
    };
    const send = Worker.prototype.postMessage;
    window.encodes = 0;
    Worker.prototype.postMessage = function (...args) {
      if (args[0]?.frame) window.encodes++;
      return send.apply(this, args);
    };
  });
  const start = Date.now();
  await page.goto(process.env.SORA_URL || "http://localhost:4181/Sora/");
  await page.waitForFunction(
    () => !document.querySelector("#start").disabled,
    null,
    { timeout: 90000 },
  );
  console.log("Cold start", Date.now() - start);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(() => !document.querySelector("#start").disabled);
  await page.locator("#settings").click();
  assert.equal(await page.locator("#remember").isChecked(), true);
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await page.locator("#speed").selectOption("0.65");
  await page.locator("#previewVoice").click();
  await page.waitForFunction(() => window.playbacks.length === 1);
  const [duration, rate] = await page.evaluate(() => window.playbacks[0]);
  assert.ok(duration > 0.25 && rate === 1);
  await page.click("#tabCamera");
  await page.locator("#scan").selectOption("focus");
  await page.locator("#scan").selectOption("auto");
  await page.locator("#prefs .pageBar button").click();
  const started = Date.now();
  await page.locator("main input").setInputFiles("/tmp/photos/chelsea.png");
  await page.locator("#labels button").first().waitFor({ timeout: 90000 });
  console.log("First label", Date.now() - started);
  console.log(await page.locator("body").innerText());
  assert.match(await page.locator("#labels").innerText(), /猫/);
  assert.equal(await page.evaluate(() => window.foundCat), true);
  const again = page.locator("#again");
  await again.waitFor();
  const count = () => page.evaluate(() => window.encodes);
  const before = await count();
  assert.ok(before >= 2);
  await page.waitForTimeout(1200);
  assert.equal(await count(), before);
  await again.click();
  await again.waitFor({ timeout: 90000 });
  assert.ok((await count()) >= before + 2);
  assert.match(await page.locator("#labels").innerText(), /猫/);
  console.log("Scan lock and manual rescan passed");
  await page.locator("#labels button").first().click({ delay: 700 });
  assert.match(await page.locator("#labels").innerText(), /★/);
  await page.locator("#stop").click();
  await page.locator("#still").waitFor();
  await page.locator("#exit").click();
  await page.locator("#gallery").click();
  await page.locator("#cards img").first().waitFor();
  assert.match(await page.locator("#progress").innerText(), /1 of [0-9]+/);
  await page.locator("#cards button").first().click();
  await page.locator("#photoPreview img").first().waitFor();
  await page.locator("#photoPreview .composition").waitFor();
  await page.click("#foldPhoto");
  assert.equal(await page.isVisible(".composition"), false);
  await page.click("#foldPhoto");
  await page.click("#removePhoto");
  await page.click("#cancel");
  await page.waitForSelector(".composition");
  await page.click("#more summary");
  await page.getByText("Forget visual example", { exact: true }).click();
  await page.getByText("Remember this photo", { exact: true }).click();
  await page.click("#accept");
  await page.getByText("Forget visual example", { exact: true }).waitFor();
  await page.locator("#known").click();
  await page.locator("#album form button").click();
  await page.locator("#settings").click();
  await page.waitForFunction(() =>
    document.querySelector("#memoryStatus").textContent.startsWith("1 saved"),
  );
  await page.click("#tabCamera");
  await page.locator("#photos").uncheck();
  await page.click("#tabAccount");
  await page.getByText("Learning backups", { exact: true }).click();
  for (const id of ["json", "words"]) {
    const download = page.waitForEvent("download");
    await page.locator("#" + id).click();
    const file = await download;
    const contents = (await import("node:fs")).readFileSync(
      await file.path(),
      "utf8",
    );
    assert.ok(contents.includes(id === "json" ? "word:1467640:sense:1" : "猫"));
    assert.ok(!contents.includes("data:image"));
    assert.ok(!contents.includes("vector"));
  }
  await page.locator("#prefs .pageBar button").click();
  await page.locator("#gallery").click();
  assert.equal(await page.locator("#cards img").count(), 0);
  await page.locator("#album form button").click();
  console.log("Gallery, text-only mode and both downloads passed");
  await page.locator("#start").click();
  await page.waitForFunction(
    () => document.querySelector("video").videoWidth > 0,
  );
  await page.locator("#exit").click();
  console.log("offline and camera passed");
  // Simulate upgrading a pre-memory Gallery while offline.
  const bytes = await page.evaluate(async () => {
    localStorage.removeItem("sora.indexed");
    localStorage.removeItem("sora.photos");
    return new Promise((resolve, reject) => {
      const open = indexedDB.open("sora");
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("memory", "readwrite");
        const store = tx.objectStore("memory");
        const key = "picture:word:1467640:sense:1";
        const picture = store.get(key);
        picture.onsuccess = () => {
          delete picture.result.focus;
          store.put(picture.result, key);
        };
        const examples = "visual-examples:siglip2-w8a8-v1";
        const rows = store.get(examples);
        store.delete(examples);
        tx.oncomplete = () => {
          db.close();
          resolve(rows.result[0].vector.byteLength);
        };
        tx.onabort = () => reject(tx.error);
      };
    });
  });
  assert.equal(bytes, 3072);
  await page.reload();
  await page.waitForFunction(
    () => localStorage["sora.indexed"] === "done",
    null,
    { timeout: 90000 },
  );
  assert.match(await page.locator("#memoryStatus").textContent(), /^1 saved/);
  console.log("Offline Gallery migration and 3072-byte embedding passed");
  await page.locator("#gallery").click();
  await page.locator("#listMode").click();
  await page.click("#toggleSearch");
  await page.locator("#search").fill("unknown result");
  assert.equal(await page.locator("#cards article").count(), 0);
  await page.locator("#search").fill("pets");
  assert.equal(await page.locator("#cards article").count(), 1);
  await page.locator("#search").fill("ネコ");
  await page.locator("#cards .hear").click();
  await page.waitForFunction(() => window.playbacks.length === 1);
  await page.locator("#cards strong").click();
  await page.locator("#listen").click();
  await page.waitForFunction(() => window.playbacks.length === 2);
  const examples = page.locator("#sentences button");
  assert.equal(await examples.count(), 3);
  await examples.first().click();
  await page.waitForFunction(() => window.playbacks.length === 3);
  await examples.last().click({ delay: 650 });
  await page.waitForTimeout(400);
  assert.deepEqual(
    await page.evaluate(() =>
      window.playbacks.slice(2).map((a) => Number(a[1].toFixed(2))),
    ),
    [1, 1],
  );
  await page.waitForSelector("#sentences button.speaking .now");
  assert.ok(await page.locator("#sentences ruby").count());
  await page.click("#removePhoto");
  await page.click("#accept");
  await page.waitForSelector("#photoFrame", { state: "detached" });
  assert.equal(await page.locator("#cards article").count(), 1);
  await page.click("#more summary");
  await page.click("#deleteScan");
  await page.click("#cancel");
  await page.locator("#deleteScan").click();
  assert.equal(await page.locator("#cards article").count(), 1);
  await page.click("#accept");
  await page.locator("#deleteScan").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#cards article").count(), 0);
  assert.match(await page.locator("#memoryStatus").textContent(), /^0 saved/);
  await page.reload();
  await page.locator("#gallery").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#listMode").getAttribute("aria-pressed") ===
      "true",
  );
  assert.equal(await page.locator("#cards article").count(), 0);
  const remaining = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("sora");
        open.onsuccess = () => {
          const tx = open.result.transaction("memory"),
            store = tx.objectStore("memory");
          const uid = "word:1467640:sense:1",
            photo = store.get("picture:" + uid),
            state = store.get("sora-learning.json");
          tx.oncomplete = () =>
            resolve([
              !!photo.result,
              JSON.parse(state.result).state[uid].mastery,
            ]);
        };
      }),
  );
  assert.deepEqual(remaining, [false, 0.95]);
  console.log(
    "Pages, Japanese audio, kana search, view preference and confirmed deletion passed",
  );
} catch (e) {
  console.log(
    await browser.contexts()[0].pages()[0].locator("body").innerText(),
  );
  throw e;
} finally {
  await browser.close();
}
