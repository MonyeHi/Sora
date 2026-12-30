import test from "node:test";
import assert from "node:assert/strict";
import { update, exportYomu, importYomu, quizChoices, stats } from "../src/learning.ts";
const kg = [
  { uid: "word:1:sense:1", name: "取っ手", reading: "とって", meaning: "handle", kind: "object", level: "N3", phrase: "" },
  { uid: "word:2:sense:1", name: "扉", reading: "とびら", meaning: "door", kind: "object", level: null, phrase: "" },
  { uid: "word:3:sense:1", name: "窓", reading: "まど", meaning: "window", kind: "object", level: null, phrase: "" },
];
test("actions update learning state", () => {
  let m = update(undefined, "seen", 10);
  m = update(m, "seen", 10.5);
  assert.equal(m.encounters, 1);
  m = update(m, "favorite", 11);
  m = update(m, "confirm", 11);
  m = update(m, "quiz-wrong", 11);
  assert.equal(m.favorite, true);
  assert.equal(stats({ [kg[0].uid]: m }).confirmed, 1);
  assert.ok(update(m, "wrong", 11).hiddenUntil > 11);
});
test("yomu-update export/import roundtrip", () => {
  const state = { [kg[0].uid]: update(update(undefined, "open", 10), "favorite", 10) };
  const pack = exportYomu(state, kg, new Date(1700000000000));
  assert.equal(pack.format, "yomu-update");
  assert.equal(pack.rows[0].kind, "learning");
  assert.equal(pack.rows[0].data.lemma, "取っ手");
  assert.equal(pack.rows[0].data.graphMapping.uid, kg[0].uid);
  assert.ok(Object.keys(pack.rows[0].data).every((k) => pack.rows[0].clock[k]));
  const back = {};
  assert.equal(importYomu(back, kg, pack), 1);
  assert.equal(back[kg[0].uid].favorite, true);
  assert.equal(quizChoices(kg[0], kg, () => 0.5).length, 3);
});
