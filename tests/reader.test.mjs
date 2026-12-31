import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { semanticSearch } from "../src/search.ts";
const read = (name) => JSON.parse(readFileSync("public/" + name + ".json"));
const kg = read("kg"),
  usage = read("examples"),
  related = read("related");
test("Every example includes a translation and complete offline speech", () => {
  const packs = ["japanese", "sentences"].map((name) => [
    read(name),
    statSync("public/" + name + ".bin").size,
  ]);
  for (const r of kg) {
    const lines = usage[r.uid].examples;
    assert.ok(lines.length === 2 || lines.length === 3);
    for (const [ja, en, zh, parts] of lines) {
      assert.ok(ja && en && zh && parts.length);
      for (const token of parts) {
        const [map, size] = packs[token === r.reading ? 0 : 1];
        const [offset, len] = map[token];
        assert.ok(offset >= 0 && len > 0 && offset + len <= size);
      }
    }
  }
});
test("Gallery uses kana, translated categories and semantic neighbors", () => {
  const search = semanticSearch(kg, usage, related);
  for (const [query, name] of [
    ["ネコ", "猫"],
    ["宠物", "猫"],
    ["pets", "犬"],
    ["饮料", "水"],
    ["眼镜", "眼鏡"],
  ])
    assert.ok(search(query).has(kg.find((r) => r.name === name).uid));
  assert.equal(search("zzqqzz").size, 0);
  assert.equal(related.length, kg.length);
  const i = related.findIndex((row) => row.length);
  assert.ok(search(kg[i].name).has(kg[related[i][0]].uid));
});
import { stretch } from "../src/tempo.ts";
test("Half tempo doubles duration without transposing a voice-frequency tone", () => {
  const source = Float32Array.from({ length: 24000 }, (_, i) =>
    Math.sin((2 * Math.PI * i * 220) / 24000),
  );
  const output = stretch(source, 24000, 0.5);
  assert.equal(output.length, 48000);
  const crossings = output.filter((v, i) => v > 0 && output[i - 1] <= 0).length;
  assert.ok(Math.abs(crossings / 2 - 220) < 3);
});
test("English labels preserve every recognition offset and have no broken glossary fragments", () => {
  assert.equal(kg.length, 5000);
  for (const [index, r] of kg.entries()) {
    assert.equal(r.offset, index * 768);
    assert.ok(
      r.english && r.english.length <= 36 && !/[一-鿿()]|  /.test(r.english),
      r.name,
    );
    if (r.englishRank)
      assert.ok(Number.isInteger(r.englishRank) && r.englishRank > 0);
  }
  for (const [name, en] of [
    ["一匹", "small animal"],
    ["豆汁", "soybean paste"],
    ["書房", "study room"],
    ["猫", "cat"],
    ["犬", "dog"],
  ]) {
    const r = kg.find((x) => x.name === name);
    assert.equal(r.english, en);
    assert.equal(semanticSearch(kg, usage, related)(en).get(r.uid), 4);
  }
});
