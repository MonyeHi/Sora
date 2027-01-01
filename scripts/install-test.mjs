import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launchPersistentContext("", {
  viewport: { width: 360, height: 740 },
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  await page.goto(process.env.SORA_URL || "http://localhost:4181/Sora/");
  await page.locator("#installApp").waitFor({ timeout: 120000 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const { errors } = await cdp.send("Page.getAppManifest");
  assert.deepEqual(errors, []);
  const { installabilityErrors } = await cdp.send(
    "Page.getInstallabilityErrors",
  );
  assert.deepEqual(installabilityErrors, []);
  await page.waitForSelector('#install[data-state="ready"]', {timeout:120000});
  await page.context().setOffline(true);
  await page.reload();
  await page.locator("#installApp").waitFor();
  const sizes = await page.evaluate(async () => {
    const manifest = await (
      await fetch(document.querySelector("link[rel=manifest]").href)
    ).json();
    if (manifest.display !== "standalone") throw Error("not standalone");
    return Promise.all(
      manifest.icons.map(async (icon) => {
        const image = new Image();
        image.src = icon.src;
        await image.decode();
        return image.naturalWidth;
      }),
    );
  });
  assert.ok(sizes.includes(192) && sizes.includes(512));
  console.log(
    "Chromium manifest, installability, offline launch and icons passed",
  );
} finally {
  await browser.close();
}
