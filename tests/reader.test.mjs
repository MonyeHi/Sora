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
    for (const [ja, en, , parts] of lines) {
      assert.ok(ja && en && parts.length);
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
