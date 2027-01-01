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
    localStorage["sora.speed"] = "1";
    Object.defineProperty(window.speechSynthesis, "getVoices", {
      value: () => [],
    });
    window.requests = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (data, ...args) {
      if (typeof data.text === "string") window.requests.push(data.text);
      return post.call(this, data, ...args);
    };
    const orig = AudioBufferSourceNode.prototype.start;
    window.clips = [];
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.context = this.context;
      window.clips.push(this.buffer.duration);
      return orig.apply(this, a);
    };
  });
  await p.goto(process.env.SORA_URL);
  await p.locator("#installApp").waitFor({ timeout: 120000 });
  await p.context().setOffline(true);
  await p.reload();
  await p.click("#settings");
  if (await p.locator("#voiceReady").count())
    throw Error("Unexpected voice status");
  console.time("play");
  await p.click("#previewVoice");
  await p.waitForFunction(() => window.clips.length > 0, null, {
    timeout: 25000,
  });
  console.timeEnd("play");
  console.log("English duration", await p.evaluate(() => window.clips[0]));
  await p.waitForTimeout(500);
  await p.click("#previewVoice");
  await p.waitForFunction(
    () =>
      window.context.state === "suspended" &&
      document.querySelector("#previewVoice").dataset.state === "paused",
  );
  const at = await p.evaluate(() => window.context.currentTime);
  await p.waitForTimeout(300);
  if (at !== (await p.evaluate(() => window.context.currentTime)))
    throw Error("preview advanced during pause");
  await p.click("#previewVoice");
  await p.waitForFunction(
    () =>
      window.context.state === "running" &&
      document.querySelector("#previewVoice").dataset.state === "playing",
  );
  await p.waitForSelector("#previewVoice[data-state=idle]");
  if ((await p.evaluate(() => window.clips.length)) !== 1)
    throw Error("resumed from beginning");
  console.time("replay");
  await p.click("#previewVoice");
  await p.waitForFunction(() => window.clips.length === 2);
  console.timeEnd("replay");
  const requests = await p.evaluate(() => window.requests);
  if (
    requests.length !== 1 ||
    requests[0] !== "Welcome to Yobina, your world of English."
  )
    throw Error(JSON.stringify(requests));
  await p.selectOption("#study", "ja");
  await p.click("#previewVoice");
  await p.waitForFunction(() => window.clips.length === 3);
  console.log("Both offline previews played");
} finally {
  await b.close();
}
