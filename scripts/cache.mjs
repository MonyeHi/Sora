import { gzipSync } from "node:zlib";
import {
  unlinkSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  statSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { projection } from "./projection.mjs";
// Older build caches may still contain retired reader binaries.
for (const file of readdirSync("dist")) {
  if (/^ocr[-.]/.test(file)) unlinkSync("dist/" + file);
}
const kgPath = "dist/kg.json";
writeFileSync(
  kgPath,
  JSON.stringify(projection(JSON.parse(readFileSync(kgPath, "utf8")))),
);
const html = readFileSync("dist/index.html", "utf8");
const inline = html.match(/<script>([^]*?)<\/script>/)?.[1];
if (!inline) throw Error("Missing theme initialization");
const themeHash = createHash("sha256").update(inline).digest("base64");
const policy =
  "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; script-src 'self' 'wasm-unsafe-eval' 'sha256-" +
  themeHash +
  "'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.github.com blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:";
writeFileSync(
  "dist/index.html",
  html.replace(
    "<head>",
    '<head>\n    <meta http-equiv="Content-Security-Policy" content="' +
      policy +
      '">',
  ),
);
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => (f.parentPath + "/" + f.name).slice(5))
  .filter((path) => !path.startsWith("packs/") || path.startsWith("packs/ja/"));
const sizes = Object.fromEntries(
  files.map((p) => [p, statSync("dist/" + p).size]),
);
const assets = Object.fromEntries(
  files
    .filter(
      (p) =>
        p === "japanese.bin" ||
        p === "sentences.bin" ||
        p === "english-lexicon.txt" ||
        p === "kitten-vocab.json" ||
        p === "kitten-voice.bin" ||
        /(\.onnx(\.\d+)?|\.wasm)$/.test(p),
    )
    .map((p) => [
      p,
      createHash("sha256")
        .update(readFileSync("dist/" + p))
        .digest("hex"),
    ]),
);
const integrity = Object.fromEntries(
  files.map((p) => [
    p,
    assets[p] ??
      createHash("sha256")
        .update(readFileSync("dist/" + p))
        .digest("hex"),
  ]),
);
const hash = createHash("sha256");
for (const path of files)
  hash.update(path).update(readFileSync("dist/" + path));
const id = "sora-app-" + hash.digest("hex").slice(0, 16);
// Keep canonical URLs and hashes so installed clients can reuse the entire
// previous release. Only the transport uses immutable, independently resumable parts.
const parts = {};
let coreBytes = 0,
  allBytes = 0;
const extras = files.filter((path) =>
  /^(kitten|english-lexicon|japanese\.|sentences\.)/.test(path),
);
for (const path of files) {
  let bytes = sizes[path];
  if (bytes >= 450000) {
    const input = readFileSync("dist/" + path);
    const pieces = (parts[path] = []);
    bytes = 0;
    const step = 2 * 1024 * 1024;
    for (let start = 0; start < input.length; start += step) {
      const raw = input.subarray(start, start + step);
      const gzip = gzipSync(raw, { level: 6 });
      const packed = gzip.length < raw.length * 0.99 ? gzip : raw;
      const digest = createHash("sha256").update(packed).digest("hex");
      writeFileSync("dist/assets/" + digest + ".bin", packed);
      pieces.push([digest, packed.length, packed !== raw]);
      bytes += packed.length;
    }
  }
  allBytes += bytes;
  if (!extras.includes(path)) coreBytes += bytes;
}
console.log("Offline transport bytes", {
  coreBytes,
  allBytes,
  original: Object.values(sizes).reduce((a, b) => a + b),
});
writeFileSync(
  "dist/sw.js",
  `
const id='${id}',files=${JSON.stringify(files)},sizes=${JSON.stringify(sizes)}
const assets=${JSON.stringify(assets)}
const integrity=${JSON.stringify(integrity)}
const parts=${JSON.stringify(parts)}
const extras=${JSON.stringify(extras)}
${readFileSync("scripts/offline.js", "utf8")}
`,
);
// Cloudflare Pages reads _headers; GitHub Pages ignores it. COOP/COEP here
// give crossOriginIsolated (multithreaded WASM) from the first response,
// matching what the service worker injects on GitHub Pages.
writeFileSync(
  "dist/_headers",
  `/*
  Content-Security-Policy: ${policy}; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/image.onnx.*
  Cache-Control: public, max-age=86400
/kitten.onnx
  Cache-Control: public, max-age=86400
`,
);
