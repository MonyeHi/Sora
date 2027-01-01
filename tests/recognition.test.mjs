import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { vocabulary } from "../src/recognition.ts";
import { locate, region, tensor } from "../src/detector.ts";
const kg = JSON.parse(readFileSync("public/kg.json"));
const index = (name) => kg.findIndex((r) => r.name === name);
const { tier, parent, recognize } = vocabulary(kg);
const scores = (values) => {
  const s = kg.map(() => 0);
  for (const [k, v] of Object.entries(values)) {
    assert.ok(index(k) >= 0);
    s[index(k)] = v;
  }
  return s;
};
const v = Float32Array.of(1, 0);
test("uncertain bag types give one grounded parent, clear types can win", () => {
  assert.equal(parent[index("トートバッグ")], index("鞄"));
  assert.equal(tier[index("鞄")], "core");
  assert.equal(tier[index("トートバッグ")], "extended");
  assert.equal(tier[index("撮る")], "knowledge");
  assert.equal(tier[index("浮浪者")], "knowledge");
  assert.equal(tier[index("軟禁")], "knowledge");
  const broad = recognize(
    scores({ トートバッグ: 0.16, ハンドバッグ: 0.158, 鞄: 0.153, 撮る: 1 }),
    v,
    [],
  );
  assert.equal(broad.index, index("鞄"));
  assert.equal(broad.choices.length, 1);
  assert.equal(
    recognize(scores({ トートバッグ: 0.21, 鞄: 0.13 }), v, []).index,
    index("トートバッグ"),
  );
});
test("detector and private examples require supporting image evidence", () => {
  const example = { uid: kg[0].uid, vector: v };
  const tie = scores({ 猫: 0.15, キャッツアイ: 0.155, 犬: 0.14, 傘: 0.13 });
  assert.equal(recognize(tie, v, []).index, -1);
  assert.equal(recognize(tie, v, []).choices.length, 3);
  assert.equal(
    recognize(tie, v, [], { label: 15, confidence: 0.72 }).index,
    index("猫"),
  );
  assert.equal(recognize(tie, v, [example]).index, index("猫"));
  assert.equal(
    recognize(tie, v, [example, { uid: kg[1].uid, vector: v }]).index,
    -1,
  );
  assert.equal(
    recognize(scores({ 猫: 0.04 }), v, [example], {
      label: 15,
      confidence: 0.99,
    }).index,
    -1,
  );
});
test("letterbox coordinates, focus and clipped crops", () => {
  const outputs = [];
  for (const side of [52, 26, 13]) {
    const classes = new Float32Array(side * side * 80);
    if (side === 52) classes[(26 * side + 26) * 80 + 24] = 0.85;
    outputs.push(
      { dims: [1, side * side, 80], data: classes },
      { dims: [1, side * side, 32], data: new Float32Array(side * side * 32) },
    );
  }
  assert.equal(locate(outputs, 208, 416, { x: 104, y: 208 }).label, 24);
  assert.equal(locate(outputs, 208, 416, { x: 20, y: 50 }), undefined);
  assert.deepEqual(region(400, 600, { x: 397, y: 3 }, 200), {
    x: 300,
    y: 100,
    size: 200,
  });
  const pixels = tensor(new Uint8ClampedArray(416 * 416 * 4));
  assert.ok(Math.abs(pixels[0] + 103.53 / 57.375) < 1e-6);
});
test("two views can agree on an everyday word and abstain on a disputed tap", () => {
  const { pair } = vocabulary(kg);
  const cup = { label: 41, confidence: 0.65 };
  const a = recognize(scores({ カップ: 0.16 }), v, [], cup);
  const b = recognize(scores({ カップ: 0.11, コーヒーマグ: 0.17 }), v, [], cup);
  assert.equal(pair(a, b, true).index, index("カップ"));
  const disputed = recognize(scores({ 猫: 0.15, カップ: 0.04 }), v, [], cup);
  assert.equal(pair(disputed, disputed, true).index, -1);
  assert.equal(pair(disputed, disputed, false).index, index("猫"));
});
test("private examples need two matching views and never create an automatic label", () => {
  const { pair } = vocabulary(kg);
  const e = { uid: "local:" + crypto.randomUUID(), vector: v };
  const a = recognize(scores({ 猫: 0.04 }), v, [e]);
  const b = recognize(scores({ 猫: 0.04 }), v, []);
  assert.equal(pair(a, b, true).own, "");
  assert.equal(pair(a, a, true).own, e.uid);
  assert.equal(pair(a, a, true).index, -1);
});
