// Kitten US phonemes. See scripts/kitten-lexicon.py for the offline
// Misaki and sherpa-onnx merge. Morphology and spelling cover free text.
export type Lexicon = Map<string, string>;

export function parseLexicon(text: string): Lexicon {
  const lexicon: Lexicon = new Map();
  for (const line of text.split("\n")) {
    const at = line.indexOf("||");
    if (at < 0 || line.startsWith("#")) continue;
    const word = line.slice(0, at).trim();
    // Phones are space-separated in the file, but some entries attach the
    // stress mark to the following phone; removing spaces gives the plain
    // phoneme string Piper expects.
    const phones = line
      .slice(at + 2)
      .replaceAll(" ", "")
      .trim();
    if (word && phones && !lexicon.has(word)) lexicon.set(word, phones);
  }
  return lexicon;
}

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];
const ORDINAL: Record<string, string> = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth",
  twenty: "twentieth",
  thirty: "thirtieth",
  forty: "fortieth",
  fifty: "fiftieth",
  sixty: "sixtieth",
  seventy: "seventieth",
  eighty: "eightieth",
  ninety: "ninetieth",
};

function cardinal(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100)
    return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
  if (n < 1000)
    return (
      ONES[Math.floor(n / 100)] +
      " hundred" +
      (n % 100 ? " " + cardinal(n % 100) : "")
    );
  for (const [value, name] of [
    [1_000_000, "million"],
    [1000, "thousand"],
  ] as const)
    if (n < value * 1000)
      return (
        cardinal(Math.floor(n / value)) +
        " " +
        name +
        (n % value ? " " + cardinal(n % value) : "")
      );
  // Very large numbers are read digit by digit rather than guessed at.
  return String(n)
    .split("")
    .map((d) => ONES[Number(d)])
    .join(" ");
}

function numberWords(token: string): string {
  const percent = token.endsWith("%");
  const ordinal = /(st|nd|rd|th)$/.test(token);
  const clean = token.replace(/%$/, "").replace(/(st|nd|rd|th)$/, "");
  const [whole, fraction] = clean.replaceAll(",", "").split(".");
  let words = cardinal(Number(whole || "0"));
  if (fraction !== undefined)
    words +=
      " point " +
      fraction
        .split("")
        .map((d) => ONES[Number(d)])
        .join(" ");
  if (ordinal && fraction === undefined) {
    const parts = words.split(" ");
    const last = parts[parts.length - 1];
    parts[parts.length - 1] = ORDINAL[last] ?? last + "th";
    words = parts.join(" ");
  }
  return percent ? words + " percent" : words;
}

