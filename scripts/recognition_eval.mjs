import { readSync, readFileSync } from "node:fs";
import { vocabulary } from "../src/recognition.ts";
import { locate, region } from "../src/detector.ts";
import { decode, search, match } from "../src/grounding.ts";
const kg = JSON.parse(readFileSync("public/kg.json"));
const { recognize, parent, pair } = vocabulary(kg);
const bank = decode(new Int8Array(readFileSync("public/text.bin")));
function read(n) {
  const buf = Buffer.alloc(n);
  for (let i = 0; i < n;) {
    const k = readSync(0, buf, i, n - i, null);
    if (!k) throw Error("Missing data");
    i += k;
  }
  return buf;
}
const stats = {};
const count = Number(process.argv[2]);
for (let i = 0; i < count; i++) {
  let line = "";
  while (!line.endsWith("\n")) line += read(1).toString("latin1");
  const [target, mode, w, h, x, y] = JSON.parse(line);
  const outputs = [];
  for (const channels of [80, 32])
    for (const side of [52, 26, 13]) {
      const n = side * side;
      outputs.push({
        dims: [1, n, channels],
        data: new Float32Array(read(n * channels * 4).buffer),
      });
    }
  const d = locate(outputs, w, h, { x, y });
  const crops = (
    d ? [1.25, 1.05] : mode === "tap" ? [0.56, 0.42] : [0.88, 0.76]
  ).map((s) => region(w, h, d ?? { x, y }, s * (d?.size ?? Math.min(w, h))));
  const baseline = [0.88, 0.76].map((s) =>
    region(w, h, { x: w / 2, y: h / 2 }, s * Math.min(w, h)),
  );
  const boxes = mode === "tap" ? crops : [...crops, ...baseline];
  console.log(JSON.stringify(boxes));
  const vectors = boxes.map(() => new Float32Array(read(768 * 4).buffer));
  const decisions = vectors.map((v, i) => {
    const s = search(v, bank);
    return i < 2
      ? recognize(s, v, [], d)
      : { index: match(s, kg), choices: [] };
  });
  for (const [key, j] of mode === "tap"
    ? [[mode, 0]]
    : [
        [mode, 0],
        ["baseline", 2],
      ]) {
    const a = decisions[j],
      b = decisions[j + 1];
    const result = (stats[key] ??= {
      n: 0,
      detected: 0,
      hits: 0,
      other: 0,
      silent: 0,
      suggestedTarget: 0,
      bagHits: 0,
    });
    result.n++;
    if (d && !j) result.detected++;
    const correct = (index) => kg[parent[index]]?.name === target;
    const decision =
      j === 0
        ? pair(a, b, mode === "tap")
        : { index: a.index === b.index ? a.index : -1, choices: [] };
    if (decision.index < 0) {
      result.silent++;
      if (decision.choices.some((c) => correct(c.index)))
        result.suggestedTarget++;
    } else if (correct(decision.index)) {
      result.hits++;
      if (target === "鞄") result.bagHits++;
    } else result.other++;
  }
}
console.error(JSON.stringify(stats));
