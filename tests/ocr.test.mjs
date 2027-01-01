import test from "node:test";
import assert from "node:assert/strict";
import { regions, decodeLine, languageOf } from "../src/ocr.ts";
test("Blank CTC labels separate repeated symbols, including multi-code-point glyphs", () => {
  const dict = ["", "猫", "🇯🇵", " "];
  const data = Float32Array.from(
    [1, 1, 0, 1, 3, 2].flatMap((k) => dict.map((_, j) => (k === j ? 1 : 0))),
  );
  assert.deepEqual(decodeLine(data, dict), { text: "猫猫 🇯🇵", score: 1 });
  assert.equal(decodeLine(new Float32Array(4), dict).score, 0);
});
test("Separate tilted regions and ignore isolated noise", () => {
  const data = new Float32Array(80 * 60);
  assert.deepEqual(regions(data, 80, 60), []);
  data[3] = 1;
  for (let x = 8; x < 68; x++)
    for (let y = 0; y < 7; y++) {
      data[80 * (6 + Math.floor(x / 6) + y) + x] = 0.9;
      data[80 * (39 + y) + x] = 0.95;
    }
  const lines = regions(data, 80, 60);
  assert.equal(lines.length, 2);
  assert.ok(lines[0].angle > 0.1 && lines[0].angle < 0.2);
  assert.ok(lines[0].y < lines[1].y);
});
test("Reading language is independent of the UI when script is unambiguous", () => {
  assert.equal(languageOf("愚园路", false, "en"), "zh");
  assert.equal(languageOf("ポイ捨て禁止", true, "zh"), "ja");
  assert.equal(languageOf("NO LITTER", false, "ja"), "en");
  assert.equal(languageOf("禁止", false, "en"), "ja");
});
