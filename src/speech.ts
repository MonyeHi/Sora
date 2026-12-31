import { english } from "./study.ts";
import { remoteSpeech, hasKey, press, cloudError } from "./retry.ts";
import { follow } from "./reading.ts";
import { stretch } from "./tempo.ts";
import type { Concept } from "./knowledge.ts";
import { asset, studyPack } from "./pack.ts";
import { t } from "./locale.ts";
import {
  preloadEnglishTts,
  synthesizeEnglish,
  cancelEnglishTts,
  hasLocalEnglishVoice,
} from "./english-tts.ts";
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
    cancelEnglishTts();
    remote?.abort();
    remote = undefined;
    clear();
    document.querySelectorAll('.generating').forEach((n)=>n.classList.remove('generating'));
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
    // English prefers a local system voice; without one, the bundled
    // offline Kokoro model speaks instead of asking for an install.
    const modelEnglish = lang === "en" && !cloud && !hasLocalEnglishVoice();
    ctx ??= new AudioContext();
    const context = ctx;
    const download = async () => {
      const ctrl = (remote = new AbortController());
      button?.classList.add("generating");
      const timeout = setTimeout(() => ctrl.abort(), 45000);
      try {
        const bytes = await remoteSpeech(text, lang, ctrl.signal);
        return [await context.decodeAudioData(bytes)];
      } finally {
        clearTimeout(timeout);
        if (serial === id) {
          status.textContent = "";
          button?.classList.remove("generating");
        }
      }
    };
    const englishBuffer = async () => {
      button?.classList.add("generating");
      try {
        const buffers: AudioBuffer[] = [];
        for (const segment of text.split("\u0001").filter(Boolean)) {
          const { samples, sampleRate } = await synthesizeEnglish(segment, rate);
          const buffer = context.createBuffer(1, samples.length, sampleRate);
          buffer.getChannelData(0).set(samples);
          buffers.push(buffer);
        }
        return buffers;
      } finally {
        if (serial === id) button?.classList.remove("generating");
      }
    };
    const speakBuffers = (buffers: AudioBuffer[], viaModel: boolean) => {
      if (id !== serial) return;
      status.textContent = "";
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
        if (rate === 1 || viaModel) {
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
        clips.push(viaModel ? duration : duration / rate);
        at += viaModel ? duration : duration / rate;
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
    };
    const failure = (error: unknown) => {
      if (id !== serial) return;
      const message = String((error as Error)?.message ?? error);
      status.textContent = t(
        /Missing/.test(message) && !navigator.onLine
          ? "Offline voice is not downloaded yet. Connect once to finish downloading it."
          : "Offline voice could not start. Tap to try again.",
      );
    };
    try {
      if (lang !== "ja" && !cloud && !modelEnglish) {
        throw Error("device voice");
      }
      await context.resume();
      const buffers = cloud
        ? await download()
        : modelEnglish
          ? await englishBuffer()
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
      speakBuffers(buffers, modelEnglish);
    } catch (e) {
      if (id !== serial || String((e as Error)?.message) === "cancelled")
        return;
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
      // English always has the bundled Kokoro fallback: if the system
      // voice is absent or errors, speak with the model instead of
      // telling the user to install a voice or reconnect.
      const kokoroFallback = async () => {
        try {
          await context.resume();
          speakBuffers(await englishBuffer(), true);
        } catch (error) {
          failure(error);
        }
      };
      if (!voice) {
        if (lang === "en" && !modelEnglish) return kokoroFallback();
        return failure(e);
      }
      let fellBack = false;
      const segments = text.split("\u0001").filter(Boolean);
      segments.forEach((segment, i) => {
        const u = new SpeechSynthesisUtterance(segment);
        u.lang = voice.lang;
        u.voice = voice;
        u.rate = rate;
        if (i === segments.length - 1)
          u.onend = () => {
            if (id === serial) clear();
          };
        if (i === 0)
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
          if (id !== serial) return;
          clear();
          if (lang === "en" && !modelEnglish && !fellBack) {
            fellBack = true;
            speechSynthesis.cancel();
            void kokoroFallback();
          } else failure(e);
        };
        speechSynthesis.speak(u);
      });
    }
  }
  // Preview sentence follows the study language.
  const sample = (slow: boolean, cloud = false) => {
    const lang = english ? "en" : (localStorage["sora.locale"] || "").startsWith("zh") ? "zh" : "ja";
    const text =
      lang === "en"
        ? "Welcome to \u0001Sora\u0001, your world of English."
        : lang === "zh"
          ? "欢迎来到\u0001Sora\u0001，你的中文世界"
          : "\u0001Sora\u0001へようこそ。日本語の世界です。";
    return play(text, document.querySelector("#voiceInfo")!, undefined, undefined, slow, document.querySelector("#previewText") as HTMLElement, lang, cloud);
  };
  press(document.querySelector("#previewVoice")!, sample, () =>
    sample(!hasKey(), hasKey()),
  );
  // Auto-load the offline English model on app open when English study
  // may need it (no local English system voice). Voice lists can arrive
  // late, so wait briefly for them before deciding. Status is shown in
  // Settings instead of failing silently at first tap.
  const voiceInfo = document.querySelector("#voiceInfo")!;
  const preload = () => {
    if (!english || hasLocalEnglishVoice()) return;
    voiceInfo.textContent = t("Preparing offline voice…");
    preloadEnglishTts()
      .then(() => {
        voiceInfo.textContent = t("Offline voice ready");
      })
      .catch((error) => {
        voiceInfo.textContent = t(
          /Missing/.test(String(error?.message ?? error)) && !navigator.onLine
            ? "Offline voice is not downloaded yet. Connect once to finish downloading it."
            : "Offline voice could not start. Tap to try again.",
        );
      });
  };
  if (english) {
    if (window.speechSynthesis?.getVoices().length) preload();
    else {
      let decided = false;
      const decide = () => {
        if (decided) return;
        decided = true;
        preload();
      };
      window.speechSynthesis?.addEventListener?.("voiceschanged", decide, {
        once: true,
      });
      setTimeout(decide, 2000);
    }
  }
  window.addEventListener("sora-study", preload);
  window.addEventListener("sora-language", () => {
    if (english && !hasLocalEnglishVoice()) preload();
  });
  return { play, stop };
}
