// Offline English voice: Piper en_US-ljspeech-medium, int8-quantized by
// sherpa-onnx (19.3 MB, public-domain LJ Speech dataset; see
// scripts/NOTICE.txt). Runs in a worker so synthesis never freezes the
// camera UI, reusing the onnxruntime-web build the vision worker already
// ships. Phonemes come from the bundled lexicon, not eSpeak.
import * as ort from "onnxruntime-web/webgpu";
import { asset } from "./pack.ts";
import {
  parseLexicon,
  phonemize,
  phonemeIds,
  splitChunks,
  type Lexicon,
} from "./english-phonemes.ts";

ort.env.wasm.numThreads = 1;

type Voice = {
  session: ort.InferenceSession;
  lexicon: Lexicon;
  idMap: Record<string, number[]>;
  sampleRate: number;
  scales: [number, number, number];
};

let voice: Promise<Voice> | undefined;
const cancelled = new Set<number>();

function load(): Promise<Voice> {
  const task = (voice ??= (async () => {
    const [model, config, lexiconText] = await Promise.all([
      fetch(asset("english-tts.onnx")).then((res) => {
        if (!res.ok) throw Error("Missing English voice model");
        return res.arrayBuffer();
      }),
      fetch(asset("english-tts.json")).then((res) => {
        if (!res.ok) throw Error("Missing English voice config");
        return res.json();
      }),
      fetch(asset("english-lexicon.txt")).then((res) => {
        if (!res.ok) throw Error("Missing English lexicon");
        return res.text();
      }),
    ]);
    // The int8 graph's quantized operators run on the WASM provider; the
    // WebGPU provider cannot execute them and would only add a fallback.
    const session = await ort.InferenceSession.create(new Uint8Array(model), {
      executionProviders: ["wasm"],
      logSeverityLevel: 3,
    });
    return {
      session,
      lexicon: parseLexicon(lexiconText),
      idMap: config.phoneme_id_map,
      sampleRate: config.audio.sample_rate,
      scales: [
        config.inference?.noise_scale ?? 0.667,
        config.inference?.length_scale ?? 1,
        config.inference?.noise_w ?? 0.8,
      ] as [number, number, number],
    };
  })().catch((error) => {
    voice = undefined;
    throw error;
  }));
  return task;
}

async function synthesize(id: number, text: string) {
  const { session, lexicon, idMap, sampleRate, scales } = await load();
  const pieces: Float32Array[] = [];
  for (const chunk of splitChunks(text)) {
    if (cancelled.has(id)) return;
    const ids = phonemeIds(phonemize(chunk, lexicon), idMap);
    if (ids.length < 3) continue;
    const output = await session.run({
      input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [
        1,
        ids.length,
      ]),
      input_lengths: new ort.Tensor(
        "int64",
        BigInt64Array.from([BigInt(ids.length)]),
        [1],
      ),
      // noise_scale, length_scale, noise_w. The voice card's defaults for
      // this voice; the packaged config still carries older values. Speed
      // changes are applied by the player's pitch-preserving stretch.
      scales: new ort.Tensor(
        "float32",
        Float32Array.from([0.5, 1, 0.333]),
        [3],
      ),
    });
    const audio = output[session.outputNames[0]].data as Float32Array;
    if (pieces.length) pieces.push(new Float32Array(sampleRate / 8));
    pieces.push(audio);
  }
  if (cancelled.has(id)) return;
  if (!pieces.length) throw Error("Nothing to speak");
  const samples = new Float32Array(
    pieces.reduce((total, piece) => total + piece.length, 0),
  );
  let at = 0;
  for (const piece of pieces) {
    samples.set(piece, at);
    at += piece.length;
  }
  (self as unknown as Worker).postMessage({ id, samples, sampleRate }, [
    samples.buffer,
  ]);
}

// Serialize requests: one inference at a time keeps memory bounded and
// makes cancellation between chunks meaningful.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.cancel !== undefined) {
    cancelled.add(data.cancel);
    return;
  }
  const { id, text } = data;
  queue = queue.then(async () => {
    try {
      if (text === undefined) await load();
      else await synthesize(id, text);
      if (text === undefined) self.postMessage({ id, ready: true });
    } catch (error) {
      self.postMessage({ id, error: String(error) });
    } finally {
      cancelled.delete(id);
    }
  });
};
