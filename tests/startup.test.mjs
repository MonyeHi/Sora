import test from "node:test";
import assert from "node:assert/strict";
import { startup } from "../src/startup.ts";

// A controllable update promise and clock isolate the gate from model speed.
function launch(t, online = true) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let time = 0,
    reloads = 0,
    checks = 0;
  const pending = Promise.withResolvers();
  const sw = new EventTarget();
  sw.controller = { postMessage() {} };
  sw.ready = Promise.resolve({
    active: sw.controller,
    update() {
      checks++;
      return pending.promise;
    },
  });
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id))
      elements.set(id, {
        dataset: {},
        hidden: false,
        querySelector: element,
        prepend() {},
        removeAttribute() {},
      });
    return elements.get(id);
  };
  let complete = false;
  const globals = {
    performance: { now: () => time },
    navigator: { serviceWorker: sw, onLine: online },
    document: {
      body: {
        classList: {
          remove() {
            complete = true;
          },
        },
      },
      querySelectorAll: () => [],
      querySelector: element,
      getElementById: element,
    },
    matchMedia: () => ({ matches: true }),
    window: new EventTarget(),
    location: {
      reload() {
        reloads++;
      },
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() =>
      original
        ? Object.defineProperty(globalThis, name, original)
        : delete globalThis[name],
    );
  }
  const boot = startup(() => {});
  return {
    boot,
    checks: () => checks,
    reloads: () => reloads,
    complete: () => complete,
    advance(ms) {
      time += ms;
      t.mock.timers.tick(ms);
    },
    activate() {
      sw.controller = { postMessage() {} };
      sw.dispatchEvent(new Event("controllerchange"));
      pending.resolve();
    },
  };
}
test("a ready model waits at most two seconds for a cached launch check", async (t) => {
  const s = launch(t);
  await s.boot.installation;
  assert.equal(s.checks(), 1);
  s.boot.stage(100);
  s.advance(1999);
  assert.equal(s.complete(), false);
  s.advance(1);
  assert.equal(s.complete(), true);
  s.activate();
  assert.equal(s.reloads(), 0);
});
test("a late activation cannot interrupt even a slow model", async (t) => {
  const s = launch(t);
  await s.boot.installation;
  s.advance(2400);
  s.activate();
  assert.equal(s.complete(), false);
  s.boot.stage(100);
  assert.equal(s.complete(), true);
  assert.equal(s.reloads(), 0);
});
test("a fast activation upgrades before Home is used", async (t) => {
  const s = launch(t);
  await s.boot.installation;
  s.advance(300);
  s.activate();
  s.boot.stage(100);
  assert.equal(s.complete(), false);
  assert.equal(s.reloads(), 1);
});
test("an offline cached launch goes straight to recognition", async (t) => {
  const s = launch(t, false);
  await s.boot.installation;
  s.boot.stage(100);
  assert.equal(s.complete(), true);
  assert.equal(s.checks(), 0);
});

test("touching Home prevents a pending update from reloading it", async (t) => {
  const s = launch(t);
  await s.boot.installation;
  window.dispatchEvent(new Event("pointerdown"));
  s.activate();
  assert.equal(s.reloads(), 0);
});
