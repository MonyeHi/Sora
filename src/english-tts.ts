// Main-thread client for the offline English voice worker
// (english-tts-worker.ts). The worker, model session and lexicon are only
// created when preloadEnglishTts or synthesizeEnglish is first called, so
// Japanese-only use with a system English voice pays nothing at runtime;
// the files themselves are precached by the service worker either way.
export type EnglishAudio = { samples: Float32Array; sampleRate: number };

let worker: Worker | undefined;
let serial = 0;
const pending = new Map<
  number,
  {
    resolve: (audio: EnglishAudio) => void;
    reject: (e: Error) => void;
    speech: boolean;
  }
>();
let preloading: Promise<void> | undefined;
// Repeated words and sentences are common in study; keep recent clips so
// replaying one is instant instead of another inference.
const cache = new Map<string, EnglishAudio>();

function ensureWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./english-tts-worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) => {
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      if (data.error) entry.reject(Error(data.error));
      else
        entry.resolve({
          samples: data.samples ?? new Float32Array(),
          sampleRate: data.sampleRate ?? 22050,
        });
    };
    worker.onerror = (event) => {
      const error = Error(event.message || "English voice failed");
      for (const entry of pending.values()) entry.reject(error);
      pending.clear();
      worker?.terminate();
      worker = undefined;
      preloading = undefined;
    };
  }
  return worker;
}

function request(text?: string, rate = 1): Promise<EnglishAudio> {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, speech: text !== undefined });
    ensureWorker().postMessage({ id, text, rate });
  });
}

// Load the model and lexicon ahead of first use. Safe to call repeatedly;
// a failed preload can be retried by the next call or synthesis.
export function preloadEnglishTts(): Promise<void> {
  preloading ??= request()
    .then(() => undefined)
    .catch((error) => {
      preloading = undefined;
      throw error;
    });
  return preloading;
}

export async function synthesizeEnglish(text: string, rate = 1): Promise<EnglishAudio> {
  const key = rate + ':' + text.trim().toLowerCase();
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const audio = await request(text, rate);
  cache.set(key, audio);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  return audio;
}

// Abandon in-flight synthesis (the player was stopped or superseded).
export function cancelEnglishTts() {
  for (const [id, entry] of pending) {
    if (!entry.speech) continue;
    worker?.postMessage({ cancel: id });
    entry.reject(Error("cancelled"));
    pending.delete(id);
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
