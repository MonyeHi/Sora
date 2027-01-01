import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createReadStream, readFileSync } from "node:fs";
const sw = readFileSync("dist/sw.js", "utf8");
const parts = JSON.parse(sw.match(/const parts=(.*)/)[1]);
const url = ([hash]) => "/assets/" + hash + ".bin";
const [first, second, third] = parts["image.onnx.0"].map(url);
const extras = parts["kitten.onnx"].map(url);
const counts = new Map();
const server = createServer(({ url: path }, res) => {
  if (path === "/") return res.end("test");
  if (path === "/sw.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(sw);
  }
  if (path.includes("..") || path === "/favicon.ico") {
    res.writeHead(404);
    return res.end();
  }
  counts.set(path, (counts.get(path) ?? 0) + 1);
  if (counts.get(path) === 1) {
    if (path === second) {
      res.writeHead(503);
      return res.end();
    }
    if (path === third) return res.end("corrupted");
  }
  createReadStream("dist" + path).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  // Simulate a tab closing after saving the first piece of an unfinished model.
  await page.evaluate(async (first) => {
    const cache = await caches.open("yobina-parts-" + location.href);
    await cache.add(first);
    window.done = false;
    navigator.serviceWorker.onmessage = ({ data }) => {
      if (data.type === "yobina-extras" && data.pct === 100) window.done = true;
    };
    await navigator.serviceWorker.register("/sw.js");
  }, first);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
    timeout: 90000,
  });
  assert.equal(counts.get(first), 1);
  assert.equal(counts.get(second), 2);
  assert.equal(counts.get(third), 2);
  assert.ok(extras.every((p) => !counts.has(p)));
  console.log(
    "Resumed staged piece, recovered from 503 and corruption, activated before voices",
  );
  await page.evaluate(() =>
    navigator.serviceWorker.controller.postMessage("prepare-extras"),
  );
  await page.waitForFunction(() => window.done, null, { timeout: 60000 });
  assert.ok(extras.every((p) => counts.get(p) === 1));
  await page.context().setOffline(true);
  assert.ok(
    await page.evaluate(
      async () =>
        (await fetch("kitten.onnx")).ok && (await fetch("image.onnx.0")).ok,
    ),
  );
  console.log("Voice and camera available offline");
} finally {
  await browser.close();
  server.close();
}
