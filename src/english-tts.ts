// Main-thread client for the offline English voice worker
// (english-tts-worker.ts). The worker, model session and lexicon are only
// created when preloadEnglishTts or synthesizeEnglish is first called, so
// Japanese-only use with a system English voice pays nothing at runtime;
// the files themselves are precached by the service worker either way.
//
// One shared initialization, with a bounded timeout and retry on the next tap.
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
    const active = worker;
    worker.onerror = (event) => {
      if (active !== worker) return;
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
    const timeout = text === undefined ? 15_000 : 30_000;
    const timer = window.setTimeout(() => {
      killWorker(Error("English voice timed out"));
    }, timeout);
    pending.set(id, { resolve, reject, speech: text !== undefined, timer });
    try {
      ensureWorker().postMessage({ id, text, rate, provider: "wasm" });
    } catch (error) {
      pending.delete(id);
      clearTimeout(timer);
      reject(error as Error);
    }
  });
}

// Load the model and lexicon ahead of first use. Safe to call repeatedly;
// a failed preload can be retried by the next call or synthesis.
export function preloadEnglishTts(): Promise<void> {
  if (!preloading) {
    const task = request()
      .then(() => undefined)
      .catch((error) => {
        if (preloading === task) preloading = undefined;
        throw error;
      });
    preloading = task;
  }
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
  await preloadEnglishTts();
  const audio = await request(text, rate);
  if (!audio.samples.length) throw Error("Nothing to speak");
  cache.set(key, audio);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  return audio;
}

// Abandon in-flight synthesis (the player was stopped or superseded).
export function cancelEnglishTts() {
  // Keep the initialized model alive, even if the user taps another word.
  for (const [id, entry] of pending) {
    if (!entry.speech) continue;
    pending.delete(id);
    clearTimeout(entry.timer);
    entry.reject(Error("cancelled"));
    worker?.postMessage({ cancel: id });
  }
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
