import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => (f.parentPath + "/" + f.name).slice(5));
const hash = createHash("sha256");
for (const path of files) hash.update(path).update(readFileSync("dist/" + path));
const id = "sora-app-" + hash.digest("hex").slice(0, 16);
writeFileSync("dist/sw.js", `
const id='${id}'
self.addEventListener('install',e=>e.waitUntil(caches.open(id).then(c=>c.addAll(${JSON.stringify(files)}))))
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
`);
