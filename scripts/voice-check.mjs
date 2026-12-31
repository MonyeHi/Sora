import { chromium } from "playwright-core";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 780 },
    colorScheme: "dark",
  });
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 250));
  });
  await p.addInitScript(() => {
    localStorage["sora.lang"] = "en";
    localStorage["sora.speed"] = "0.8";
    Object.defineProperty(window.speechSynthesis, "getVoices", {
      value: () => [],
    });
    const orig = AudioBufferSourceNode.prototype.start;
    window.clips = [];
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.clips.push(this.buffer.duration);
      return orig.apply(this, a);
    };
  });
  await p.goto(process.env.SORA_URL);
  await p.locator("#installApp").waitFor({ timeout: 120000 });
  await p.context().setOffline(true);
  await p.reload();
  await p.click("#settings");
  console.time("warm");
  console.log(
    await p.evaluate(() => [
      crossOriginIsolated,
      document.querySelector("#voiceReady").textContent,
      document.querySelector("#study").value,
    ]),
  );
  await p.waitForFunction(
    () =>
      /ready|could not|connect/i.test(
        document.querySelector("#voiceReady").textContent,
      ),
    null,
    { timeout: 30000 },
  );
  console.timeEnd("warm");
  console.log(await p.locator("#voiceReady").innerText());
  console.time("play");
  await p.click("#previewVoice");
  await p.waitForFunction(() => window.clips.length > 0, null, {
    timeout: 25000,
  });
  console.timeEnd("play");
  await p.waitForFunction(() => window.clips.length === 3);
  console.log(await p.evaluate(() => window.clips));
  await p.selectOption("#study", "ja");
  if (await p.locator("#voiceReady").textContent())
    throw Error("stale preload");
  await p.click("#previewVoice");
  await p.waitForFunction(() => window.clips.length === 4);
  console.log("Both offline previews played");
} finally {
  await b.close();
}