// Words the lexicon misses that Yobina actually speaks, mostly Japanese
// loanwords used as English headwords, plus common irregulars. Checked
// against scripts/concepts-en.tsv; the grapheme fallback below covers the
// rest approximately instead of spelling them letter by letter.
const OVERRIDES: Record<string, string> = {
  // Misaki-style forms for words Yobina speaks constantly; the sherpa
  // lexicon forms (welcome wˈɛlkʌm, your jʊɹ, world wˈɜːld) sound off
  // through Kokoro, which was trained on misaki phonemes.
  rohzay: "ɹoʊzˈeɪ",
  lamay: "læmˈeɪ",
  sora: "sˈɔɹə",
  yobina: "jˈoʊbinə",
  welcome: "wˈɛlkəm",
  your: "jˈɔɹ",
  english: "ˈɪŋɡlɪʃ",
  tsunami: "suːˈnɑːmi",
  shinkansen: "ʃɪnˈkɑːnsɛn",
  udon: "ˈuːdɑːn",
  miso: "ˈmiːsoʊ",
  mochi: "ˈmoʊtʃi",
  gyoza: "ˈɡjoʊzə",
  edamame: "ˌɛdəˈmɑːmeɪ",
  sashimi: "sɑːˈʃiːmi",
  tempura: "ˈtɛmpʊɹə",
  matcha: "ˈmɑːtʃə",
  emoji: "ɪˈmoʊdʒi",
  onigiri: "ˌoʊnɪˈɡɪɹi",
  yakitori: "ˌjɑːkɪˈtɔːɹi",
  yakiniku: "ˌjɑːkɪˈniːkuː",
  yakisoba: "ˌjɑːkɪˈsoʊbə",
  takoyaki: "ˌtɑːkoʊˈjɑːki",
  tonkatsu: "tɑːnˈkɑːtsuː",
  wagyu: "ˈwɑːɡjuː",
  nashi: "ˈnɑːʃi",
  natto: "ˈnɑːtoʊ",
  kendo: "ˈkɛndoʊ",
  yukata: "jʊˈkɑːtə",
  hakama: "hɑːˈkɑːmə",
  tabi: "ˈtɑːbi",
  torii: "ˈtɔːɹiː",
  ikebana: "ˌɪkɪˈbɑːnə",
  seiza: "ˈseɪzə",
  tengu: "ˈtɛŋɡuː",
  tanuki: "təˈnuːki",
  mikoshi: "mɪˈkoʊʃi",
  randoseru: "ɹɑːnˈdoʊsəɹuː",
  offal: "ˈɔːfəl",
  unripe: "ʌnˈɹaɪp",
  instep: "ˈɪnstɛp",
  beautician: "bjuːˈtɪʃən",
  shoal: "ʃoʊl",
  boa: "ˈboʊə",
  goby: "ˈɡoʊbi",
  basmati: "bɑːzˈmɑːti",
  durian: "ˈdʊɹiən",
  culottes: "kjuːˈlɑːts",
  blouson: "ˈblaʊzɑːn",
  cloche: "kloʊʃ",
  verdigris: "ˈvɜːdɪɡɹiː",
  ecdysis: "ˈɛkdɪsɪs",
  paulownia: "pɔːˈloʊniə",
  castella: "kɑːˈstɛlə",
  baumkuchen: "ˈbaʊmˌkuːkən",
  pochette: "poʊˈʃɛt",
  stroboscope: "ˈstɹoʊbəskoʊp",
  frunk: "fɹʌŋk",
  culm: "kʌlm",
  heddle: "ˈhɛdəl",
  quipu: "ˈkiːpuː",
  dugong: "ˈduːɡɑːŋ",
  // Pack terms absent from the US dictionaries or mis-split as compounds.
  kola: "kˈOlə",
  gyaru: "ɡjˈɑɹu",
  nigirizushi: "niˌɡiɹizˈuʃi",
  haori: "hɑˈɔɹi",
  jubako: "ʤubˈɑkO",
  onnagata: "ˌɔnəɡˈɑtə",
  jingisukan: "ˌʤɪŋɡisˈukɑn",
  uchiwa: "uʧˈiwə",
  chuhai: "ʧˈuhI",
  gyudon: "ɡjˈudɑn",
  kariyushi: "ˌkɑɹijˈuʃi",
  shabu: "ʃˈɑbu",
  tanzaku: "tɑnzˈɑku",
  manzai: "mˈɑnzI",
  yakimochi: "ˌjɑkimˈOʧi",
  nankotsu: "nɑnkˈOtsu",
  chirashi: "ʧiɹˈɑʃi",
  tokoro: "tOkˈOɹO",
  zhi: "ʤˈɜɹ",
  patra: "pˈɑtɹə",
  zoot: "zˈut",
  heike: "hˈAkA",
  menko: "mˈɛŋkO",
  briquet: "bɹɪkˈɛt",
  hoshina: "hOʃˈinə",
  ghillie: "ɡˈɪli",
  dragee: "dɹæʒˈA",
  ukiyo: "ukˈijO",
  obscura: "əbskjˈʊɹə",
  ryotei: "ɹjˈOtA",
  daimonji: "dImˈɔnʤi",
  shibori: "ʃibˈɔɹi",
  furoshiki: "ˌfuɹOʃˈiki",
  maifan: "mˈIfɑn",
  xiao: "ʃjˈW",
  shaoxing: "ʃˌWʃˈɪŋ",
  veloute: "vəlutˈA",
  mahjong: "mɑʤˈɑŋ",
  rickshaw: "ɹˈɪkʃɔ",
  phorid: "fˈɔɹɪd",
  dioscorea: "ˌdIəskɔɹˈiə",
  vinegared: "vˈɪnɪɡəɹd",
};

// Unstressed forms of function words inside a sentence; the lexicon only
// carries citation forms ("a" as eɪ, "of" as ʌv), which sound wrong and
// teach the wrong rhythm. Single-word utterances keep the citation form.
const REDUCED: Record<string, string> = {
  a: "ə",
  an: "ən",
  of: "əv",
  and: "ənd",
  for: "fɚ",
  are: "ɚ",
  was: "wəz",
  were: "wɚ",
  can: "kən",
  have: "həv",
  has: "həz",
  had: "həd",
  from: "fɹəm",
  at: "ət",
  as: "əz",
  than: "ðən",
  them: "ðəm",
  us: "əs",
};

