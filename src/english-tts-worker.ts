// Offline English voice: Kokoro-82M v1.0, q8-quantized ONNX
// (onnx-community/Kokoro-82M-v1.0-ONNX, Apache-2.0), af_heart voice.
// Model, config vocab and voice pack are precached by the service worker
// (scripts/prepare.sh), so synthesis works fully offline after install.
import * as ort from "onnxruntime-web/webgpu";
import { asset } from "./pack.ts";
import { parseLexicon, phonemize, kokoroIds, splitChunks, type Lexicon } from "./english-phonemes.ts";
// Threaded WASM needs cross-origin isolation (SharedArrayBuffer), which
// GitHub Pages does not provide; asking for threads there can make session
// creation fail outright, so fall back to a single thread.
ort.env.wasm.numThreads = (self as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated
  ? Math.min(4, navigator.hardwareConcurrency || 1)
  : 1;
type Voice = { session: ort.InferenceSession; lexicon: Lexicon; vocab: Record<string, number>; style: Float32Array; provider: string };
const SAMPLE_RATE = 24000;
let voice: Promise<Voice> | undefined;
const cancelled = new Set<number>();
async function load(preferred = "webgpu"): Promise<Voice> {
  if (voice) {
    const loaded = await voice.catch(() => undefined);
    if (loaded && (preferred === "wasm" ? loaded.provider === "wasm" : true))
      return loaded;
    voice = undefined;
  }
  const task = (voice = (async () => {
    const get = async (name: string) => {
      const r = await fetch(asset(name));
      if (!r.ok) throw Error("Missing " + name);
      return r;
    };
    const [model, config, lexiconText, styleBuf] = await Promise.all([
      get("kokoro.onnx").then((r) => r.arrayBuffer()),
      get("kokoro-config.json").then((r) => r.json()),
      get("english-lexicon.txt").then((r) => r.text()),
      get("kokoro-voice.bin").then((r) => r.arrayBuffer()),
    ]);
    if (model.byteLength < 10_000_000 || styleBuf.byteLength < 100_000 || !config.vocab)
      throw Error("Missing kokoro model files");
    const providers =
      preferred === "wasm" ? ["wasm"] : ["webgpu", "wasm"];
    let lastError: unknown;
    for (const provider of providers) {
      try {
        const session = await ort.InferenceSession.create(
          new Uint8Array(model),
          { executionProviders: [provider], logSeverityLevel: 3, graphOptimizationLevel: "all" },
        );
        return {
          session,
          lexicon: parseLexicon(lexiconText),
          vocab: config.vocab,
          style: new Float32Array(styleBuf),
          provider,
        };
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError ?? Error("English voice failed");
  })().catch((e) => {
    if (voice === task) voice = undefined;
    throw e;
  }));
  return task;
}
async function synthesize(id: number, text: string, rate: number, preferred = "webgpu", retried = false): Promise<void> {
  const { session, lexicon, vocab, style, provider } = await load(preferred);
  const pieces: Float32Array[] = [];
  for (const chunk of splitChunks(text, 220)) {
    if (cancelled.has(id)) return;
    const ids = kokoroIds(phonemize(chunk, lexicon), vocab).slice(0, 512);
    if (ids.length < 3) continue;
    const n = Math.max(0, Math.min(509, ids.length - 3));
    let output: ort.InferenceSession.OnnxValueMapType;
    try {
      output = await session.run({
        input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
        style: new ort.Tensor("float32", style.slice(n * 256, n * 256 + 256), [1, 256]),
        speed: new ort.Tensor("float32", Float32Array.from([rate]), [1]),
      });
    } catch (error) {
      // A WebGPU session can be created yet fail at run time on some
      // phones; rebuild on WASM and retry once instead of giving up.
      if (provider !== "wasm" && !retried) {
        voice = undefined;
        return synthesize(id, text, rate, "wasm", true);
      }
      throw error;
    }
    const audio = output[session.outputNames[0]].data as Float32Array;
    if (pieces.length) pieces.push(new Float32Array(SAMPLE_RATE / 8));
    pieces.push(audio);
  }
  if (cancelled.has(id)) return;
  if (!pieces.length) throw Error("Nothing to speak");
  const samples = new Float32Array(pieces.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of pieces) { samples.set(p, at); at += p.length; }
  (self as unknown as Worker).postMessage({ id, samples, sampleRate: SAMPLE_RATE }, [samples.buffer]);
}
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.cancel !== undefined) { cancelled.add(data.cancel); return; }
  const { id, text, rate, provider } = data;
  queue = queue.then(async () => {
    try {
      if (text === undefined) {
        const loaded = await load(provider);
        // Warm up inference (shader compile / WASM kernels) during
        // preload so the first tap does not pay it.
        try { await synthesize(-1, "Sora.", 1, provider); } catch {}
        self.postMessage({ id, ready: true, provider: loaded.provider });
      }
      else await synthesize(id, text, rate ?? 1, provider);
    } catch (error) { self.postMessage({ id, error: String(error) }); }
    finally { cancelled.delete(id); }
  });
};
