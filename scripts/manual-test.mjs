import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 780 },
    serviceWorkers: process.env.OFFLINE ? "allow" : "block",
    hasTouch: true,
  });
  p.setDefaultTimeout(17000);
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e);
  });
  p.on("console", (e) => {
    if (/Content Security Policy/i.test(e.text())) {
      console.log(e.text().slice(0, 200));
      errors.push(e.text());
    }
  });
  p.on("request", (r) => {
    if (r.url().includes("/api/")) errors.push(r.url());
  });
  const shot = async (file) => {
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/" + file + ".png" });
  };
  const click = (q) => p.click(q);
  await p.goto(process.env.SORA_URL);
  await p.waitForSelector("#choose:enabled");
  await p
    .locator("main input")
    .setInputFiles(process.env.PHOTO || "/tmp/photos/chelsea.png");
  await click("#addRecord");
  await p.fill("#manualWord", "茶々");
  await p.fill("#manualReading", "ちゃちゃ");
  await p.fill("#manualMeaning", "My cat <b>Chacha</b>");
  const box = await p.locator("#manualStage").boundingBox();
  await p.mouse.click(box.x + 0.64 * box.width, box.y + 0.47 * box.height);
  await shot("add");
  await click("#manualSave");
  await p.waitForSelector("#manual", { state: "hidden" });
  assert.equal(await p.textContent("#labels .name"), "茶々");
  await click("#exit");
  await p.waitForSelector("main:not([hidden])");
  await p.reload();
  await p.waitForSelector("#choose:enabled");
  await click("#gallery");
  await p.waitForSelector('#cards article[data-uid^="local:"] img');
  await shot("custom-grid");
  await click('#cards article[data-uid^="local:"] button');
  await p.waitForSelector("#wordCard[open]");
  assert.equal(await p.textContent("#meaning"), "My cat <b>Chacha</b>");
  assert.equal(await p.locator("#meaning b").count(), 0);
  await shot("custom-card");
  await click("#wordCard .sheetHead form button");
  await click("#album .pageBar button");
  await click("#settings");
  await click("#tabAccount");
  await p.getByText("Learning backups", { exact: true }).click();
  await click("#secureBackup");
  await p.fill("#lockPassword", "public test phrase");
  await p.fill("#lockConfirm", "public test phrase");
  const event = p.waitForEvent("download");
  await click("#lockSubmit");
  const dl = await event;
  const encrypted = await readFile(await dl.path(), "utf8");
  assert.equal(JSON.parse(encrypted).format, "yobina-encrypted-backup-v1");
  assert.ok(!encrypted.includes("Chacha") && !encrypted.includes("data:image"));
  await p
    .locator("#importfile")
    .setInputFiles({
      name: "restore.json",
      mimeType: "application/json",
      buffer: Buffer.from(encrypted),
    });
  await p.fill("#lockPassword", "public test phrase");
  await click("#lockSubmit");
  await p.waitForFunction(() =>
    document.querySelector("#sync").textContent.includes("Imported"),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Custom photo, label, reload, Gallery, safe rendering, encrypted download and no API access passed",
  );
} finally {
  await browser.close();
}
