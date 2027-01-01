import * as ort from "onnxruntime-web/webgpu";
import { asset } from "./pack.ts";
import { regions, decodeLine, type Region } from "./ocr.ts";
ort.env.wasm.numThreads = 1;
ort.env.logLevel = "error";
async function load() {
  const session = (name: string) =>
    ort.InferenceSession.create(asset("ocr-" + name + ".onnx"), {
      executionProviders: ["wasm"],
    });
  const [det, rec, dict] = await Promise.all([
    session("det"),
    session("rec"),
    fetch(asset("ocr.json")).then((r) => r.json() as Promise<string[]>),
  ]);
  return { det, rec, dict };
}
let models: ReturnType<typeof load> | undefined;
const canvas = new OffscreenCanvas(1, 1),
  ctx = canvas.getContext("2d", { willReadFrequently: true })!;
function init(w: number, h: number) {
  canvas.width = w;
  canvas.height = h;
  ctx.imageSmoothingQuality = "high";
}
async function infer(session: ort.InferenceSession, detect = false) {
  const { width: w, height: h } = canvas,
    n = w * h;
  const raw = ctx.getImageData(0, 0, w, h).data,
    pixels = new Float32Array(3 * n);
  for (let ch = 0; ch < 3; ch++) {
    const mean = detect ? [0.485, 0.456, 0.406][ch] : 0.5,
      std = detect ? [0.229, 0.224, 0.225][ch] : 0.5;
    for (let i = 0; i < n; i++)
      pixels[n * ch + i] = (raw[4 * i + 2 - ch] / 255 - mean) / std;
  }
  const result = await session.run({
    x: new ort.Tensor("float32", pixels, [1, 3, h, w]),
  });
  return result[session.outputNames[0]].data as Float32Array;
}
async function run(frame: ImageBitmap) {
  const { det, rec, dict } = await (models ??= load());
  const long = Math.max(frame.width, frame.height);
  const strip = long > 3 * Math.min(frame.width, frame.height);
  const scale = Math.min(2, (strip ? 800 : 960) / long);
  const dim = (n: number) => Math.max(32, Math.round((n * scale) / 32) * 32);
  const w = dim(frame.width),
    h = dim(frame.height);
  init(w, h);
  ctx.drawImage(frame, 0, 0, w, h);
  const boxes = regions(await infer(det, true), w, h);
  const read = async (b: Region, turn: number) => {
    const wide = turn % 2 === 0;
    const width = Math.max(
      32,
      Math.min(
        1280,
        Math.round(48 * (wide ? b.width / b.height : b.height / b.width)),
      ),
    );
    init(width, 48);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, 48);
    ctx.translate(width / 2, 24);
    ctx.scale(
      width / (wide ? b.width : b.height),
      48 / (wide ? b.height : b.width),
    );
    ctx.rotate((-turn * Math.PI) / 2 - b.angle);
    ctx.translate(-b.x, -b.y);
    ctx.drawImage(frame, 0, 0, w, h);
    return decodeLine(await infer(rec), dict);
  };
  const lines = [];
  for (const [index, box] of boxes.slice(0, 36).entries()) {
    const vertical = box.height > box.width * 1.65;
    let line = await read(box, vertical ? 1 : 0);
    if (
      line.score < 0.78 &&
      Math.max(box.width, box.height) < Math.min(box.width, box.height) * 2
    ) {
      const glyph = await read(
        {
          ...box,
          width: box.width * 1.17,
          height: box.height * 1.17,
          angle: 0,
        },
        0,
      );
      if (glyph.score > line.score) line = glyph;
    } else if (line.score < 0.75 && line.text.length !== 1) {
      const alt = await read(box, vertical ? 3 : 2);
      if (alt.score > line.score) line = alt;
    }
    // Reject standalone illustrations decoded as emoji or punctuation.
    if (/[\p{L}\p{N}]/u.test(line.text) && line.score >= 0.58) lines.push(line);
    self.postMessage({ progress: (index + 1) / Math.min(boxes.length, 36) });
  }
  // A tight single-line crop may touch the edges and fragment the mask.
  // Compare a direct reading only when detection produced little useful text.
  if (strip && lines.reduce((n, l) => n + l.text.length, 0) < 4) {
    const whole = await read(
      { x: w / 2, y: h / 2, width: w, height: h, score: 1, angle: 0 },
      h > w ? 1 : 0,
    );
    if (
      whole.score > 0.8 &&
      whole.text.length >= 4 &&
      /[\p{L}\p{N}]/u.test(whole.text)
    )
      return { lines: [whole], truncated: false };
  }
  return { lines, truncated: boxes.length > 36 };
}
self.onmessage = async ({ data: frame }: { data: ImageBitmap }) => {
  try {
    self.postMessage(await run(frame));
  } catch {
    models = undefined;
    self.postMessage({ error: true });
  } finally {
    frame.close();
  }
};
