const prefix = "sora-model-" + new URL(self.registration.scope).pathname + "-";
const bucket = (path) =>
  Object.hasOwn(assets, path) ? prefix + assets[path] : id;
// Cross-origin isolation unlocks SharedArrayBuffer, hence multithreaded
// WASM for Kitten/SigLIP on GitHub Pages (which sends no COOP/COEP).
const isolated = (res) => {
  const h = new Headers(res.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: h,
  });
};
async function verified(bytes, hash) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return (
    Array.from(new Uint8Array(digest), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("") === hash
  );
}
// Import the previous release's offline files once, without a network request.
async function reuse(path) {
  const target = await caches.open(bucket(path));
  const existing = await target.match(path);
  if (existing) {
    // A cached model is only reused after integrity verification; a
    // truncated/corrupt entry is dropped so install can fetch it again
    // instead of failing every offline launch.
    if (await verified(await existing.arrayBuffer(), integrity[path]))
      return true;
    await target.delete(path);
  }
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix)) continue;
    if (name === id) continue;
    if (!name.startsWith("sora-app-") && !name.startsWith(prefix)) continue;
    const old = await caches.open(name);
    const candidate = await old.match(path);
    if (
      candidate &&
      (await verified(await candidate.arrayBuffer(), integrity[path]))
    ) {
      await target.put(path, await old.match(path));
      return true;
    }
  }
  return false;
}
const update = !!self.registration.active;
const staging = "yobina-parts-" + self.registration.scope;
const inflight = new Map();
const packed = (p) => parts[p] && typeof DecompressionStream !== "undefined";
const cost = (p) =>
  packed(p) ? parts[p].reduce((n, x) => n + x[1], 0) : sizes[p];
async function broadcast(message) {
  for (const client of await clients.matchAll({ includeUncontrolled: true }))
    if (client.url.startsWith(self.registration.scope))
      client.postMessage(message);
}
// Retry only the interrupted piece. Reset the timeout as long as data flows.
async function receive(path, hash, immutable = false) {
  for (let attempt = 0; ; attempt++) {
    const abort = new AbortController();
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(), 30000);
    };
    try {
      reset();
      const res = await fetch(path, {
        cache: immutable && !attempt ? "default" : "reload",
        signal: abort.signal,
      });
      if (!res.ok) throw Error(path + " " + res.status);
      const bytes = await new Response(
        res.body.pipeThrough(
          new TransformStream({
            transform(chunk, c) {
              reset();
              c.enqueue(chunk);
            },
          }),
        ),
      ).arrayBuffer();
      if (!(await verified(bytes, hash))) throw Error("Bad digest " + path);
      return new Response(bytes, { headers: clean(res) });
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 750 * 2 ** attempt));
    } finally {
      clearTimeout(timer);
    }
  }
}
function clean(res) {
  const headers = new Headers(res.headers);
  for (const key of ["content-length", "content-encoding", "vary"])
    headers.delete(key);
  return headers;
}
const urlOf = (hash) => "assets/" + hash + ".bin";
async function assemble(path, advance) {
  const cache = await caches.open(staging);
  const chunks = [];
  for (const [hash, length, gzip] of parts[path]) {
    const url = urlOf(hash);
    let res = await cache.match(url);
    if (!res || !(await verified(await res.clone().arrayBuffer(), hash))) {
      res = await receive(url, hash, true);
      await cache.put(url, res.clone());
    }
    chunks.push(
      await new Response(
        gzip ? res.body.pipeThrough(new DecompressionStream("gzip")) : res.body,
      ).arrayBuffer(),
    );
    advance(length);
  }
  const bytes = await new Blob(chunks).arrayBuffer();
  if (!(await verified(bytes, integrity[path])))
    throw Error("Invalid file " + path);
  const type = path.endsWith(".wasm")
    ? "application/wasm"
    : path.endsWith(".json")
      ? "application/json"
      : path.endsWith(".txt")
        ? "text/plain"
        : "application/octet-stream";
  return new Response(bytes, { headers: { "Content-Type": type } });
}
async function save(path, advance) {
  const cache = await caches.open(bucket(path));
  if (await cache.match(path)) return advance(cost(path));
  const res = packed(path)
    ? await assemble(path, advance)
    : await receive(path, integrity[path]);
  await cache.put(path, res);
  if (!packed(path)) return advance(cost(path));
  const tmp = await caches.open(staging);
  await Promise.all(parts[path].map(([hash]) => tmp.delete(urlOf(hash))));
}
function ensure(path, advance = () => {}) {
  if (!inflight.has(path))
    inflight.set(
      path,
      save(path, advance).finally(() => inflight.delete(path)),
    );
  return inflight.get(path);
}
async function batch(queue, type) {
  let loaded = 0;
  const total = queue.reduce((n, p) => n + cost(p), 0);
  const report = (pct) => broadcast({ type, update, loaded, total, pct });
  await report(0);
  const advance = (n) => {
    loaded += n;
    if (total) void report(Math.min(99, Math.floor((loaded / total) * 100)));
  };
  queue.sort((a, b) => cost(b) - cost(a));
  async function download() {
    while (queue.length) await ensure(queue.shift(), advance);
  }
  await Promise.all([download(), download(), download()]);
  await report(100);
}
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const remaining = [];
      for (const path of files) {
        if ((await reuse(path)) || extras.includes(path)) continue;
        remaining.push(path);
      }
      await batch(remaining, "sora-download");
      await self.skipWaiting();
    })(),
  ),
);
let background;
self.addEventListener("message", (e) => {
  if (e.data !== "prepare-extras") return;
  background ??= (async () => {
    const missing = [];
    for (const p of extras)
      if (!(await (await caches.open(bucket(p))).match(p))) missing.push(p);
    if (missing.length) await batch(missing, "yobina-extras");
    else await broadcast({ type: "yobina-extras", pct: 100 });
  })()
    .catch(() => broadcast({ type: "yobina-extras", failed: true }))
    .finally(() => {
      background = undefined;
    });
  e.waitUntil(background);
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      const keep = new Set([id, ...Object.keys(assets).map(bucket)]);
      for (const key of await caches.keys())
        if (
          (key.startsWith("sora-app-") || key.startsWith(prefix)) &&
          !keep.has(key)
        )
          await caches.delete(key);
      await clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    url.origin !== location.origin ||
    e.request.method !== "GET" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/cdn-cgi/")
  )
    return;
  const scope = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scope)) return;
  const rel = url.pathname.slice(scope.length) || "index.html";
  e.respondWith(
    (async () => {
      const cache = await caches.open(bucket(rel));
      const hit = await cache.match(rel);
      if (hit) return isolated(hit);
      if (!Object.hasOwn(integrity, rel)) return fetch(e.request);
      try {
        await ensure(rel);
        return isolated(await cache.match(rel));
      } catch {
        return new Response("", { status: 503 });
      }
    })(),
  );
});
