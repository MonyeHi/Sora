// Memory Palace's Pizza v37 Japanese pipeline. No synthesizer ships to clients.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
const [dir, shard, workers] = process.argv.slice(2);
const pkg = (name) => import(pathToFileURL(join(dir, name + ".js")));
const { default: init, Voice } = await pkg("runtime");
const frontend = await pkg("frontend-jpn");
const bytes = (file) => fs.readFileSync(join(dir, file));
await init({ module_or_path: bytes("runtime_bg.wasm") });
await frontend.default({ module_or_path: bytes("frontend-jpn_bg.wasm") });
const voice = new Voice(bytes("jp.bin"));
const words = JSON.parse(bytes("lines.json"));
for (let i = Number(shard); i < words.length; i += Number(workers)) {
  const file = join(dir, i + ".raw");
  if (fs.existsSync(file)) continue;
  const phones = frontend.phonemize("jpn", words[i] + "。");
  const pcm = voice.speakFrontEnd(phones, JSON.stringify({ seed: 42 }));
  if (
    voice.sampleRate !== 24000 ||
    pcm.length < 2400 ||
    !pcm.every(Number.isFinite)
  )
    throw Error("Invalid clip " + i);
  fs.writeFileSync(
    file,
    Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  );
}
