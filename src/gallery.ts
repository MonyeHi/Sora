import { press, hasKey } from "./retry.ts";
import { english, label } from "./study.ts";
import { semanticSearch, kana } from "./search.ts";
import type { Ask } from "./confirm.ts";
import { locale, t } from "./locale.ts";
import type { Usage } from "./pack.ts";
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
  present: (page: HTMLElement) => void,
  memory: Awaited<ReturnType<typeof import("./examples.ts").visualMemory>>,
  playWord: (r: Concept, slow?: boolean, cloud?: boolean) => void,
  usageBySense: Record<string, Usage>,
  neighbors: number[][],
  ask: Ask,
) {
  const sheet = el("album"),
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
  const search = el<HTMLInputElement>("search");
  const order = el<HTMLSelectElement>("order");
  const searchButton = el<HTMLButtonElement>("toggleSearch");
  function searching(open: boolean) {
    search.hidden = !open;
    searchButton.setAttribute("aria-expanded", String(open));
    if (open) search.focus();
    else {
      search.value = "";
      limit = 48;
      render();
    }
  }
  searchButton.onclick = () => searching(search.hidden);
  search.onkeydown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      searching(false);
      searchButton.focus();
    }
  };
  const listMode = el("listMode"),
    gridMode = el("gridMode");
  const result = el("galleryStatus");
  let list = localStorage["sora.galleryView"] === "list";
  let limit = 48;
  function changeView(useList: boolean) {
    list = useList;
    localStorage["sora.galleryView"] = list ? "list" : "grid";
    render();
  }
  listMode.onclick = () => changeView(true);
  gridMode.onclick = () => changeView(false);
  search.oninput = order.onchange = () => {
    limit = 48;
    render();
  };
  const match = semanticSearch(kg, usageBySense, neighbors);
  function render() {
    grid.replaceChildren();
    listMode.setAttribute("aria-pressed", String(list));
    gridMode.setAttribute("aria-pressed", String(!list));
    grid.classList.toggle("wordList", list);
    const found = pool.filter(
      (r) =>
        state[r.uid]?.firstSeen !== undefined ||
        state[r.uid]?.seenDay !== undefined,
    );
    el("progress").textContent = t(
      "{0} of {1} collected",
      found.length,
      pool.length.toLocaleString(locale),
    );
    el<HTMLProgressElement>("meter").max = pool.length;
    el<HTMLProgressElement>("meter").value = found.length;
    const favorites = found.filter((r) => state[r.uid].favorite).length;
    el("stats").textContent = t(
      "{0} favorites · {1} known",
      favorites,
      found.filter((r) => state[r.uid].mastery >= 0.9).length,
    ).replace(/^1 favorites/, "1 favorite");
    const query = kana(search.value.trim());
    const matches = match(query);
    const rows = found.filter(
      (r) =>
        (order.value !== "favorite" || state[r.uid].favorite) &&
        (!query || matches.has(r.uid)),
    );
    const collator = new Intl.Collator("ja");
    rows.sort((a, b) => {
      const relevance = (matches.get(b.uid) ?? 0) - (matches.get(a.uid) ?? 0);
      if (relevance) return relevance;
      if (order.value === "kana")
        return english
          ? a.english.localeCompare(b.english, "en")
          : collator.compare(kana(a.reading), kana(b.reading));
      const x = state[a.uid],
        y = state[b.uid];
      if (order.value === "seen")
        return (y.sightings ?? 1) - (x.sightings ?? 1);
      return (y.lastSeen ?? y.seenDay ?? 0) - (x.lastSeen ?? x.seenDay ?? 0);
    });
    result.textContent =
      rows.length && rows.length !== found.length
        ? t("{0} results", rows.length).replace(/^1 results/, "1 result")
        : "";
    if (!rows.length) {
      const msg = document.createElement("p");
      msg.textContent = !found.length
        ? "Scan an object or import a photo to collect your first word."
        : query
          ? "No matching words. Try another search."
          : "Tap the star in a word’s details to add a favorite.";
      msg.textContent = t(msg.textContent);
      grid.append(msg);
    }
    for (const r of rows.slice(0, limit)) {
      const item = document.createElement("article");
      const tile = document.createElement("button");
      const title = document.createElement("strong"),
        reading = document.createElement("span"),
        meaning = document.createElement("span");
      title.lang = english ? "en" : "ja";
      reading.lang = "ja";
      title.textContent = (state[r.uid].favorite ? "★ " : "") + label(r);
      reading.textContent = english
        ? r.name
        : r.reading !== r.name
          ? r.reading
          : "";
      meaning.textContent = english
        ? locale === "zh"
          ? usageBySense[r.uid].zh
          : r.reading === r.name
            ? ""
            : r.reading
        : locale === "zh" && usageBySense[r.uid]?.zh
          ? usageBySense[r.uid].zh
          : r.meaning.split(/,| \(/)[0];
      meaning.className = "gloss";
      tile.append(title, reading, meaning);
      tile.onclick = () => show(r);
      if (matches.get(r.uid) === 1) {
        const badge = document.createElement("small");
        badge.textContent = t("Related");
        badge.className = "related";
        tile.append(badge);
      }
      item.append(tile);
      grid.append(item);
      if (list) {
        const hear = document.createElement("button");
        hear.className = "hear";
        hear.setAttribute("aria-label", t("Listen to") + " " + label(r));
        hear.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/></svg>';
        press(
          hear,
          (slow) => playWord(r, slow),
          () => playWord(r, !hasKey(), hasKey()),
        );
        item.append(hear);
      } else if (toggle.checked) {
        const picture = document.createElement("div");
        picture.className = "picture";
        picture.textContent = english ? r.english : r.name.slice(0, 4);
        picture.setAttribute("aria-hidden", "true");
        tile.prepend(picture);
        savedPhoto(db, r)
          .then((p) => {
            if (p && toggle.checked && tile.isConnected)
              picture.replaceChildren(thumbnail(p, label(r)));
          })
          .catch(fail);
      }
    }
    const more = el<HTMLButtonElement>("moreWords");
    more.hidden = rows.length <= limit;
    more.onclick = () => {
      limit += 48;
      render();
    };
  }
  el("gallery").onclick = () => {
    search.hidden = true;
    searchButton.setAttribute("aria-expanded", "false");
    search.value = "";
    order.value = "recent";
    limit = 48;
    render();
    present(sheet);
  };
  sheet.addEventListener("pageclose", () => grid.replaceChildren());
  async function details(r: Concept) {
    detailID = r.uid;
    const panel = el("photoPanel");
    const preview = el("photoPreview");
    preview.replaceChildren();
    panel.replaceChildren();
    const m = state[r.uid];
    if (!m || (m.firstSeen === undefined && m.seenDay === undefined)) return;
    const info = document.createElement("dl");
    const date = (when: number) =>
      new Date(when * 86400000).toLocaleDateString(locale, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    for (const [label, value] of [
      [t("First seen"), date(m.firstSeen ?? m.seenDay!)],
      [t("Last seen"), date(m.lastSeen ?? m.firstSeen ?? m.seenDay!)],
      [t("Sightings"), String(m.sightings ?? 1)],
    ]) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      info.append(dt, dd);
    }
    if (english && r.englishRank) {
      const term = document.createElement("dt"),
        rank = document.createElement("dd");
      term.textContent = t("English frequency rank");
      rank.textContent = r.englishRank.toLocaleString(locale);
      info.append(term, rank);
    }
    panel.append(info);
    if (!toggle.checked) return;
    const photo = await savedPhoto(db, r);
    if (detailID !== r.uid || !toggle.checked || !info.isConnected) return;
    if (photo) {
      const image = thumbnail(photo, r.name);
      image.className = "composition";
      image.loading = "eager";
      const fold = document.createElement("button");
      fold.id = "foldPhoto";
      const frame = document.createElement("div");
      frame.id = "photoFrame";
      frame.append(image);
      function collapse(value: boolean) {
        frame.hidden = value;
        fold.setAttribute("aria-expanded", String(!value));
        fold.setAttribute("aria-controls", "photoFrame");
        fold.textContent = t(value ? "Show photo" : "Hide photo");
      }
      collapse(localStorage["sora.collapse"] === "yes");
      fold.onclick = () => {
        localStorage["sora.collapse"] = frame.hidden ? "no" : "yes";
        collapse(!frame.hidden);
      };
      preview.append(fold, frame);
      const caption = document.createElement("small");
      caption.textContent =
        t("Saved photo") + " · " + new Date(photo.at).toLocaleString(locale);
      panel.append(caption);
      memory.controls(r, image, panel);
      const remove = document.createElement("button");
      remove.className = "remove";
      remove.id = "removePhoto";
      remove.setAttribute("aria-label", t("Delete photo"));
      remove.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M6 18L18 6"/></svg>';
      remove.onclick = async () => {
        if (
          await ask(
            "Delete photo",
            t("Delete this photo? The word and learning history will stay."),
          )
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
          if (!sheet.hidden) render();
        }
      };
      frame.append(remove);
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
      document.createTextNode(t("Earlier") + " · " + label(r)),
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
