import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, createReadStream, existsSync } from "node:fs";
const worker = readFileSync("dist/sw.js", "utf8");
const hashes = JSON.parse(worker.match(/const assets=(.*)/)[1]);
const assets = Object.keys(hashes);
let version = 0,
  blocked = 0;
const server = createServer(({ url }, res) => {
  const path = url.slice("/Sora/".length);
  res.setHeader("Cache-Control", "no-store");
  if (!path) {
    res.setHeader("Content-Type", "text/html");
    return res.end("<title>Upgrade test</title>");
  }
  if (path === "sw.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(
      worker.replace(/sora-app-[a-f0-9]{16}/, "sora-app-test-" + version),
    );
  }
  if (version === 2 || (version && assets.includes(path))) {
    blocked++;
    res.writeHead(503);
    return res.end();
  }
  if (
    !url.startsWith("/Sora/") ||
    path.includes("..") ||
    !existsSync("dist/" + path)
  ) {
    res.writeHead(404);
    return res.end();
  }
  createReadStream("dist/" + path).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/Sora/");
  assert.ok(assets.some((a) => a.startsWith("image.onnx.")));
  await page.evaluate(async (paths) => {
    window.progress = [];
    navigator.serviceWorker.addEventListener("message", (e) =>
      window.progress.push(e.data),
    );
    const old = await caches.open("sora-app-legacy");
    await old.addAll(paths);
  }, assets);
  for (version = 1; version <= 2; version++) {
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.register("sw.js");
      await registration.update();
    });
    await page.waitForFunction(
      async (version) => {
        const keys = await caches.keys();
        return (
          keys.includes("sora-app-test-" + version) &&
          keys.filter((k) => k.startsWith("sora-app-")).length === 1 &&
          !!navigator.serviceWorker.controller
        );
      },
      version,
      { timeout: 60000 },
    );
    assert.equal(blocked, 0);
    await page.waitForFunction(
      () => window.progress.at(-1)?.pct === 100,
      null,
      { timeout: 5000 },
    );
    const progress = await page.evaluate(() => window.progress.splice(0));
    assert.equal(progress.at(-1).pct, 100);
    assert.equal(progress.at(-1).update, version === 2);
    if (version === 2) assert.equal(progress.at(-1).total, 0);
    const keys = await page.evaluate(() => caches.keys());
    assert.equal(
      keys.filter((k) => k.startsWith("sora-model-")).length,
      assets.length,
    );
    console.log("Version", version, "installed without model or WASM requests");
  }
  await page.context().setOffline(true);
  await page.evaluate(async (expected) => {
    for (const [path, hash] of Object.entries(expected)) {
      const response = await fetch(path);
      if (!response.ok) throw Error("Missing " + path);
      const digest = await crypto.subtle.digest(
        "SHA-256",
        await response.arrayBuffer(),
      );
      const actual = Array.from(new Uint8Array(digest), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      if (actual !== hash)
        throw Error("Incorrect offline contents for " + path);
    }
  }, hashes);
  console.log("Offline assets verified");
} finally {
  await browser.close();
  server.close();
}
