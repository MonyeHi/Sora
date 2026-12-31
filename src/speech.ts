import type { Concept } from "./knowledge.ts";
type Pack = { index: Record<string, [number, number]>; audio: ArrayBuffer };
export function pronunciation(onPlay: (r: Concept) => void) {
  const speed = document.querySelector<HTMLSelectElement>("#speed")!;
  speed.value = localStorage["sora.speed"] || "1";
  speed.onchange = () => {
    localStorage["sora.speed"] = speed.value;
  };
  let pack: Promise<Pack> | undefined,
    ctx: AudioContext | undefined,
    source: AudioBufferSourceNode | undefined,
    serial = 0;
  function stop() {
    serial++;
    source?.stop();
    source = undefined;
    window.speechSynthesis?.cancel();
  }
  async function play(text: string, status: HTMLElement, word?: Concept) {
    stop();
    const id = serial;
    status.textContent = "";
    if (!text) return;
    const rate = Number(speed.value);
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      pack ??= Promise.all(
        ["japanese.json", "japanese.bin"].map(async (file) => {
          const res = await fetch(import.meta.env.BASE_URL + file);
          if (!res.ok) throw Error("Missing audio pack");
          return res;
        }),
      )
        .then(async ([meta, bin]) => ({
          index: await meta.json(),
          audio: await bin.arrayBuffer(),
        }))
        .catch((e) => {
          pack = undefined;
          throw e;
        });
      const { index, audio } = await pack;
      const [start, len] = index[text];
      const buffer = await ctx.decodeAudioData(audio.slice(start, start + len));
      if (id !== serial) return;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(ctx.destination);
      source.start();
      if (word) onPlay(word);
    } catch {
      if (id !== serial) return;
      const voices = window.speechSynthesis
        ?.getVoices()
        .filter((v) => v.localService && /^ja([-_]|$)/i.test(v.lang));
      const voice = voices?.find((v) => v.default) ?? voices?.[0];
      const error = () => {
        if (id === serial)
          status.textContent =
            "Audio unavailable. Reopen Sora online to finish installing Japanese audio.";
      };
      if (!voice) return error();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = "ja-JP";
      u.rate = rate;
      u.onstart = () => {
        if (word && id === serial) onPlay(word);
      };
      u.onerror = error;
      speechSynthesis.speak(u);
    }
  }
  document.querySelector<HTMLButtonElement>("#previewVoice")!.onclick = () =>
    play("メガネ", document.querySelector("#voiceInfo")!);
  return { play, stop };
}
