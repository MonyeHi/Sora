import { english } from "./study.ts";
import { remoteSpeech, hasKey, press, cloudError } from "./retry.ts";
import { follow } from "./reading.ts";
import { stretch } from "./tempo.ts";
import type { Concept } from "./knowledge.ts";
import { asset, studyPack } from "./pack.ts";
import { t } from "./locale.ts";
type Pack = { index: Record<string, [number, number]>; audio: ArrayBuffer };
const packs = new Map<string, Promise<Pack>>();
function load(name: string) {
  let task = packs.get(name);
  if (!task) {
    task = Promise.all(
      [".json", ".bin"].map(async (suffix) => {
        const res = await fetch(asset(name + suffix));
        if (!res.ok) throw Error("Missing voice");
        return res;
      }),
    )
      .then(async ([index, audio]) => ({
        index: await index.json(),
        audio: await audio.arrayBuffer(),
      }))
      .catch((e) => {
        packs.delete(name);
        throw e;
      });
    packs.set(name, task);
  }
  return task;
}
export function pronunciation(onPlay: (r: Concept) => void) {
  const speed = document.querySelector<HTMLSelectElement>("#speed")!;
  speed.value = localStorage["sora.speed"] || "1";
  speed.onchange = () => {
    localStorage["sora.speed"] = speed.value;
  };
  let ctx: AudioContext | undefined,
    serial = 0;
  const playing = new Set<AudioBufferSourceNode>();
  let clear = () => {};
  let remote: AbortController | undefined;
  function stop() {
    remote?.abort();
    remote = undefined;
    clear();
    serial++;
    for (const node of playing) node.stop();
    playing.clear();
    window.speechSynthesis?.cancel();
  }
  async function play(
    text: string,
    status: HTMLElement,
    word?: Concept,
    parts?: string[],
    slow = false,
    button?: HTMLElement,
    lang = "ja",
    cloud = false,
  ) {
    stop();
    const id = serial;
    status.textContent = "";
    if (!text) return;
    const rate = slow ? 0.5 : Number(speed.value);
    try {
      if (lang !== "ja" && !cloud) {
        throw Error("device voice");
      }
      ctx ??= new AudioContext();
      const context = ctx;
      await context.resume();
      const download = async () => {
        const ctrl = (remote = new AbortController());
        status.textContent = t("Preparing speech…");
        const timeout = setTimeout(() => ctrl.abort(), 45000);
        try {
          const bytes = await remoteSpeech(text, lang, ctrl.signal);
          return [await context.decodeAudioData(bytes)];
        } finally {
          clearTimeout(timeout);
          if (serial === id) status.textContent = "";
        }
      };
      const buffers = cloud
        ? await download()
        : await Promise.all(
            (parts ?? [text]).map(async (token) => {
              const { index, audio } = await load(
                parts && token !== word?.reading
                  ? studyPack.sentences
                  : studyPack.words,
              );
              const [start, len] = index[token];
              return context.decodeAudioData(audio.slice(start, start + len));
            }),
          );
      if (id !== serial) return;
      const start = context.currentTime + 0.035;
      let at = start;
      const clips: number[] = [];
      for (const buffer of buffers) {
        const node = context.createBufferSource();

        node.connect(context.destination);
        playing.add(node);
        node.onended = () => {
          playing.delete(node);
          if (id === serial && !playing.size) clear();
        };
        // Remove encoder padding between clips in reusable sentence patterns.
        let first = 0,
          last = buffer.length;
        if (buffers.length > 1) {
          const samples = buffer.getChannelData(0);
          while (first < last && Math.abs(samples[first]) < 0.005) first++;
          while (last > first && Math.abs(samples[last - 1]) < 0.005) last--;
          first = Math.max(0, first - Math.round(buffer.sampleRate * 0.018));
          last = Math.min(
            buffer.length,
            last + Math.round(buffer.sampleRate * 0.035),
          );
        }
        const duration = (last - first) / buffer.sampleRate;
        if (rate === 1) {
          node.buffer = buffer;
          node.start(at, first / buffer.sampleRate, duration);
        } else {
          const samples = stretch(
            buffer.getChannelData(0).subarray(first, last),
            buffer.sampleRate,
            rate,
          );
          const stretched = context.createBuffer(
            1,
            samples.length,
            buffer.sampleRate,
          );
          stretched.getChannelData(0).set(samples);
          node.buffer = stretched;
          node.start(at);
        }
        clips.push(duration / rate);
        at += duration / rate;
      }
      if (button)
        clear = follow(
          button,
          () => context.currentTime - start,
          clips,
          parts,
          word?.reading,
        );
      if (word) onPlay(word);
    } catch (e) {
      if (id !== serial) return;
      if (cloud) {
        status.textContent = cloudError(e);
        return;
      }
      const voices = window.speechSynthesis
        ?.getVoices()
        .filter(
          (v) =>
            v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === lang,
        );
      const voice =
        voices?.find((v) => v.lang === "en-US") ??
        voices?.find((v) => v.default) ??
        voices?.[0];
      const error = () => {
        if (id === serial)
          status.textContent = t(
            lang === "en"
              ? "No offline English voice. Install an English system voice."
              : "Audio unavailable. Reopen Sora online.",
          );
      };
      if (!voice) return error();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice.lang;
      u.voice = voice;
      u.rate = rate;
      u.onend = () => {
        if (id === serial) clear();
      };
      u.onstart = () => {
        if (button && id === serial) {
          const start = performance.now();
          clear = follow(button, () => (performance.now() - start) / 1000, [
            (text.length * 0.18) / rate,
          ]);
        }
        if (word && id === serial) onPlay(word);
      };
      u.onerror = () => {
        if (id === serial) clear();
        error();
      };
      speechSynthesis.speak(u);
    }
  }
  const sample = (slow: boolean, cloud = false) =>
    play(
      english ? "glasses" : "メガネ",
      document.querySelector("#voiceInfo")!,
      undefined,
      undefined,
      slow,
      undefined,
      english ? "en" : "ja",
      cloud,
    );
  press(document.querySelector("#previewVoice")!, sample, () =>
    sample(!hasKey(), hasKey()),
  );
  return { play, stop };
}
