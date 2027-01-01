import { asset, studyPack } from "./pack.ts";
import { locate, tensor, region, type Point } from "./detector.ts";
import { vocabulary, type Example, type Choice } from "./recognition.ts";
import * as ort from "onnxruntime-web/webgpu";
import { knowledge } from "./knowledge.ts";
import { schedule, decode, search } from "./grounding.ts";
ort.env.wasm.numThreads = 1;
const canvas = new OffscreenCanvas(256, 256);
const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
ctx.imageSmoothingQuality = "high";
let provider = "webgpu";
// image.onnx ships as <24 MiB chunks (Cloudflare Pages single-file cap is
// 25 MiB); the service worker precaches them with aggregated progress, and
// here they are reassembled into the exact original bytes for ORT.
async function loadImageModel(): Promise<Uint8Array> {
  if (import.meta.env.VITE_MODEL_URL)
    return new Uint8Array(
      await (await fetch(import.meta.env.VITE_MODEL_URL)).arrayBuffer(),
    );
  const manifest = await (await fetch(asset("image-model.json"))).json();
  const parts = await Promise.all(
    manifest.chunks.map(async (name: string) => {
      const res = await fetch(asset(name));
      if (!res.ok) throw Error(name + " " + res.status);
      return new Uint8Array(await res.arrayBuffer());
    }),
  );
  const model = new Uint8Array(manifest.size);
  let offset = 0;
  for (const part of parts) {
    model.set(part, offset);
    offset += part.length;
  }
  if (offset !== manifest.size) throw Error("Invalid image model size");
  return model;
}
async function init() {
  const kg = await knowledge();
  const bank = decode(
    new Int8Array(
      await (await fetch(asset(studyPack.embeddings))).arrayBuffer(),
    ),
  );
  if (bank.length !== 768 * kg.length) throw Error("Invalid vocabulary");
  self.postMessage({ stage: 38 });
  const model = await loadImageModel();
  self.postMessage({ stage: 68 });
  async function create(ep: string) {
    provider = ep;
    return ort.InferenceSession.create(model, { executionProviders: [ep] });
  }
  let session = await ("gpu" in navigator
    ? create("webgpu").catch(() => create("wasm"))
    : create("wasm"));
  async function encode() {
    const pixels = ctx.getImageData(0, 0, 256, 256).data;
    const x = new Float32Array(3 * 65536);
    for (let i = 0; i < 65536; i++)
      for (let c = 0; c < 3; c++)
        x[c * 65536 + i] = pixels[i * 4 + c] / 127.5 - 1;
    const input = {
      pixel_values: new ort.Tensor("float32", x, [1, 3, 256, 256]),
    };
    let y;
    try {
      y = await session.run(input, ["pooler_output"]);
    } catch (e) {
      if (provider === "wasm") throw e;
      session = await create("wasm");
      y = await session.run(input, ["pooler_output"]);
    }
    const vector = y.pooler_output.data as Float32Array;
    const norm = Math.hypot(...vector);
    return vector.map((v) => v / norm);
  }
  const { recognize, pair } = vocabulary(kg);
  const detectorCanvas = new OffscreenCanvas(416, 416);
  const dc = detectorCanvas.getContext("2d", { willReadFrequently: true })!;
  let detector: ort.InferenceSession | undefined,
    disabled = false;
  async function detect(frame: ImageBitmap, point: Point) {
    if (disabled) return;
    try {
      detector ??= await ort.InferenceSession.create(asset("nanodet.onnx"), {
        executionProviders: ["wasm"],
        logSeverityLevel: 3,
      });
      const w = frame.width,
        h = frame.height,
        ratio = 416 / Math.max(w, h);
      dc.fillStyle = "#000";
      dc.fillRect(0, 0, 416, 416);
      dc.drawImage(
        frame,
        (416 - w * ratio) / 2,
        (416 - h * ratio) / 2,
        w * ratio,
        h * ratio,
      );
      const pixels = tensor(dc.getImageData(0, 0, 416, 416).data);
      const outputs = await detector.run({
        "input.1": new ort.Tensor("float32", pixels, [1, 3, 416, 416]),
      });
      return locate(Object.values(outputs), w, h, point);
    } catch (error) {
      disabled = true;
      console.warn("NanoDet unavailable, using crops", error);
    }
  }
  let global: number[] = [];
  let prior:
    | {
        result: ReturnType<typeof recognize>;
        x: number;
        y: number;
        size: number;
      }
    | undefined;
  async function scan(
    frame: ImageBitmap,
    pass: number,
    focus: boolean,
    tap?: Point,
  ) {
    const t = performance.now(),
      w = frame.width,
      h = frame.height;
    if (!pass) {
      global = [];
      prior = undefined;
    }
    const point = tap ?? { x: w / 2, y: h / 2 };
    // If a tap stays unresolved, inspect a smaller region under the finger.
    const detail = !!tap && pass % 4 >= 2;
    const detection = detail ? undefined : await detect(frame, point);
    const boxes = schedule(w, h, pass, focus);
    if (detection || tap) {
      const side = detection
        ? detection.size * (pass % 2 ? 1.05 : 1.25)
        : Math.min(w, h) *
          (detail ? (pass % 2 ? 0.28 : 0.36) : pass % 2 ? 0.42 : 0.56);
      boxes.splice(0, boxes.length, region(w, h, detection ?? point, side));
    }
    const context = !tap && !detection && pass % 12 === 2 && !focus;
    if (context) {
      ctx.drawImage(frame, 0, 0, 256, 256);
      global = search(await encode(), bank);
    }
    const hits = [];
    let own = "",
      choices: Choice[] = [],
      proposalVector: Float32Array | undefined;
    for (const [j, box] of boxes.entries()) {
      const { x, y, size } = box;
      ctx.drawImage(
        frame,
        x - size / 2,
        y - size / 2,
        size,
        size,
        0,
        0,
        256,
        256,
      );
      const vector = await encode();
      const result = recognize(
        search(vector, bank),
        vector,
        examples,
        detection,
      );
      if (j === 0) {
        // Crop padding may shift at a screen edge. Keep the pointer on the
        // detected object (or the tap) instead of the padded crop center.
        box.x = detection?.x ?? point.x;
        box.y = detection?.y ?? point.y;
        const previous = prior;
        prior = { ...box, result };
        if (
          !previous ||
          Math.hypot(previous.x - box.x, previous.y - box.y) >
            0.45 * Math.min(previous.size, box.size)
        )
          continue;
        const paired = pair(previous.result, result, !!tap);
        choices = paired.choices;
        own = paired.own;
        if (choices.length || own) proposalVector = vector;
        if (paired.index >= 0)
          hits.push({
            ...box,
            index: paired.index,
            score: result.score || result.evidence,
            context: global[paired.index] ?? 0,
            vector,
            confirmed: true,
          });
      } else if (result.index >= 0) {
        hits.push({
          ...box,
          index: result.index,
          score: result.score,
          context: global[result.index] ?? 0,
          vector,
        });
      }
    }
    return {
      hits,
      boxes,
      choices,
      proposalVector,
      own,
      detected: detection?.label,
      detectorAvailable: !disabled,
      provider,
      ms: performance.now() - t,
      count: boxes.length + Number(context),
    };
  }
  return {
    scan,
    async embed(frame: ImageBitmap) {
      ctx.drawImage(frame, 0, 0, 256, 256);
      return encode();
    },
  };
}
let examples: Example[] = [];
const ready = init();
ready
  .then(() => self.postMessage({ ready: true }))
  .catch((error) => self.postMessage({ error: String(error) }));
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.examples) {
    examples = data.examples;
    return;
  }
  const { frame, pass, epoch, focus, tap, request } = data;
  queue = queue.then(async () => {
    try {
      const engine = await ready;
      if (request)
        self.postMessage({ request, vector: await engine.embed(frame) });
      else
        self.postMessage({
          ...(await engine.scan(frame, pass, focus, tap)),
          epoch,
        });
    } catch (error) {
      self.postMessage({ error: String(error), request, epoch });
    } finally {
      frame.close();
    }
  });
};
