import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readdirSync } from "node:fs";
assert.ok(
  !readdirSync("dist", { recursive: true }).some((path) =>
    /\bocr[.-]/.test(path),
  ),
);
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const p = await b.newPage({
    viewport: { width: 320, height: 568 },
    serviceWorkers: "block",
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const loc = (s) => p.locator(s),
    tap = (s) => p.click(s);
  const shot = async (n) => {
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/" + n + ".png" });
  };
  p.setDefaultTimeout(15000);
  await p.goto(process.env.SORA_URL || "http://localhost:4209/");
  await p.waitForSelector("#start:enabled", { timeout: 90000 });
  assert.equal(await loc("#readText,#ocr,#cloud").count(), 0);
  await p.keyboard.press("Tab");
  assert.notEqual(
    await p.evaluate(
      () => getComputedStyle(document.activeElement).outlineStyle,
    ),
    "none",
  );
  assert.equal(await loc("#install").getAttribute("data-state"), "unavailable");
  await p.waitForSelector("#daylight[data-lit]", {state:"attached"});
  assert.equal(
    await loc("#daylight").evaluate((e) => e.getAnimations().length),
    0,
  );
  await tap("#settings");
  for (const width of [320, 390]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await shot("prefs" + width);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await p.setViewportSize({ width: 320, height: 568 });
  await p.emulateMedia({ colorScheme: "dark" });
  await tap("#tabAccount");
  await p.getByText("GitHub & Yomu", { exact: true }).click();
  assert.ok(
    await loc("#pull").evaluate(
      (e) => getComputedStyle(e).color !== getComputedStyle(e).backgroundColor,
    ),
  );
  await tap("#prefs .pageBar button");
  await tap("#gallery");
  await shot("first");
  await p.waitForSelector("#album .galleryActions");
  const picker = p.waitForEvent("filechooser");
  await tap("#album .galleryActions button:last-child");
  await (await picker).setFiles(process.env.PHOTO || "art/rockies.webp");
  await tap("#addRecord");
  const name = "ABCDEFGHIJKLMNOPQRSTUVWXYZ12345678901234";
  await p.fill("#manualWord", name);
  await p.fill("#manualReading", "あ".repeat(60));
  await tap("#manualSave");
  await p.waitForSelector("#labels .name");
  await tap("#exit");
  await tap("#gallery");
  await p.waitForSelector(".galleryPin");
  assert.ok(
    await loc("#cards .bubbleOverlay").evaluate(
      (e) => e.offsetWidth <= e.parentElement.clientWidth - 15,
    ),
  );
  await shot("long-grid");
  await tap("#toggleSearch");
  await p.goBack();
  await loc("#search").waitFor({ state: "hidden" });
  assert.ok(await loc("#album").isVisible());
  await tap("#selectMode");
  await p.keyboard.press("Escape");
  assert.ok(await loc("#album").isVisible());
  assert.ok(await loc("#selectionBar").isHidden());
  await tap("#cards article button");
  await loc("#removePhoto").waitFor();
  assert.ok(
    (await loc("#wordCard").ariaSnapshot()).split("\n")[0].includes(name),
  );
  const eye = await loc("#photoFrame .labelToggle").boundingBox(),
    remove = await loc("#removePhoto").boundingBox();
  assert.ok(eye.x + eye.width <= remove.x);
  await shot("long-detail");
  await tap("#wordCard .sheetHead form button");
  assert.deepEqual(errors, []);
  console.log(
    "Focus, installation state, flat Settings, Gallery import, navigation, long labels and controls passed",
  );
} finally {
  await b.close();
}
