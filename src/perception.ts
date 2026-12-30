import * as ort from "onnxruntime-web/webgpu";
import { knowledge } from "./knowledge.ts";
import { schedule, decode, match, search } from "./grounding.ts";
ort.env.wasm.numThreads = 1;
const canvas = new OffscreenCanvas(256, 256);
const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
ctx.imageSmoothingQuality = "high";
let provider = "webgpu";
async function init() {
  const kg = await knowledge();
  const bank = decode(
    new Int8Array(
      await (await fetch(import.meta.env.BASE_URL + "text.bin")).arrayBuffer(),
    ),
  );
  if (bank.length !== 768 * kg.length) throw Error("Invalid vocabulary");
  const model = new Uint8Array(
    await (
      await fetch(
        import.meta.env.VITE_MODEL_URL ||
          import.meta.env.BASE_URL + "image.onnx",
      )
    ).arrayBuffer(),
  );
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
    return search(y.pooler_output.data as Float32Array, bank);
  }
  let global: number[] = [];
  return async (frame: ImageBitmap, pass: number, focus: boolean) => {
    const t = performance.now(),
      w = frame.width,
      h = frame.height;
    if (!pass) global = [];
    if (pass % 12 === 2 && !focus) {
      ctx.drawImage(frame, 0, 0, 256, 256);
      global = await encode();
    }
    const hits = [];
    const boxes = schedule(w, h, pass, focus);
    for (const box of boxes) {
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
      const s = await encode(),
        index = match(s, kg);
      if (index >= 0)
        hits.push({
          ...box,
          index,
          score: s[index],
          context: global[index] ?? 0,
        });
    }
    return {
      hits,
      provider,
      ms: performance.now() - t,
      boxes,
      count: Number(pass % 12 === 2 && !focus) + boxes.length,
    };
  };
}
const ready = init();
ready
  .then(() => self.postMessage({ ready: true }))
  .catch((error) => self.postMessage({ error: String(error) }));
self.onmessage = async ({ data: { frame, pass, epoch, focus } }) => {
  try {
    self.postMessage({ ...(await (await ready)(frame, pass, focus)), epoch });
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    frame.close();
  }
};
