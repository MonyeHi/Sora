import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => console.error(e.message));
  let visits = 0;
  await p.route("**/api/account/*", (route) => {
    const req = route.request(),
      op = req.url().split("/").pop();
    let json = {};
    visits++;
    if (op === "session")
      json = {
        authenticated: true,
        id: "one",
        email: "case@example.org",
        available: true,
        verifiedUntil: Date.now() + 600000,
      };
    if (op === "sync") {
      assert.equal(req.postDataJSON().owner, "one");
      json = {
        state: {
          "word:1467640:sense:1": {
            mastery: 0,
            confidence: 0,
            encounters: 1,
            last_day: 1,
            half_life: 14,
            langScans: { ja: [1] },
          },
        },
        version: "1",
      };
    }
    return route.fulfill({ json });
  });
  await p.goto(process.env.SORA_URL);
  await p.click("#settings");
  await p.click("#tabAccount");
  await p.click("#guestAuth summary");
  await p.fill("#loginEmail", "case@example.org");
  await p.fill("#loginPass", "example password");
  assert.equal(visits, 0);
  await p.click("#passwordLogin button");
  await p.waitForSelector("#newPass");
  await p.fill("#newPass", "example password");
  await p.fill("#repeatPass", "nonmatching password");
  await p.click("#passwordSet button");
  await p.getByText("Passwords do not match.").waitFor();
  assert.equal(visits, 2);
  await p.click("#syncHistory");
  await p.click("#accept");
  await p.getByText("History synced.").waitFor();
  await p.click("#memberAuth details:last-child summary");
  await p.getByText("Billing is not available yet.").waitFor();
  assert.equal(await p.isVisible("#checkout"), false);
  assert.ok(
    await p
      .locator("#cloudSettings")
      .evaluate((n) => n.scrollWidth <= n.clientWidth),
  );
  console.log(
    "Guest isolation, account forms, confirmed sync and disabled billing passed",
  );
} finally {
  await browser.close();
}
