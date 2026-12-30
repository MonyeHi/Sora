import { readFileSync as read } from "node:fs";
import { expand } from "../src/knowledge.ts";
import { rank } from "../src/decision.ts";
const kg = JSON.parse(read("public/kg.json")),
  policy = {
    profiles: JSON.parse(read("public/profiles.json")),
    table: new Float32Array(Uint8Array.from(read("public/policy.bin")).buffer),
  };
const data = JSON.parse(read("/tmp/heldout.json"));
console.log(
  "images",
  data.length,
  "with mapped labels",
  data.filter((d) => d.truth.length).length,
);
for (const mode of ["A", "B", "C", "D0", "D1", "D2"]) {
  let hits = 0,
    total = 0,
    extras = 0,
    fit = 0,
    overlap = 0;
  const seen = new Set();
  for (const { truth, scores } of data) {
    const order = kg
      .map((_, i) => i)
      .filter(
        (i) =>
          !kg[i].temporal &&
          kg[i].kind !== "spatial" &&
          (mode !== "A" || kg[i].kind === "object"),
      )
      .sort((a, b) => scores[b] - scores[a]);
    const [first, second] = order;
    const r = kg[first];
    if (
      scores[first] < r.threshold ||
      scores[first] - scores[second] < r.margin
    )
      continue;
    const level = Number(mode[1] ?? 1);
    const track = {
      index: first,
      score: scores[first],
      context: scores[first],
      size: 1,
      x: 0,
      y: 0,
    };
    if (mode.startsWith("D") && !rank([track], kg, level, {}, policy, 0).length)
      continue;
    total++;
    hits += Number(truth.includes(r.name));
    seen.add(r.uid);
    if (r.level && Math.abs(Number(r.level[1]) - (5 - level * 2)) <= 1) fit++;
    if (mode === "A" || mode === "B") continue;
    const choices = expand(r, kg)
      .filter((l) => l.detail && !l.detail.temporal)
      .map((l, i) => ({ ...track, index: kg.indexOf(l.detail), x: i * 2 }));
    const selected =
      mode === "C"
        ? choices
        : rank(choices, kg, level, {}, policy, 0).slice(0, 2);
    extras += selected.length;
    overlap += selected.filter((x) => truth.includes(kg[x.index].name)).length;
  }
  console.log(mode, { total, hits, distinct: seen.size, fit, extras, overlap });
}