const VOICELESS = "ptkfθsʃʧ";
const SIBILANT = "szʃʒʧʤ";

// Phone string for a plural/possessive ending after `phones`.
function sEnding(phones: string): string {
  const last = phones.at(-1) ?? "";
  if (SIBILANT.includes(last)) return "ᵻz";
  return VOICELESS.includes(last) ? "s" : "z";
}
// Phone string for a past-tense ending after `phones`.
function edEnding(phones: string): string {
  const last = phones.at(-1) ?? "";
  if (last === "t" || last === "d") return "ᵻd";
  return VOICELESS.includes(last) ? "t" : "d";
}

// Candidate stems for a suffixed word, most likely first.
function stems(word: string, suffix: string): string[] {
  const stem = word.slice(0, -suffix.length);
  const out = [stem, stem + "e"];
  if (stem.length > 2 && stem.at(-1) === stem.at(-2))
    out.push(stem.slice(0, -1));
  if (stem.endsWith("i")) out.push(stem.slice(0, -1) + "y");
  return out;
}

function wordPhones(
  word: string,
  lexicon: Lexicon,
  depth = 0,
): string | undefined {
  const lower = word.toLowerCase().replace(/’/g, "'");
  if (OVERRIDES[lower]) return OVERRIDES[lower];
  const direct = lexicon.get(lower) ?? lexicon.get(lower.replace(/'$/, ""));
  if (direct) return direct;
  if (lower.endsWith("'s")) {
    const base = wordPhones(lower.slice(0, -2), lexicon, depth + 1);
    if (base) return base + sEnding(base);
  }
  if (depth < 2) {
    const suffixed: [string, (phones: string) => string][] = [
      ["ies", (p) => p.replace(/ː$/, "") + "z"],
      ["ing", () => "ɪŋ"],
      ["ed", edEnding],
      ["es", sEnding],
      ["s", sEnding],
      ["ly", () => "li"],
      ["est", () => "ᵻst"],
      ["er", () => "ɚ"],
      ["ness", () => "nᵻs"],
      ["ment", () => "mᵻnt"],
      ["ful", () => "fʊl"],
      ["less", () => "lᵻs"],
    ];
    for (const [suffix, ending] of suffixed) {
      if (lower.length <= suffix.length + 2 || !lower.endsWith(suffix))
        continue;
      for (const stem of stems(lower, suffix)) {
        const base = lexicon.get(stem);
        if (base) return base + ending(base);
      }
    }
    // Compound split: notebook -> note + book. Prefer balanced splits.
    let best: string | undefined;
    let bestScore = -1;
    for (let at = 3; at <= lower.length - 3; at++) {
      const left = lexicon.get(lower.slice(0, at));
      const right = lexicon.get(lower.slice(at));
      if (!left || !right) continue;
      const score = Math.min(at, lower.length - at);
      if (score > bestScore) {
        bestScore = score;
        best = left + right;
      }
    }
    if (best) return best;
  }
  return undefined;
}

// Last-resort grapheme-to-phoneme rules for words in neither the lexicon
// nor the overrides. Approximate by design: a plausible pronunciation of
// an unknown word beats spelling it out, except for acronyms.
function graphemes(word: string): string {
  const w = word.toLowerCase().replace(/'/g, "");
  let out = "";
  for (let i = 0; i < w.length;) {
    const rest = w.slice(i);
    const take = (letters: string, phones: string) => {
      if (!rest.startsWith(letters)) return false;
      out += phones;
      i += letters.length;
      return true;
    };
    if (rest === "le" && out) {
      out += "əl";
      break;
    }
    if (
      take("tion", "ʃən") ||
      take("sion", "ʒən") ||
      take("tch", "tʃ") ||
      take("dge", "dʒ") ||
      take("sh", "ʃ") ||
      take("ch", "tʃ") ||
      take("th", "θ") ||
      take("ph", "f") ||
      take("wh", "w") ||
      take("ck", "k") ||
      take("qu", "kw") ||
      take("ng", "ŋ") ||
      take("ee", "iː") ||
      take("ea", "iː") ||
      take("oo", "uː") ||
      take("ou", "aʊ") ||
      take("oi", "ɔɪ") ||
      take("oy", "ɔɪ") ||
      take("ai", "eɪ") ||
      take("ay", "eɪ") ||
      take("au", "ɔː") ||
      take("aw", "ɔː") ||
      take("ei", "eɪ") ||
      take("ey", "eɪ") ||
      take("oa", "oʊ") ||
      take("oe", "oʊ") ||
      take("ue", "uː") ||
      take("ui", "uː") ||
      take("ie", "iː") ||
      take("eu", "juː")
    )
      continue;
    const letter = w[i];
    const next = w[i + 1] ?? "";
    // Silent-e lengthening: cake, bike, home, cute.
    if (
      "aiou".includes(letter) &&
      next &&
      !"aeiou".includes(next) &&
      w[i + 2] === "e" &&
      i + 3 === w.length
    ) {
      out += { a: "eɪ", i: "aɪ", o: "oʊ", u: "juː" }[letter];
      out += graphemes(next);
      break;
    }
    if (letter === next && !"aeiou".includes(letter)) {
      i++; // doubled consonant sounds once; emit it on the next pass
      continue;
    }
    i++;
    if (letter === "a") out += i === w.length ? "ə" : next === "r" ? "ɑː" : "æ";
    else if (letter === "e") out += i === w.length ? "" : "ɛ";
    else if (letter === "i") out += i === w.length ? "i" : "ɪ";
    else if (letter === "o") out += i === w.length ? "oʊ" : "ɑː";
    else if (letter === "u") out += "ʌ";
    else if (letter === "y") out += i === 1 ? "j" : i === w.length ? "i" : "ɪ";
    else if (letter === "c") out += "eiy".includes(next) ? "s" : "k";
    else if (letter === "g") out += "eiy".includes(next) ? "dʒ" : "ɡ";
    else if (letter === "j") out += "dʒ";
    else if (letter === "r") out += "ɹ";
    else if (letter === "x") out += "ks";
    else if ("bdfhklmnpstvwz".includes(letter)) out += letter;
  }
  return out ? "ˈ" + out : out;
}

function spell(word: string, lexicon: Lexicon): string {
  return [...word.toLowerCase()]
    .map((letter) => lexicon.get(letter) ?? "")
    .filter(Boolean)
    .join(" ");
}

// Convert English text to a Piper phoneme string: word phones separated by
// spaces, punctuation kept attached to the preceding word.
export function phonemize(text: string, lexicon: Lexicon, guessed?: Set<string>): string {
  const expanded = text
    .normalize("NFC")
    .replace(/\brosé(?!\p{L})/giu, "rohzay")
    .replace(/\blamé(?!\p{L})/giu, "lamay")
    .normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/\b3\/4\b/g, "three quarters")
    .replace(/\b3d\b/gi, "three dee")
    .replace(/’/g, "'")
    .replace(/\be\.g\./gi, "for example")
    .replace(/\bi\.e\./gi, "that is")
    .replace(/\$(\d[\d,]*(?:\.\d+)?)/g, "$1 dollars")
    .replace(/(\d)\s*%/g, "$1%")
    .replace(/[-–—/]/g, " ");
  const tokens =
    expanded.match(
      /[A-Za-z]+(?:'[A-Za-z]+)?|\d[\d,]*(?:\.\d+)?(?:st|nd|rd|th)?%?|[.,!?;:]/g,
    ) ?? [];
  const parts: string[] = [];
  let words = 0;
  const wordTokens = tokens.filter((token) => /^[A-Za-z\d]/.test(token)).length;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (/^[.,!?;:]$/.test(token)) {
      if (parts.length) parts[parts.length - 1] += token;
      continue;
    }
    words++;
    if (/^\d/.test(token)) {
      for (const word of numberWords(token).split(" "))
        parts.push(wordPhones(word, lexicon) ?? spell(word, lexicon));
      continue;
    }
    const lower = token.toLowerCase();
    const prior = tokens[i - 1]?.toLowerCase();
    const after = tokens[i + 1]?.toLowerCase();
    // Narrow sense cues from visual labels and examples.
    if (lower === "lead" && ["plate", "pipe", "metal"].includes(after)) {
      parts.push("lˈɛd");
      continue;
    }
    if (lower === "produce" && prior === "farm") {
      parts.push("pɹˈOdˌus");
      continue;
    }
    if (lower === "close" && (prior === "please" || ["the", "a", "your", "it"].includes(after))) {
      parts.push("klˈOz");
      continue;
    }
    if (lower === "live" && ["i", "we", "they", "you", "to"].includes(prior)) {
      parts.push("lˈɪv");
      continue;
    }
    // Multi-word lexicon entries such as place names win over single words.
    const next = tokens[i + 1];
    if (next && /^[A-Za-z]/.test(next)) {
      const pair = lexicon.get(
        (token + " " + next).toLowerCase().replace(/’/g, "'"),
      );
      if (pair) {
        parts.push(pair);
        i++;
        words++;
        continue;
      }
    }
    if (wordTokens > 1 && words < wordTokens && REDUCED[lower]) {
      parts.push(REDUCED[lower]);
      continue;
    }
    if (wordTokens > 1 && words < wordTokens && (lower === "to" || lower === "the")) {
      const nextPhones = next ? wordPhones(next, lexicon) : undefined;
      const vowel = nextPhones && /^[aeiouAIOWYæɑɔəɛɜɪʊʌ]/.test(nextPhones.replace(/^[ˈˌ]/, ""));
      parts.push(lower === "the" ? (vowel ? "ði" : "ðə") : (vowel ? "tuː" : "tə"));
      continue;
    }
    const phones = wordPhones(token, lexicon);
    if (!phones) guessed?.add(lower);
    if (phones) parts.push(phones);
    else if (token.length > 2 && token !== token.toUpperCase())
      parts.push(graphemes(token) || spell(token, lexicon));
    else parts.push(spell(token, lexicon));
  }
  let result = parts.filter(Boolean).join(" ");
  if (words > 1 && result && !/[.!?]$/.test(result)) result += ".";
  return result;
}

// Piper phoneme ids: BOS, then each phoneme followed by PAD, then EOS.
// Phonemes missing from the voice's map are skipped, as Piper itself does.
export function phonemeIds(
  phones: string,
  idMap: Record<string, number[]>,
): number[] {
  const pad = idMap["_"]?.[0] ?? 0;
  const ids = [idMap["^"]?.[0] ?? 1];
  for (const phone of phones) {
    const mapped = idMap[phone];
    if (!mapped) continue;
    ids.push(...mapped, pad);
  }
  ids.push(idMap["$"]?.[0] ?? 2);
  return ids;
}

// Split long text at sentence and clause boundaries so one inference stays
// short; chunks keep their punctuation for natural pauses.
export function splitChunks(text: string, limit = 180): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["'”)]*\s*|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  for (const sentence of sentences) {
    let rest = sentence.trim();
    while (rest.length > limit) {
      const window = rest.slice(0, limit);
      const at = Math.max(
        window.lastIndexOf(", "),
        window.lastIndexOf("; "),
        window.lastIndexOf(": "),
        window.lastIndexOf(" "),
      );
      const cut = at > limit / 3 ? at + 1 : limit;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
  }
  return chunks.filter(Boolean);
}

// Map lexicon IPA to Kokoro's phoneme vocabulary (misaki conventions:
// diphthongs become single symbols A/I/O/W/Y) and then to token ids.
export function kokoroIds(phones: string, vocab: Record<string, number>, missing?: Set<string>): number[] {
  // Sherpa uses oːɹ in door, floor and more. Preserve the FORCE vowel
  // in Kitten's inventory before removing the lexicon's length marks.
  const mapped = phones
    .replaceAll("oːɹ", "ɔɹ")
    .replace(/([lnm])̩/g, "ᵊ$1")
    .replaceAll("ɜː", "ɜɹ").replaceAll("ɐ", "ə").replaceAll("ɒ", "ɑ")
    .replaceAll("eɪ", "A").replaceAll("aɪ", "I").replaceAll("ɔɪ", "Y")
    .replaceAll("aʊ", "W").replaceAll("oʊ", "O").replaceAll("əʊ", "O")
    .replaceAll("tʃ", "ʧ").replaceAll("dʒ", "ʤ").replaceAll("ɹ", "ɹ")
    .replaceAll("ɡ", "ɡ").replaceAll("ː", "");
  const ids = [0];
  for (const ch of mapped) {
    if (vocab[ch] !== undefined) ids.push(vocab[ch]);
    else missing?.add(ch);
  }
  ids.push(0);
  return ids;
}
