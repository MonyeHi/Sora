import { readFileSync } from "node:fs";
import { parseLexicon, phonemize, kokoroIds } from "../src/english-phonemes.ts";
const read = (name) => readFileSync("public/" + name, "utf8");
const dictionary = parseLexicon(read("english-lexicon.txt"));
const vocab = JSON.parse(read("kitten-vocab.json"));
const labels = JSON.parse(read("kg.json")).map((r) => r.english);
const sentences = Object.values(JSON.parse(read("examples.json"))).flatMap(
  (r) => r.examples.map((line) => line[1]),
);
const guessed = new Set(),
  missing = new Set();
for (const line of [...labels, ...sentences]) {
  const phones = phonemize(line, dictionary, guessed);
  if (kokoroIds(phones, vocab, missing).length <= 2)
    throw Error("Silent line " + line);
}
console.log({
  labels: labels.length,
  examples: sentences.length,
  guessed,
  missing,
});
if (guessed.size || missing.size) process.exitCode = 1;
