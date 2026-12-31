// Main-thread client for the offline English voice worker
// (english-tts-worker.ts). The worker, model session and lexicon are only
// created when preloadEnglishTts or synthesizeEnglish is first called, so
// Japanese-only use with a system English voice pays nothing at runtime;
// the files themselves are precached by the service worker either way.
//
// Recovery: a hung or crashed worker is terminated and the request is
// retried once on a fresh worker, forcing the WASM provider if WebGPU was
// in use. A cached model therefore never needs a reconnect to become
// usable again; only genuinely missing files surface as "Missing ...".
export type EnglishAudio = { samples: Float32Array; sampleRate: number };

let worker: Worker | undefined;
let serial = 0;
type Pending = {
  resolve: (audio: EnglishAudio) => void;
  reject: (e: Error) => void;
  speech: boolean;
  timer: number;
};
const pending = new Map<number, Pending>();
let preloading: Promise<void> | undefined;
// Repeated words and sentences are common in study; keep recent clips so
// replaying one is instant instead of another inference.
const cache = new Map<string, EnglishAudio>();

const provider = () =>
  localStorage["sora.ttsProvider"] === "wasm" ? "wasm" : "webgpu";

function killWorker(error: Error) {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
  worker?.terminate();
  worker = undefined;
  preloading = undefined;
}

function ensureWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./english-tts-worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) => {
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      clearTimeout(entry.timer);
      if (data.error) entry.reject(Error(data.error));
      else
        entry.resolve({
          samples: data.samples ?? new Float32Array(),
          sampleRate: data.sampleRate ?? 24000,
        });
    };
    worker.onerror = (event) => {
      killWorker(Error(event.message || "English voice failed"));
    };
  }
  return worker;
}

function request(text?: string, rate = 1): Promise<EnglishAudio> {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    // Model load from cache plus session creation can take a while on a
    // phone, but never minutes; synthesis of one segment likewise.
    const timeout = text === undefined ? 120_000 : 90_000;
    const timer = window.setTimeout(() => {
      // A hung worker (e.g. WebGPU session creation) must not block every
      // later request behind its queue: kill it and let the retry below
      // start fresh on WASM.
      killWorker(Error("English voice timed out"));
    }, timeout);
    pending.set(id, { resolve, reject, speech: text !== undefined, timer });
    try {
      ensureWorker().postMessage({ id, text, rate, provider: provider() });
    } catch (error) {
      pending.delete(id);
      clearTimeout(timer);
      reject(error as Error);
    }
  });
}

async function requestWithRecovery(
  text?: string,
  rate = 1,
): Promise<EnglishAudio> {
  try {
    return await request(text, rate);
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    if (message === "cancelled") throw error;
    // Missing files are handled by the service worker's network fallback
    // on the next fetch; one retry covers a just-completed download.
    // Any other failure (crash, timeout, provider) retries on a fresh
    // worker pinned to WASM, and remembers that choice.
    if (!/Missing/.test(message)) localStorage["sora.ttsProvider"] = "wasm";
    killWorker(Error("English voice restarting"));
    return request(text, rate);
  }
}

// Load the model and lexicon ahead of first use. Safe to call repeatedly;
// a failed preload can be retried by the next call or synthesis.
export function preloadEnglishTts(): Promise<void> {
  preloading ??= requestWithRecovery()
    .then(() => undefined)
    .catch((error) => {
      preloading = undefined;
      throw error;
    });
  return preloading;
}

export async function synthesizeEnglish(
  text: string,
  rate = 1,
): Promise<EnglishAudio> {
  const key = rate + ":" + text.trim().toLowerCase();
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const audio = await requestWithRecovery(text, rate);
  if (!audio.samples.length) throw Error("Nothing to speak");
  cache.set(key, audio);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  return audio;
}

// Abandon in-flight synthesis (the player was stopped or superseded).
export function cancelEnglishTts() {
  const speech = [...pending.values()].filter((entry) => entry.speech);
  if (!speech.length) return;
  // Terminate rather than queue behind a cancelled synthesis: the model
  // reloads from cache, while a stuck inference could block for minutes.
  killWorker(Error("cancelled"));
}

export function hasLocalEnglishVoice(): boolean {
  return !!window.speechSynthesis
    ?.getVoices()
    .some(
      (voice) =>
        voice.localService &&
        voice.lang.toLowerCase().split(/[-_]/)[0] === "en",
    );
}

// Any English system voice (not only localService ones — Android's
// Google voices often report localService=false yet speak on-device)
// is preferred over the bundled model; the model is the offline /
// no-voice fallback and still preloads when no local voice exists.
export function hasEnglishVoice(): boolean {
  return !!window.speechSynthesis
    ?.getVoices()
    .some((voice) => voice.lang.toLowerCase().split(/[-_]/)[0] === "en");
}
