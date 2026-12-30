import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
import { match, search, decode, crops } from "../src/grounding.ts";
import { anchor, merge, flow } from "../src/tracking.ts";
import { update } from "../src/evidence.ts";
import { rank, value } from "../src/decision.ts";
import { expand } from "../src/knowledge.ts";
const kg = JSON.parse(read("public/kg.json")),
  policy = {
    profiles: JSON.parse(read("public/profiles.json")),
    table: new Float32Array(Uint8Array.from(read("public/policy.bin")).buffer),
  };
test("sense projection and compact embeddings", () => {
  const bank = decode(new Int8Array(read("public/text.bin")));
  assert.equal(bank.length, kg.length * 768);
  assert.equal(new Set(kg.map((r) => r.uid)).size, kg.length);
  assert.ok(kg.every((r, i) => r.offset === 768 * i && r.reading && r.meaning));
  assert.ok(Math.abs(search(bank.slice(0, 768), bank)[0] - 1) < 1e-5);
  assert.equal(kg.filter((r) => r.name === "掛ける").length, 2);
  assert.ok(
    expand(
      kg.find((r) => r.name === "苔"),
      kg,
    ).some((l) => l.name === "苔むす"),
  );
});
test("insufficient evidence, action, tied neighbors abstain", () => {
  const s = kg.map((r) => (r.temporal ? 0.99 : 0.1));
  assert.equal(match(s, kg), -1);
  s[0] = 0.2;
  assert.equal(match(s, kg), 0);
  s[1] = 0.195;
  assert.equal(match(s, kg), -1);
});
const hits = kg.map((r, index) => ({
  index,
  score: 0.2,
  context: 0.2,
  x: index * 80,
  y: 50,
  size: 100,
}));
test("tracker requires repeat detections, drops stale tracks", () => {
  let t = merge([], hits.slice(0, 1), 0);
  assert.equal(t[0].age, 1);
  t = merge(t, hits.slice(0, 1), 200);
  assert.equal(t[0].age, 2);
  assert.equal(merge(merge(t, [], 500), [], 600).length, 0);
  const a = Uint8Array.from({ length: 1024 }, (_, i) => (i * i) % 251),
    b = a.slice();
  b.set(a.slice(0, -2), 2);
  assert.deepEqual(flow(a, b, 32, 32, 16, 16), [2, 0]);
  for (const box of crops(400, 720, 0.76))
    assert.ok(box.y + box.size / 2 <= 720);
});
test("three simulated learners and explicit memory update", () => {
  for (const row of kg)
    assert.ok(Number.isFinite(value(row, 1, {}, policy, 5)));
  const items = hits.filter((t) => kg[t.index].kind === "object");
  for (const level of [0, 1, 2]) {
    const initial = rank([...items, ...items], kg, level, {}, policy, 5);
    assert.equal(initial.length, 4);
    assert.equal(new Set(initial.map((t) => t.index)).size, 4);
    console.log(
      level,
      initial.map((t) => kg[t.index].name),
    );
    const row = kg[initial[0].index],
      opened = update(undefined, "open", 5),
      known = update(opened, "known", 5);
    assert.equal(opened.mastery, 0);
    assert.ok(
      value(row, level, {}, policy, 5) >
        value(row, level, { [row.uid]: known }, policy, 5),
    );
    assert.ok(
      !rank(items, kg, level, { [row.uid]: known }, policy, 5).includes(
        initial[0],
      ),
    );
    assert.equal(update(known, "open", 10).last_day, 5);
  }
});
test("the pointer follows the original patch, detaches and reacquires", () => {
  function patch(x, y) {
    const data = new Uint8Array(90 * 80);
    for (let j = -9; j <= 9; j++)
      for (let i = -9; i <= 9; i++)
        data[(j + y) * 90 + x + i] = i > 1 && j < 4 ? 60 : 200;
    return data;
  }
  const blank = new Uint8Array(90 * 80);
  assert.equal(anchor(blank, 90, 80, 30, 40), null);
  const move = anchor(patch(30, 40), 90, 80, 30, 40);
  assert.deepEqual(move(patch(38, 36)), { x: 38, y: 36 });
  assert.equal(move(blank), null);
  assert.deepEqual(move(patch(70, 60)), { x: 70, y: 60 });
});
