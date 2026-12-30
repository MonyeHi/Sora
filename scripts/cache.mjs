import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => (f.parentPath + "/" + f.name).slice(5));
const sizes = Object.fromEntries(
  files.map((p) => [p, statSync("dist/" + p).size]),
);
const hash = createHash("sha256");
for (const path of files)
  hash.update(path).update(readFileSync("dist/" + path));
const id = "sora-app-" + hash.digest("hex").slice(0, 16);
writeFileSync(
  "dist/sw.js",
  `
const id='${id}',files=${JSON.stringify(files)},sizes=${JSON.stringify(sizes)}
const total=Object.values(sizes).reduce((a,b)=>a+b,0)
async function report(loaded){for(const c of await clients.matchAll({includeUncontrolled:true}))c.postMessage({type:'sora-download',loaded,total,pct:total?Math.round(loaded/total*100):100})}
self.addEventListener('install',e=>e.waitUntil((async()=>{
const cache=await caches.open(id);let loaded=0;await report(0)
let last=0
const pending=files.slice().sort((a,b)=>sizes[b]-sizes[a])
async function download(){
 while(pending.length){
 const path=pending.shift()
 const res=await fetch(path);if(!res.ok)throw Error(path+' '+res.status)
 const stream=res.body.pipeThrough(new TransformStream({transform(chunk,controller){
 loaded+=chunk.byteLength
 if(loaded-last>=1048576){last=loaded;report(loaded)}
 controller.enqueue(chunk)
 }}))
 const headers=new Headers(res.headers)
 headers.delete('content-encoding');headers.delete('content-length')
 await cache.put(path,new Response(stream,{headers}))
 }
}
await Promise.all([download(),download(),download()])
await report(total);await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
for(const key of await caches.keys())if(key.startsWith('sora-app-')&&key!==id)await caches.delete(key)
await clients.claim()
})()))
self.addEventListener('fetch',e=>{
const url=new URL(e.request.url)
if(url.origin!==location.origin||e.request.method!=='GET')return
const scope=new URL(self.registration.scope).pathname
if(!url.pathname.startsWith(scope))return
const rel=url.pathname.slice(scope.length)||'index.html'
e.respondWith((async()=>await (await caches.open(id)).match(rel)||new Response('',{status:404}))())
})
`,
);
