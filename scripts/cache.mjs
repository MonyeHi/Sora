import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => (f.parentPath + "/" + f.name).slice(5));
const sizes = Object.fromEntries(
  files.map((p) => [p, statSync("dist/" + p).size]),
);
const assets = Object.fromEntries(
  files
    .filter((p) => p === "japanese.bin" || /\.(onnx|wasm)$/.test(p))
    .map((p) => [
      p,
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
const prefix='sora-model-'+new URL(self.registration.scope).pathname+'-'
const bucket=path=>assets[path]?prefix+assets[path]:id
let total=Object.values(sizes).reduce((a,b)=>a+b,0)
async function verified(bytes,hash){
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===hash
}
// Import the previous release's offline files once, without a network request.
async function reuse(path){
 const target=await caches.open(bucket(path))
 if(await target.match(path))return true
 for(const name of await caches.keys()){
   if(!name.startsWith('sora-app-'))continue
   const old=await caches.open(name)
   const candidate=await old.match(path)
   if(candidate&&await verified(await candidate.arrayBuffer(),assets[path])){
     await target.put(path,await old.match(path))
     return true
   }
 }
 return false
}
async function report(loaded){for(const c of await clients.matchAll({includeUncontrolled:true}))c.postMessage({type:'sora-download',loaded,total,pct:total?Math.round(loaded/total*100):100})}
self.addEventListener('install',e=>e.waitUntil((async()=>{
const remaining=[]
total=0
for(const path of files){
 if(assets[path]&&await reuse(path))continue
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
 if(loaded-last>=1048576){last=loaded;report(loaded)}
 controller.enqueue(chunk)
 }}))
 const headers=new Headers(res.headers)
 headers.delete('content-encoding');headers.delete('content-length')
 let response=new Response(stream,{headers})
 if(assets[path]){
   const bytes=await response.arrayBuffer()
   if(!await verified(bytes,assets[path]))throw Error('Invalid model or runtime: '+path)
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
if(url.origin!==location.origin||e.request.method!=='GET')return
const scope=new URL(self.registration.scope).pathname
if(!url.pathname.startsWith(scope))return
const rel=url.pathname.slice(scope.length)||'index.html'
e.respondWith((async()=>await (await caches.open(bucket(rel))).match(rel)||new Response('',{status:404}))())
})
`,
);
