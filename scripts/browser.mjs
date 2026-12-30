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
  const start = Date.now();
  await page.goto("http://localhost:4181/Sora/");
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
  await page.locator("#scan").selectOption("focus");
  await page.locator("#scan").selectOption("auto");
  await page.locator("#prefs form button").click();
  const started = Date.now();
  await page.locator("main input").setInputFiles("/tmp/photos/chelsea.png");
  await page.locator("#labels button").first().waitFor({ timeout: 90000 });
  console.log("First label", Date.now() - started);
  console.log(await page.locator("body").innerText());
  assert.match(await page.locator("#labels").innerText(), /猫/);
  await page.locator("#labels button").first().click({ delay: 700 });
  assert.match(await page.locator("#labels").innerText(), /★/);
  await page.locator("#labels button").first().click();
  await page.locator("#known").click();
  assert.equal(await page.locator("#labels").innerText(), "");
  await page.locator("#stop").click();
  await page.locator("#start").click();
  await page.waitForFunction(
    () => document.querySelector("video").videoWidth > 0,
  );
  await page.locator("#stop").click();
  console.log("offline and camera passed");
} catch (e) {
  console.log(
    await browser.contexts()[0].pages()[0].locator("body").innerText(),
  );
  throw e;
} finally {
  await browser.close();
}
