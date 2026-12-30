import type { Concept } from "./knowledge.ts";
import type { State } from "./learning.ts";
import { readLocal, storeLocal } from "./evidence.ts";
import { eligible, type Box } from "./grounding.ts";

type Photo = { url: string; signature: number[]; at: number };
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
function crop(frame: HTMLCanvasElement, box: Box): Photo {
  const c = document.createElement("canvas");
  c.width = c.height = 224;
  const cx = c.getContext("2d")!;
  const size = Math.min(frame.width, frame.height, box.size);
  const left = Math.max(0, Math.min(box.x - size / 2, frame.width - size));
  const top = Math.max(0, Math.min(box.y - size / 2, frame.height - size));
  cx.drawImage(frame, left, top, size, size, 0, 0, 224, 224);
  const url = c.toDataURL("image/jpeg", 0.66);
  const small = document.createElement("canvas");
  small.width = small.height = 8;
  const sc = small.getContext("2d")!;
  sc.drawImage(c, 0, 0, 8, 8);
  return {
    url,
    signature: Array.from(sc.getImageData(0, 0, 8, 8).data).filter(
      (_, i) => i % 4 !== 3,
    ),
    at: Date.now(),
  };
}
export function gallery(
  db: IDBDatabase,
  kg: Concept[],
  state: State,
  show: (r: Concept) => void,
  fail: (e: unknown) => void,
) {
  const sheet = el<HTMLDialogElement>("album"),
    grid = el("cards"),
    toggle = el<HTMLInputElement>("photos"),
    pip = el("pip");
  const pool = kg.filter(eligible);
  const recent = new Map<string, Photo>();
  const visited = new Set<string>();
  const checked = new Map<string, number>();
  let generation = 0,
    timer = 0,
    detailID = "";
  toggle.checked = localStorage["sora.photos"] !== "off";
  function reset() {
    generation++;
    checked.clear();
    recent.clear();
    visited.clear();
    pip.hidden = true;
    pip.replaceChildren();
  }
  toggle.onchange = () => {
    localStorage["sora.photos"] = toggle.checked ? "on" : "off";
    reset();

    grid.replaceChildren();
    el("photoPanel").replaceChildren();
  };
  function thumbnail(p: Photo, alt: string) {
    const img = new Image();
    img.alt = alt;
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
        readLocal<Photo>(db, labeled(r))
          .then((p) => p ?? readLocal<Photo>(db, key(r)))
          .then((p) => {
            if (p && toggle.checked && tile.isConnected)
              tile.prepend(thumbnail(p, r.name));
          })
          .catch(fail);
    }
  }
  el("gallery").onclick = () => {
    render();
    sheet.showModal();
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
    const [photo, composition] = await Promise.all([
      readLocal<Photo>(db, key(r)),
      readLocal<Photo>(db, labeled(r)),
    ]);
    if (detailID !== r.uid || !toggle.checked || !info.isConnected) return;
    if (composition) {
      const image = thumbnail(composition, r.name);
      image.className = "composition";
      const caption = document.createElement("small");
      caption.textContent =
        "Latest view · " + new Date(composition.at).toLocaleString();
      const remove = document.createElement("button");
      remove.textContent = "Delete labeled view";
      remove.className = "remove";
      remove.onclick = async () => {
        if (!confirm("Delete this labeled view?")) return;
        try {
          await storeLocal(db, labeled(r));
          await details(r);
          if (sheet.open) render();
        } catch (e) {
          fail(e);
        }
      };
      panel.append(image, caption, remove);
    }
    const latest = recent.get(r.uid);
    if (photo) {
      panel.append(thumbnail(photo, r.name));
      const caption = document.createElement("small");
      caption.textContent =
        "Saved photo · " + new Date(photo.at).toLocaleString();
      panel.append(caption);
      const remove = document.createElement("button");
      remove.className = "remove";
      remove.textContent = "Delete photo";
      remove.onclick = async () => {
        if (
          confirm("Delete this photo? The word and learning history will stay.")
        ) {
          await storeLocal(db, key(r));
          recent.delete(r.uid);
          pip.hidden = true;
          await details(r);
          if (sheet.open) render();
        }
      };
      panel.append(remove);
    }
    if (latest && latest.at !== photo?.at) {
      panel.append(thumbnail(latest, "Latest sighting"));
      const swap = document.createElement("button");
      swap.textContent = photo ? "Use latest photo" : "Save this photo";
      swap.onclick = async () => {
        if (
          !toggle.checked ||
          (photo && !confirm("Replace the saved picture with the latest one?"))
        )
          return;
        try {
          await storeLocal(db, key(r), latest);
          pip.hidden = true;
          await details(r);
          if (sheet.open) render();
        } catch (e) {
          fail(e);
        }
      };
      panel.append(swap);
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
    const latest = toggle.checked ? crop(frame, box) : undefined;
    if (
      already &&
      previous &&
      latest &&
      !different(previous.signature, latest.signature)
    )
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
    const saved = await readLocal<Photo>(db, key(r));
    if (stamp !== generation || !toggle.checked) return;
    if (!saved) {
      await storeLocal(db, key(r), latest);
      return true;
    }
    if (!different(saved.signature, latest.signature)) return true;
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
  function saveView(r: Concept, url: string) {
    return storeLocal(db, labeled(r), { url, at: Date.now() });
  }
  return { sheet, reset, observe, details, render, toggle, saveView };
}
