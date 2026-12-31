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
  // Migrate saved rates from older releases before reading the select as a number.
  if (!speed.value) {
    speed.value = Number(localStorage["sora.speed"]) < 1 ? "0.65" : "1";
    localStorage["sora.speed"] = speed.value;
  }
  speed.onchange = () => {
    localStorage["sora.speed"] = speed.value;
  };
  let ctx: AudioContext | undefined,
    serial = 0;
  const playing = new Set<AudioBufferSourceNode>();
  let clear = () => {};
  let remote: AbortController | undefined;
  // The old 1.6s gradient cycle is the fast-rate baseline; slower speech
  // gets a proportionally slower sweep (normal 2.16s, slow 3.32s).
  const markGenerating = (el: HTMLElement | undefined, rate: number) => {
    if (!el) return;
    el.style.setProperty("--speech-ink", getComputedStyle(el).color);
    el.style.setProperty(
      "--speech-gradient-duration",
      (1.6 * 1.35) / Math.max(rate, 0.1) + "s",
    );
    el.classList.add("generating");
  };
  const cloudAction = document.createElement("button");
  cloudAction.type = "button";
  cloudAction.className = "cloudVoice";
  function stop() {
    cloudAction.remove();
    cloudAction.onclick = null;
    cancelEnglishTts();
    remote?.abort();
    remote = undefined;
    clear();
    document
      .querySelectorAll(".generating")
      .forEach((n) => n.classList.remove("generating"));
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
    if (lang === "en" && !cloud && status.id === "voiceInfo") preload();
    if (hasKey()) {
      const source =
        word && !parts && lang === "ja"
          ? word.name
          : text.replaceAll("\u0001", "");
      const excerpt = source.length > 22 ? source.slice(0, 22) + "…" : source;
      cloudAction.textContent = t("Cloud voice") + " · " + excerpt;
      cloudAction.title = source;
      cloudAction.onclick = () => {
        if (hasKey())
          void play(source, status, word, parts, false, button, lang, true);
      };
      status.after(cloudAction);
    }
    const rate = slow ? 0.5 : Number(speed.value);
    // Network-backed system voices may stall or send text off-device.
    const modelEnglish = lang === "en" && !cloud && !hasLocalEnglishVoice();
    ctx ??= new AudioContext();
    const context = ctx;
    const download = async () => {
      const ctrl = (remote = new AbortController());
      markGenerating(button, rate);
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
    const englishBuffer = async (stream = false) => {
      markGenerating(button, rate);
      const buffers: AudioBuffer[] = [];
      let nextAt = 0;
      let streamed = false;
      try {
        await preloadEnglishTts();
        if (id !== serial) return [];
        for (const segment of text.split("\u0001").filter(Boolean)) {
          const { samples, sampleRate } = await synthesizeEnglish(
            segment,
            rate,
          );
          if (serial !== id) return buffers;
          const buffer = context.createBuffer(1, samples.length, sampleRate);
          buffer.getChannelData(0).set(samples);
          buffers.push(buffer);
          // Start speaking the first segment while later segments are
          // still synthesizing; waiting for all of them was most of the
          // perceived model latency on multi-segment sentences.
          if (stream) {
            button?.classList.remove("generating");
            streamed = true;
            const node = context.createBufferSource();
            node.buffer = buffer;
            node.connect(context.destination);
            playing.add(node);
            node.onended = () => {
              playing.delete(node);
              if (id === serial && !playing.size) clear();
            };
            const at = Math.max(context.currentTime + 0.035, nextAt);
            node.start(at);
            nextAt = at + buffer.duration;
            if (button && !text.includes("\u0001"))
              clear = follow(button, () => context.currentTime - at, [
                buffer.duration,
              ]);
          }
        }
        if (streamed && word) onPlay(word);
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
      if (!cloud && !modelEnglish && lang !== "ja") {
        // voice instead of failing on a missing pack entry.
        throw Error("device voice");
      }
      await context.resume();
      const buffers = cloud
        ? await download()
        : modelEnglish
          ? await englishBuffer(true)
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
      if (!modelEnglish) speakBuffers(buffers, false);
    } catch (e) {
      if (id !== serial || String((e as Error)?.message) === "cancelled")
        return;
      if (cloud) {
        status.textContent = cloudError(e);
        return;
      }
      const allVoices = window.speechSynthesis
        ?.getVoices()
        .filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang);
      const voices = allVoices?.filter((v) => v.localService);
      const voice =
        voices?.find((v) => v.lang === "en-US") ??
        voices?.find((v) => v.default) ??
        voices?.[0];
      // English always has the bundled model fallback: if the system
      // voice is absent, errors, or never starts, speak with the model
      // instead of telling the user to install a voice or reconnect.
      const modelFallback = async () => {
        try {
          await context.resume();
          await englishBuffer(true);
        } catch (error) {
          failure(error);
        }
      };
      if (!voice) {
        if (lang === "en" && !modelEnglish) return modelFallback();
        return failure(e);
      }
      let fellBack = false;
      const segments = text.split("\u0001").filter(Boolean);
      // A network-backed system voice can silently never start offline;
      // if nothing has started in 3s, fall back to the bundled model.
      const watchdog =
        lang === "en" && !modelEnglish
          ? setTimeout(() => {
              if (id === serial && !fellBack) {
                fellBack = true;
                speechSynthesis.cancel();
                void modelFallback();
              }
            }, 3000)
          : undefined;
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
            if (id !== serial || fellBack) return;
            clearTimeout(watchdog);
            if (button) {
              const start = performance.now();
              clear = follow(button, () => (performance.now() - start) / 1000, [
                (text.length * 0.18) / rate,
              ]);
            }
            if (word && id === serial) onPlay(word);
          };
        u.onerror = () => {
          if (id !== serial || fellBack) return;
          clearTimeout(watchdog);
          clear();
          if (lang === "en" && !modelEnglish && !fellBack) {
            fellBack = true;
            speechSynthesis.cancel();
            void modelFallback();
          } else failure(e);
        };
        speechSynthesis.speak(u);
      });
    }
  }
  // Preview sentence follows the study language.
  const sample = (slow: boolean, cloud = false) => {
    // Study language decides the preview voice: Japanese study speaks
    // Japanese even when the interface locale is Chinese.
    const lang = english ? "en" : "ja";
    const text = english
      ? "Welcome to \u0001Sora\u0001, your world of English."
      : "ソラへようこそ。日本語の世界です";
    return play(
      text,
      document.querySelector("#voiceInfo")!,
      undefined,
      english ? undefined : [text],
      slow,
      document.querySelector("#previewText") as HTMLElement,
      lang,
      cloud,
    );
  };
  press(document.querySelector("#previewVoice")!, sample, () => sample(true));
  // Keep background readiness independent of playback feedback.
  const info = document.createElement("small");
  info.id = "voiceReady";
  info.setAttribute("role", "status");
  document.querySelector("#voiceInfo")!.before(info);
  let revision = 0;
  const preload = () => {
    const token = ++revision;
    info.textContent = "";
    if (!english || hasLocalEnglishVoice()) return;
    const delayed = setTimeout(() => {
      if (revision === token) info.textContent = t("Preparing offline voice…");
    }, 350);
    preloadEnglishTts()
      .then(() => {
        if (revision === token) info.textContent = t("Offline voice ready");
      })
      .catch(() => {
        if (revision === token)
          info.textContent = t(
            "Offline voice could not start. Tap to try again.",
          );
      })
      .finally(() => clearTimeout(delayed));
  };
  preload();
  window.speechSynthesis?.addEventListener?.("voiceschanged", preload);
  window.addEventListener("sora-study", preload);
  window.addEventListener("sora-language", preload);
  window.addEventListener("sora-key", stop);
  return { play, stop };
}
