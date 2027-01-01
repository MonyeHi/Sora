import { english } from "./study.ts";
import { cloudRequest, signedIn, press, cloudError } from "./retry.ts";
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
    stop();
  };
  let ctx: AudioContext | undefined,
    serial = 0;
  const preview = document.querySelector<HTMLButtonElement>("#previewVoice")!;
  let backend: "device" | "audio" | undefined;
  let paused = false;
  let deviceStart = 0,
    pauseTime = 0;
  function previewState(next: typeof backend, suspended = false) {
    backend = next;
    paused = suspended;
    preview.dataset.state = !backend ? "idle" : paused ? "paused" : "playing";
    const label = t(
      !backend ? "Play sample" : paused ? "Resume sample" : "Pause sample",
    );
    preview.setAttribute("aria-label", label);
    preview.title = label;
  }
  previewState(undefined);
  window.addEventListener("sora-language", () => previewState(backend, paused));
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
    if (backend === "device" && paused) window.speechSynthesis?.resume();
    previewState(undefined);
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
    const isPreview = button?.id === "previewText";
    const finish = () => {
      if (id !== serial) return;
      clear();
      if (isPreview) previewState(undefined);
    };
    status.textContent = "";
    if (!text) return;
    if (signedIn() && word?.kind!=="personal") {
      const source = word && !parts && lang === "ja" ? word.name : text;
      const excerpt = source.length > 22 ? source.slice(0, 22) + "…" : source;
      cloudAction.textContent = t("Cloud voice") + " · " + excerpt;
      cloudAction.title = source;
      cloudAction.onclick = () => {
        if (signedIn())
          void play(source, status, word, parts, false, button, lang, true);
      };
      status.after(cloudAction);
    }
    const rate = slow ? 0.5 : Number(speed.value);
    // Network-backed system voices may stall or send text off-device.
    const modelEnglish = lang === "en" && !hasLocalEnglishVoice();
    ctx ??= new AudioContext();
    const context = ctx;
    if (cloud) {
      const ctrl = (remote = new AbortController());
      const timeout = setTimeout(() => ctrl.abort(), 30000);
      markGenerating(button, rate);
      try {
        const reading = await cloudRequest(
          "reading",
          { text, lang },
          ctrl.signal,
        );
        if (id !== serial) return;
        if (!reading || reading.length > Math.max(150, text.length * 5))
          throw Error();
        text = reading;
        parts = undefined;
      } catch (error) {
        if (id === serial) status.textContent = cloudError(error);
        return;
      } finally {
        clearTimeout(timeout);
        if (id === serial) button?.classList.remove("generating");
      }
    }
    const englishBuffer = async () => {
      markGenerating(button, rate);
      try {
        await preloadEnglishTts();
        if (id !== serial) return [];
        const { samples, sampleRate } = await synthesizeEnglish(text, rate);
        if (id !== serial) return [];
        const buffer = context.createBuffer(1, samples.length, sampleRate);
        buffer.getChannelData(0).set(samples);
        return [buffer];
      } finally {
        if (id === serial) button?.classList.remove("generating");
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
          if (!playing.size) finish();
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
      if (isPreview) previewState("audio");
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
      if (!modelEnglish && (cloud || lang !== "ja")) {
        throw Error("device voice");
      }
      await context.resume();
      const buffers = modelEnglish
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
          speakBuffers(await englishBuffer(), true);
        } catch (error) {
          failure(error);
        }
      };
      if (!voice) {
        if (lang === "en" && !modelEnglish) return modelFallback();
        return failure(e);
      }
      let fellBack = false;
      // Fall back if a device voice accepts the request but never starts.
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
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice.lang;
      u.voice = voice;
      u.rate = rate;
      u.onend = () => {
        if (!fellBack) finish();
      };
      u.onstart = () => {
        if (id !== serial || fellBack) return;
        clearTimeout(watchdog);
        if (isPreview) previewState("device");
        if (button) {
          deviceStart = performance.now();
          clear = follow(
            button,
            () =>
              ((paused ? pauseTime : performance.now()) - deviceStart) / 1000,
            [(text.length * 0.18) / rate],
          );
        }
        if (word && id === serial) onPlay(word);
      };
      u.onerror = () => {
        if (id !== serial || fellBack) return;
        clearTimeout(watchdog);
        finish();
        if (lang === "en" && !modelEnglish && !fellBack) {
          fellBack = true;
          speechSynthesis.cancel();
          void modelFallback();
        } else failure(e);
      };
      speechSynthesis.speak(u);
    }
  }
  // Preview sentence follows the study language.
  const sample = (slow: boolean, cloud = false) => {
    // Study language decides the preview voice: Japanese study speaks
    // Japanese even when the interface locale is Chinese.
    const lang = english ? "en" : "ja";
    const text = english
      ? "Welcome to Yobina, your world of English."
      : "ヨビナへようこそ。日本語の世界です";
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
  async function togglePreview(slow: boolean) {
    if (!backend || slow) return sample(slow);
    const target = backend,
      id = serial,
      next = !paused;
    if (target === "audio") {
      if (next) await ctx!.suspend();
      else await ctx!.resume();
    } else if (next) {
      pauseTime = performance.now();
      speechSynthesis.pause();
    } else {
      deviceStart += performance.now() - pauseTime;
      speechSynthesis.resume();
    }
    if (serial === id && backend === target) previewState(target, next);
  }
  press(preview, togglePreview, () => sample(true));
  // Warm up silently. Explicit playback reports any error and permits retry.
  const preload = () => {
    if (english && !hasLocalEnglishVoice())
      void preloadEnglishTts().catch(() => {});
  };
  preload();
  window.speechSynthesis?.addEventListener?.("voiceschanged", preload);
  window.addEventListener("sora-study", preload);

  window.addEventListener("yobina-session", stop);
  return { play, stop };
}
