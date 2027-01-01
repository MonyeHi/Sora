import test from "node:test";
import assert from "node:assert/strict";
import {
  parseLexicon,
  phonemize,
  phonemeIds,
  splitChunks,
  kokoroIds,
} from "../src/english-phonemes.ts";

test("Kitten keeps the vowel in door and doors distinct from the o in go", () => {
  const words = parseLexicon("door || dˈ oː ɹ\ndoors || dˈ oː ɹ z\ngo || ɡˈ o ʊ");
  const vocab = {d:46, "ˈ":156, ɔ:76, ɹ:123, z:68, o:57, O:31, ɡ:92};
  assert.deepEqual(kokoroIds(phonemize("Door", words), vocab), [0,46,156,76,123,0]);
  assert.deepEqual(kokoroIds(phonemize("Go doors", words), vocab), [0,92,156,31,46,156,76,123,68,0]);
});

// A slice of the real sherpa-onnx lexicon format, including its attached
// stress marks and a multi-word entry.
const lexicon = parseLexicon(`# comment
a || ˈ e ɪ
are || ɑː ɹ
cat || kˈ æ t
glasses || ɡ lˈ æ s ᵻ z
hello || h ə lˈ o ʊ
mountain || mˈ a ʊ n t ɪ n
new york || nˌ uː jˈ ɔː ɹ k
note || nˈ o ʊ t
on || ˈ ɔ n
study || s tˈ ʌ d i
the || ð ə
three || θ ɹˈ iː
walk || wˈ ɔː k
world || wˈ ɜː l d
q || k jˈ uː
v || vˈ iː
x || ˈ ɛ k s
z || zˈ iː
`);

test("lexicon words, punctuation and terminal period", () => {
  assert.equal(phonemize("glasses", lexicon), "ɡlˈæsᵻz");
  assert.equal(
    phonemize("The glasses are on the mountain", lexicon),
    "ðə ɡlˈæsᵻz ɚ ˈɔn ðə mˈaʊntɪn.",
  );
  assert.equal(phonemize("Hello, world!", lexicon), "həlˈoʊ, wˈɜːld!");
});

test("multi-word entries, suffixes, compounds and numbers", () => {
  assert.equal(phonemize("New York", lexicon), "nˌuːjˈɔːɹk.");
  assert.equal(phonemize("cats", lexicon), "kˈæts");
  assert.equal(phonemize("walked", lexicon), "wˈɔːkt");
  assert.equal(phonemize("studies", lexicon), "stˈʌdiz");
  // notebook is not in the fixture: note + book falls back to spelling book
  // only if the compound split fails, so use a split that exists here.
  assert.equal(phonemize("catwalk", lexicon), "kˈætwˈɔːk");
  assert.equal(phonemize("3 cats", lexicon), "θɹˈiː kˈæts.");
});

test("unknown words are spelled or sounded out, never dropped", () => {
  assert.ok(phonemize("zxqv", lexicon).length > 0);
  assert.equal(phonemize("tsunami", lexicon), "suːˈnɑːmi");
  assert.equal(phonemize("blorple", lexicon), "ˈblɑːɹpəl");
});

test("function words reduce inside a sentence only", () => {
  assert.equal(phonemize("a", lexicon), "ˈeɪ");
  assert.ok(phonemize("a cat and a dog", lexicon).startsWith("ə kˈæt ənd ə"));
});

test("phoneme ids are BOS, phoneme/PAD pairs, EOS", () => {
  const idMap = { _: [0], "^": [1], $: [2], " ": [3], a: [14], b: [15] };
  assert.deepEqual(phonemeIds("ab", idMap), [1, 14, 0, 15, 0, 2]);
  assert.deepEqual(phonemeIds("a?b", idMap), [1, 14, 0, 15, 0, 2]);
});

test("long text splits at sentence and clause boundaries", () => {
  const chunks = splitChunks(
    "Hello world. " + "The cat is on the mountain, ".repeat(12) + "the end.",
    80,
  );
  assert.ok(chunks.length > 2);
  assert.ok(chunks.every((chunk) => chunk.length <= 80));
  assert.equal(chunks[0], "Hello world.");
});

test("kokoro ids map diphthongs to single symbols", () => {
  const vocab = { " ": 16, h: 50, ə: 83, l: 54, O: 31, ",": 3, w: 65, ɜ: 87, d: 46, "!": 5 };
  assert.deepEqual(kokoroIds("həlˈoʊ, wˈɜːld!", vocab), [0, 50, 83, 54, 31, 3, 16, 65, 87, 54, 46, 5, 0]);
});

test("welcome sentence uses misaki-style forms for Kokoro", () => {
  assert.equal(phonemize("Welcome to Yobina, your world of English.", lexicon), "wˈɛlkəm tə jˈoʊbinə, jˈɔɹ wˈɜːld əv ˈɪŋɡlɪʃ.");
  const vocab = { w: 65, "ˈ": 156, "ɜ": 87, "ɹ": 123, l: 54, d: 46, " ": 16 };
  assert.deepEqual(kokoroIds("wˈɜːld", vocab), [0, 65, 156, 87, 123, 54, 46, 0]);
});

test("English sense cues, vowel links and accented words", () => {
  const dict = parseLexicon("close||klˈOs\nlive||lˈIv\nlead||lˈid\napple||ˈæpᵊl\nshochu||ʃˈOʧu");
  assert.match(phonemize("Please close the door.", dict), /klˈOz ðə/);
  assert.match(phonemize("close to the apple", dict), /^klˈOs tə ði/);
  assert.match(phonemize("I live here", dict), /lˈɪv/);
  assert.match(phonemize("live music", dict), /^lˈIv/);
  assert.match(phonemize("lead plate", dict), /^lˈɛd/);
  assert.equal(phonemize("shōchū", dict), "ʃˈOʧu");
  assert.equal(phonemize("rosé", dict), "ɹoʊzˈeɪ");
  assert.deepEqual(kokoroIds("n̩", { "ᵊ": 42, n: 56 }), [0, 42, 56, 0]);
});
