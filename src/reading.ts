import dictionary from "../scripts/readings.json";
const lexicon: Record<string, string> = dictionary;
const kanji = /[一-鿿々]/;
const keys = Object.keys(lexicon).sort((a, b) => b.length - a.length);
export function annotate(
  line: HTMLElement,
  text: string,
  name: string,
  reading: string,
) {
  const at = text.indexOf(name);
  for (let i = 0; i < text.length;) {
    const target = i === at;
    const word = target
      ? name
      : keys.find(
          (k) => text.startsWith(k, i) && !(i < at && i + k.length > at),
        ) || String.fromCodePoint(text.codePointAt(i)!);
    const sound = target ? reading : lexicon[word] || word;
    const token = document.createElement("span");
    token.className = "unit";
    token.dataset.beats = String(
      /[。、？！?]/.test(word)
        ? 0.4
        : Math.max(1, sound.replace(/[ょゃゅョャュ]/g, "").length),
    );
    if (target) token.dataset.target = "true";
    if (kanji.test(word) && sound !== word) {
      let start = 0,
        end = 0;
      while (start < word.length && word[start] === sound[start]) start++;
      while (
        end < word.length - start &&
        word.at(-1 - end) === sound.at(-1 - end)
      )
        end++;
      const rt = document.createElement("rt"),
        ruby = document.createElement("ruby");
      rt.textContent = sound.slice(start, sound.length - end);
      ruby.append(word.slice(start, word.length - end), rt);
      token.append(word.slice(0, start), ruby, word.slice(word.length - end));
    } else token.textContent = word;
    line.append(token);
    i += word.length;
  }
}
// Use exact clip boundaries for joined phrases and approximate the mora timing inside each clip.
export function follow(
  button: HTMLElement,
  position: () => number,
  clips: number[],
  parts?: string[],
  reading?: string,
) {
  const units = Array.from(button.querySelectorAll<HTMLElement>(".unit"));
  const target = units.findIndex((u) => u.dataset.target);
  const clip = parts?.indexOf(reading ?? "") ?? -1;
  const groups =
    clips.length > 1 && clip >= 0 && target >= 0
      ? [
          units.slice(0, target),
          units.slice(target, target + 1),
          units.slice(target + 1),
        ].filter((g) => g.length)
      : [units];
  let end = 0;
  const ends = groups.flatMap((g, i) => {
    const duration =
      groups.length === clips.length
        ? clips[i]
        : clips.reduce((s, d) => s + d, 0);
    const total = g.reduce((s, u) => s + Number(u.dataset.beats), 0);
    return g.map((u) => (end += (duration * Number(u.dataset.beats)) / total));
  });
  let last = -1,
    frame = 0;
  button.classList.add("speaking");
  function tick() {
    const time = position();
    const index = ends.findIndex((bound) => time < bound);
    if (last !== index) {
      units[last]?.classList.remove("now");
      units[index]?.classList.add("now");
      last = index;
    }
    frame = requestAnimationFrame(tick);
  }
  tick();
  return () => {
    cancelAnimationFrame(frame);
    button.classList.remove("speaking");
    units[last]?.classList.remove("now");
  };
}
