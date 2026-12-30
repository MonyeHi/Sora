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
  assert.equal(await page.locator("#remember").isChecked(), false);
  await page.locator("#remember").check();
  await page.locator("#scan").selectOption("focus");
  await page.locator("#scan").selectOption("auto");
  await page.locator("#prefs form button").click();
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
  await page.locator("#photoPanel img").first().waitFor();
  await page.locator("#photoPanel .composition").waitFor();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Remember this photo", { exact: true }).click();
  await page.getByText("Forget visual example", { exact: true }).waitFor();
  await page.locator("#known").click();
  await page.locator("#album form button").click();
  await page.locator("#settings").click();
  await page.waitForFunction(() =>
    document.querySelector("#memoryStatus").textContent.startsWith("1 saved"),
  );
  await page.locator("#photos").uncheck();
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
  await page.locator("#prefs form button").click();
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
} catch (e) {
  console.log(
    await browser.contexts()[0].pages()[0].locator("body").innerText(),
  );
  throw e;
} finally {
  await browser.close();
}
