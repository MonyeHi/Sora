import type { Concept } from "./knowledge.ts";
import type { State } from "./learning.ts";
import { readLocal } from "./evidence.ts";
import { observable } from "./recognition.ts";
import { type Box } from "./grounding.ts";

type Focus = { x: number; y: number };
type Photo = { focus?: Focus; url: string; signature?: number[]; at: number };
const labeled = (r: Concept) => "labeled:" + r.uid;
const key = (r: Concept) => "picture:" + r.uid;
const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

// Compare coarse color and layout, tolerating moderate overall illumination changes.
export function different(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return false;
  const difference = a.map((v, i) => v - b[i]);
  const shift = difference.reduce((s, v) => s + v, 0) / a.length;
  return (
    difference.reduce((s, d) => s + Math.abs(d - shift), 0) / a.length > 32
  );
}
function signature(frame: HTMLCanvasElement, box: Box) {
  const c = document.createElement("canvas");
  c.width = c.height = 8;
  const ctx = c.getContext("2d")!;
  const size = Math.min(frame.width, frame.height, box.size);
  const x = Math.max(0, Math.min(box.x - size / 2, frame.width - size));
  const y = Math.max(0, Math.min(box.y - size / 2, frame.height - size));
  ctx.drawImage(frame, x, y, size, size, 0, 0, 8, 8);
  return Array.from(ctx.getImageData(0, 0, 8, 8).data).filter(
    (_, i) => i % 4 !== 3,
  );
}
// Old installs may have both a labeled view and a crop. Expose only one,
// and consolidate both keys atomically on the next save or explicit deletion.
async function savedPhoto(db: IDBDatabase, r: Concept) {
  return (
    (await readLocal<Photo>(db, labeled(r))) ??
    (await readLocal<Photo>(db, key(r)))
  );
}
function replacePhoto(db: IDBDatabase, r: Concept, photo?: Photo) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("memory", "readwrite", { durability: "strict" });
    const store = tx.objectStore("memory");
    store.delete(labeled(r));
    if (photo) store.put(photo, key(r));
    else store.delete(key(r));
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export function gallery(
  db: IDBDatabase,
  kg: Concept[],
  state: State,
  show: (r: Concept) => void,
  fail: (e: unknown) => void,
  present: (dialog: HTMLDialogElement) => void,
  memory: Awaited<ReturnType<typeof import("./examples.ts").visualMemory>>,
) {
  const sheet = el<HTMLDialogElement>("album"),
    grid = el("cards"),
    toggle = el<HTMLInputElement>("photos"),
    pip = el("pip");
  // Keep earlier discoveries accessible after changes to eligibility.
  const pool = kg.filter(
    (r) =>
      observable(r) ||
      state[r.uid]?.firstSeen !== undefined ||
      state[r.uid]?.seenDay !== undefined,
  );
  const recent = new Map<string, number[]>();
  const visited = new Set<string>();
  const checked = new Map<string, number>();
  let generation = 0,
    timer = 0,
    detailID = "";
  toggle.checked = localStorage["sora.photos"] !== "off";
  const tags = el<HTMLInputElement>("tags");
  tags.checked = localStorage["sora.tags"] !== "off";
  tags.onchange = () => {
    localStorage["sora.tags"] = tags.checked ? "on" : "off";
  };
  tags.parentElement!.hidden = !toggle.checked;
  function reset() {
    generation++;
    checked.clear();
    recent.clear();
    visited.clear();
    pip.hidden = true;
    pip.replaceChildren();
  }
  toggle.onchange = () => {
    tags.parentElement!.hidden = !toggle.checked;
    localStorage["sora.photos"] = toggle.checked ? "on" : "off";
    reset();

    grid.replaceChildren();
    el("photoPanel").replaceChildren();
  };
  function thumbnail(p: Photo, alt: string) {
    const img = new Image();
    img.alt = alt;
    if (p.focus)
      img.style.objectPosition = p.focus.x * 100 + "% " + p.focus.y * 100 + "%";
    img.src = p.url;
    img.loading = "lazy";
    return img;
  }
  function render() {
    grid.replaceChildren();
    const found = pool.filter(
      (r) =>
        state[r.uid]?.firstSeen !== undefined ||
        state[r.uid]?.seenDay !== undefined,
    );
    found.sort(
      (a, b) => (state[b.uid].lastSeen ?? 0) - (state[a.uid].lastSeen ?? 0),
    );
    el("progress").textContent =
      found.length + " of " + pool.length + " discoverable senses";
    el<HTMLProgressElement>("meter").max = pool.length;
    el<HTMLProgressElement>("meter").value = found.length;
    if (!found.length)
      grid.textContent =
        "Explore with the camera or a photo to collect your first word.";
    for (const r of found) {
      const tile = document.createElement("button");
      const title = document.createElement("strong"),
        sub = document.createElement("span");
      title.textContent = (state[r.uid].favorite ? "★ " : "") + r.name;
      sub.textContent = r.reading + " · " + r.meaning.split(",")[0];
      tile.append(title, sub);
      tile.onclick = () => show(r);
      grid.append(tile);
      if (toggle.checked)
        savedPhoto(db, r)
          .then((p) => {
            if (p && toggle.checked && tile.isConnected)
              tile.prepend(thumbnail(p, r.name));
          })
          .catch(fail);
    }
  }
  el("gallery").onclick = () => {
    render();
    present(sheet);
  };
  sheet.onclose = () => grid.replaceChildren();
  async function details(r: Concept) {
    detailID = r.uid;
    const panel = el("photoPanel");
    panel.replaceChildren();
    const m = state[r.uid];
    if (!m || (m.firstSeen === undefined && m.seenDay === undefined)) return;
    const info = document.createElement("small");
    info.textContent =
      "First seen " +
      new Date((m.firstSeen ?? m.seenDay!) * 86400000).toLocaleString() +
      " · " +
      (m.sightings ?? 1) +
      " sightings" +
      (m.lastSeen
        ? " · Last " + new Date(m.lastSeen * 86400000).toLocaleString()
        : "");
    panel.append(info);
    if (!toggle.checked) return;
    const photo = await savedPhoto(db, r);
    if (detailID !== r.uid || !toggle.checked || !info.isConnected) return;
    if (photo) {
      const image = thumbnail(photo, r.name);
      image.className = "composition";
      panel.append(image);
      const caption = document.createElement("small");
      caption.textContent =
        "Saved photo · " + new Date(photo.at).toLocaleString();
      panel.append(caption);
      memory.controls(r, image, panel);
      const remove = document.createElement("button");
      remove.className = "remove";
      remove.textContent = "Delete photo";
      remove.onclick = async () => {
        if (
          confirm("Delete this photo? The word and learning history will stay.")
        ) {
          try {
            await memory.remove(r.uid);
            await replacePhoto(db, r);
          } catch (e) {
            fail(e);
            return;
          }
          recent.delete(r.uid);
          pip.hidden = true;
          await details(r);
          if (sheet.open) render();
        }
      };
      panel.append(remove);
    }
  }
  async function observe(r: Concept, box: Box, frame: HTMLCanvasElement) {
    const previous = recent.get(r.uid);
    const already = visited.has(r.uid);
    if (
      already &&
      (!previous ||
        !toggle.checked ||
        Date.now() - (checked.get(r.uid) ?? 0) < 6500)
    )
      return false;
    checked.set(r.uid, Date.now());
    const latest = toggle.checked ? signature(frame, box) : undefined;
    if (already && previous && latest && !different(previous, latest))
      return false;
    visited.add(r.uid);
    const m = state[r.uid],
      now = Date.now() / 86400000;
    m.firstSeen ??= m.seenDay ?? now;
    m.lastSeen = now;
    m.sightings = (m.sightings ?? 0) + 1;
    if (!latest) return true;
    const stamp = generation;
    recent.set(r.uid, latest);
    const saved = await savedPhoto(db, r);
    if (stamp !== generation || !toggle.checked) return;
    if (!saved?.signature || !different(saved.signature, latest)) return true;
    pip.replaceChildren(
      thumbnail(saved, r.name),
      document.createTextNode("Earlier · " + r.name),
    );
    pip.hidden = false;
    pip.onclick = () => {
      pip.hidden = true;
      show(r);
    };
    clearTimeout(timer);
    timer = window.setTimeout(() => (pip.hidden = true), 8500);
    return true;
  }
  // Upgrade older installations one photo at a time, only outside the camera.
  async function indexExisting(busy: () => boolean) {
    const marker = "sora.indexed";
    if (localStorage[marker]) return;
    if (!memory.active()) {
      localStorage[marker] = "done";
      return;
    }
    const keys = await new Promise<Set<IDBValidKey>>((resolve, reject) => {
      const req = db.transaction("memory").objectStore("memory").getAllKeys();
      req.onsuccess = () => resolve(new Set(req.result));
      req.onerror = () => reject(req.error);
    });
    for (const r of kg) {
      if (!keys.has(key(r)) && !keys.has(labeled(r))) continue;
      if (memory.skipImport(r.uid)) continue;
      do {
        await new Promise((resolve) => setTimeout(resolve, 500));
        if (localStorage[marker] || !memory.active()) return;
      } while (busy());
      const photo = await savedPhoto(db, r);
      if (!photo || photo.focus || memory.skipImport(r.uid)) continue;
      const img = new Image();
      img.src = photo.url;
      try {
        await img.decode();
        if (
          !localStorage[marker] &&
          (await savedPhoto(db, r))?.at === photo.at &&
          !memory.skipImport(r.uid)
        )
          await memory.encode(r.uid, img, () => !localStorage[marker]);
      } catch (error) {
        console.warn("Skipped unreadable Gallery example", error);
      }
    }
    localStorage[marker] = "done";
  }
  function saveView(r: Concept, url: string, focus?: Focus) {
    return replacePhoto(db, r, {
      url,
      focus,
      at: Date.now(),
      signature: recent.get(r.uid),
    });
  }
  return {
    sheet,
    reset,
    observe,
    details,
    render,
    toggle,
    tags,
    indexExisting,
    saveView,
  };
}
