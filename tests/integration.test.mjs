import assert from "node:assert/strict";
import test from "node:test";
import { pullArchive } from "../src/github.ts";
import { importYomu, update, exportYomu } from "../src/learning.ts";
import { schedule } from "../src/grounding.ts";
const kg = [
  {
    uid: "word:1:sense:1",
    name: "猫",
    reading: "ねこ",
    meaning: "cat",
    kind: "object",
  },
];
test("pinned read-only Yomu import skips tombstones and unrelated files", async () => {
  const calls = [];
  const packet = await pullArchive(
    "owner/yomu-data",
    "example",
    async (url, opts) => {
      calls.push(url);
      assert.equal(opts.cache, "no-store");
      assert.equal(opts.redirect, "error");
      assert.equal(opts.method, undefined);
      const row = {
        kind: "learning",
        clock: { status: "100" },
        data: { graphMapping: { uid: kg[0].uid }, status: "known" },
      };
      return new Response(
        url.includes("commits")
          ? JSON.stringify({ sha: "a".repeat(40) })
          : url.includes("index.json")
            ? JSON.stringify({
                format: "yomu-archive",
                version: 1,
                parts: [
                  "archive/v1/learning/0.jsonl",
                  "archive/v1/other/1.jsonl",
                  "https://example.org",
                ],
              })
            : JSON.stringify(row) +
              "\n" +
              JSON.stringify({ ...row, deleted: "200" }),
      );
    },
  );
  assert.equal(calls.length, 3);
  assert.ok(calls.slice(1).every((x) => x.endsWith("?ref=" + "a".repeat(40))));
  const state = {};
  assert.equal(importYomu(state, kg, packet), 1);
  assert.ok(state[kg[0].uid].last_day > 10000);
  assert.equal(state[kg[0].uid].mastery, 0.95);
  await assert.rejects(pullArchive("foo/bar/evil", "example"));
});
test("unmatched senses and dwell do not confer knowledge", () => {
  const m = update(undefined, "study", 10);
  assert.equal(m.mastery, 0);
  const packet = exportYomu({ [kg[0].uid]: m }, kg);
  assert.match(packet.rows[0].data.notes, /studied=1/);
  packet.rows[0].data.graphMapping.uid = "word:1:sense:3";
  assert.equal(importYomu({}, kg, packet), 0);
});
test("bounded crop work on portrait and landscape", () => {
  for (const [w, h] of [
    [430, 768],
    [768, 430],
  ])
    for (let p = 0; p < 36; p++) {
      const regions = schedule(w, h, p, false);
      assert.equal(regions.length, p < 2 ? 1 : 2);
      assert.equal(schedule(w, h, p, true).length, 1);
    }
});
test("dismissal and visual confirmation do not imply knowledge", () => {
  const m = update(update(undefined, "dismiss", 10), "confirm", 10);
  assert.equal(m.dismissed, 1);
  assert.equal(m.confidence, 0);
  assert.equal(m.mastery, 0);
});
