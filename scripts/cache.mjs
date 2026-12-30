import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => (f.parentPath + "/" + f.name).slice(4));
const hash = createHash("sha256");
for (const path of files) hash.update(path).update(readFileSync("dist" + path));
const id = "sora-" + hash.digest("hex").slice(0, 16);
writeFileSync(
  "dist/sw.js",
  `
const id='${id}'
self.addEventListener('install',e=>e.waitUntil(caches.open(id).then(c=>c.addAll(${JSON.stringify(files)}))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
for(const key of await caches.keys())if(key.startsWith('sora-')&&key!==id)await caches.delete(key)
await clients.claim()
})()))
self.addEventListener('fetch',e=>e.respondWith((async()=>{
const url=new URL(e.request.url)
if(url.origin!==location.origin)return Response.error()
return await (await caches.open(id)).match(url.pathname==='/'?'/index.html':url.pathname)||new Response('',{status:404})
})()))
`,
);
