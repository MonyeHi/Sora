import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { projection } from "./projection.mjs";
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
writeFileSync(
  "dist/sw.js",
  `
const id='${id}',files=${JSON.stringify(files)},sizes=${JSON.stringify(sizes)}
const assets=${JSON.stringify(assets)}
const integrity=${JSON.stringify(integrity)}
const prefix='sora-model-'+new URL(self.registration.scope).pathname+'-'
const bucket=path=>assets[path]?prefix+assets[path]:id
// Cross-origin isolation unlocks SharedArrayBuffer, hence multithreaded
// WASM for Kitten/SigLIP on GitHub Pages (which sends no COOP/COEP).
const isolated=res=>{const h=new Headers(res.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','same-origin');return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h})}
let total=Object.values(sizes).reduce((a,b)=>a+b,0)
async function verified(bytes,hash){
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===hash
}
// Import the previous release's offline files once, without a network request.
async function reuse(path){
 const target=await caches.open(bucket(path))
 const existing=await target.match(path)
 if(existing){
   // A cached model is only reused after integrity verification; a
   // truncated/corrupt entry is dropped so install can fetch it again
   // instead of failing every offline launch.
   if(await verified(await existing.arrayBuffer(),integrity[path]))return true
   await target.delete(path)
 }
 for(const name of await caches.keys()){
   if(name===id)continue
   if(!name.startsWith('sora-app-')&&!name.startsWith(prefix))continue
   const old=await caches.open(name)
   const candidate=await old.match(path)
   if(candidate&&await verified(await candidate.arrayBuffer(),integrity[path])){
     await target.put(path,await old.match(path))
     return true
   }
 }
 return false
}
const update=!!self.registration.active
async function report(loaded){for(const c of await clients.matchAll({includeUncontrolled:true}))if(c.url.startsWith(self.registration.scope))c.postMessage({type:'sora-download',update,loaded,total,pct:total?Math.min(100,Math.floor(loaded/total*100)):100})}
self.addEventListener('install',e=>e.waitUntil((async()=>{
const remaining=[]
total=0
for(const path of files){
 if(await reuse(path))continue
 remaining.push(path)
 total+=sizes[path]
}
let loaded=0;await report(0)
let last=0
const pending=remaining.sort((a,b)=>sizes[b]-sizes[a])
async function download(){
 while(pending.length){
 const path=pending.shift()
 const res=await fetch(path,{cache:"reload"});if(!res.ok)throw Error(path+' '+res.status)
 const stream=res.body.pipeThrough(new TransformStream({transform(chunk,controller){
 loaded+=chunk.byteLength
 if(loaded-last>=Math.max(16384,total/120)){last=loaded;report(loaded)}
 controller.enqueue(chunk)
 }}))
 const headers=new Headers(res.headers)
 headers.delete('content-encoding');headers.delete('content-length')
 let response=new Response(stream,{headers})
 if(assets[path]||sizes[path]>100000){
   const bytes=await response.arrayBuffer()
   if(!await verified(bytes,integrity[path]))throw Error('Invalid model or runtime: '+path)
   response=new Response(bytes,{headers})
 }
await (await caches.open(bucket(path))).put(path,response)
 }
}
await Promise.all([download(),download(),download()])
await report(total);await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
const keep=new Set([id,...Object.keys(assets).map(bucket)])
for(const key of await caches.keys())if((key.startsWith('sora-app-')||key.startsWith(prefix))&&!keep.has(key))await caches.delete(key)
await clients.claim()
})()))
self.addEventListener('fetch',e=>{
const url=new URL(e.request.url)
if(url.origin!==location.origin||e.request.method!=='GET'||url.pathname.startsWith('/api/')||url.pathname.startsWith('/cdn-cgi/'))return
const scope=new URL(self.registration.scope).pathname
if(!url.pathname.startsWith(scope))return
const rel=url.pathname.slice(scope.length)||'index.html'
e.respondWith((async()=>{
 const cache=await caches.open(bucket(rel))
 const hit=await cache.match(rel)
 if(hit)return isolated(hit)
 // Cache miss must not be a permanent 404: if we are online, fetch the
 // file (e.g. Kokoro model/voice/config after an interrupted install),
 // verify it when this release knows its hash, cache it for offline use,
 // and serve it. Only a genuinely offline miss returns 404.
 try{
   const res=await fetch(e.request)
   if(!res.ok||e.request.headers.has('range'))return isolated(res)
   const headers=new Headers(res.headers)
   headers.delete('content-encoding');headers.delete('content-length')
   if(integrity[rel]){
     const bytes=await res.clone().arrayBuffer()
     if(await verified(bytes,integrity[rel]))await cache.put(rel,new Response(bytes,{headers}))
     return isolated(new Response(bytes,{headers}))
   }
   await cache.put(rel,new Response(await res.clone().arrayBuffer(),{headers}))
   return isolated(res)
 }catch{
   return new Response('',{status:404})
 }
})())
})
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
