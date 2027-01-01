import { press } from "./retry.ts";
import { english, label } from "./study.ts";
import { semanticSearch, kana } from "./search.ts";
import type { Ask } from "./confirm.ts";
import { locale, t } from "./locale.ts";
import type { Usage } from "./pack.ts";
import type { Concept } from "./knowledge.ts";
import { scansIn, purgeTrash, day, type State } from "./learning.ts";
import { readLocal } from "./evidence.ts";
import { observable } from "./recognition.ts";
import { type Box } from "./grounding.ts";

type Focus = { x: number; y: number };
type Photo = {
  focus?: Focus;
  // User-dragged bubble pin position (normalized). The photo itself is
  // stored clean; the bubble is rendered over it in the current study
  // language, so it switches JA/EN instead of being burned in.
  bubble?: Focus;
  clean?: boolean;
  url: string;
  signature?: number[];
  at: number;
};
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
  persist: (purge?:string[]) => Promise<void> = async () => {},
) {
  const sheet = el("album"),
    grid = el("cards"),
    toggle = el<HTMLInputElement>("photos"),
    pip = el("pip");
  // Keep earlier discoveries accessible after changes to eligibility.
  const lang = () => (english ? "en" : "ja") as "ja" | "en";
  // Atlas shows only concepts scanned in the current study language.
  const collected = (r: Concept) => scansIn(state[r.uid], lang()).length > 0;
  const pool = () => kg.filter((r) => observable(r) || collected(r));
  const overview = el("progressDock");
  const selectMode = el<HTMLButtonElement>("selectMode");
  const selectionBar = el("selectionBar");
  const selectionCount = el("selectionCount");
  const selectionAll = el<HTMLButtonElement>("selectionAll");
  const selectionDelete = el<HTMLButtonElement>("selectionDelete");
  const selectionCancel = el<HTMLButtonElement>("selectionCancel");
  let selecting = false;
  const selected = new Set<string>();
  let hasRecords = false;
  let progressVisible = true;
  let lastScrollY = 0;
  function syncProgress() {
    overview.hidden = !hasRecords || selecting;
    overview.classList.toggle("progressHidden", !progressVisible);
  }
  function showProgress(show = true) {
    progressVisible = show;
    syncProgress();
  }
  function syncSelectionBar() {
    selectionBar.hidden = !selecting;
    grid.classList.toggle("selecting", selecting);
    selectMode.textContent = t("Select");
    selectMode.hidden = selecting;
    selectMode.disabled = !hasRecords;
    selectionCount.textContent = t("{0} selected", selected.size);
    const visible = currentRows;
    selectionAll.textContent = t(
      visible.length && visible.every((r) => selected.has(r.uid))
        ? "Deselect all"
        : "Select all",
    );
    selectionDelete.disabled = !selected.size;
    syncProgress();
  }
  function refreshCards() {
    // Selection changes the controls, not the photo or the active pointer.
    grid.querySelectorAll<HTMLElement>("article").forEach((item) => {
      const on = selected.has(item.dataset.uid!);
      item.classList.toggle("selected", on);
      const tile = item.querySelector("button")!;
      if (selecting) tile.setAttribute("aria-pressed", String(on));
      else tile.removeAttribute("aria-pressed");
      item.querySelector(".selectCheck")!.textContent = on ? "✓" : "";
    });
  }
  function setSelected(r: Concept, on: boolean) {
    if (on) selected.add(r.uid);
    else selected.delete(r.uid);
    const item = grid.querySelector<HTMLElement>(
      `article[data-uid="${CSS.escape(r.uid)}"]`,
    );
    item?.classList.toggle("selected", on);
    item
      ?.querySelector("button")
      ?.setAttribute("aria-pressed", String(on));
    const check = item?.querySelector(".selectCheck");
    if (check) check.textContent = on ? "✓" : "";
    syncSelectionBar();
  }
  function enterSelection(r?: Concept) {
    selecting = true;
    if (r) selected.add(r.uid);
    syncSelectionBar();
    refreshCards();
  }
  function exitSelection() {
    selecting = false;
    selected.clear();
    syncSelectionBar();
    if (!sheet.hidden) refreshCards();
  }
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
  const labelToggle = el<HTMLButtonElement>("toggleLabels");
  let labelsVisible = localStorage["sora.galleryLabels"] !== "off";
  function paintLabels() {
    document.documentElement.classList.toggle(
      "hidePhotoLabels",
      !labelsVisible,
    );
    paintEye(labelToggle, labelsVisible);
  }
  function paintEye(button: HTMLButtonElement, visible: boolean) {
    const title = t(visible ? "Hide photo labels" : "Show photo labels");
    button.title = title;
    button.setAttribute("aria-label", title);
    button.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>' +
      (visible ? "" : '<path d="M3 3l18 18"/>') +
      "</svg>";
  }
  function toggleLabels() {
    labelsVisible = !labelsVisible;
    localStorage["sora.galleryLabels"] = labelsVisible ? "on" : "off";
    paintLabels();
  }
  labelToggle.onclick = toggleLabels;
  window.addEventListener("sora-language", paintLabels);
  paintLabels();
  function bubbleOverlay(r: Concept, pos?: Focus) {
    const bubble = document.createElement("span");
    bubble.className = "bubbleOverlay";
    bubble.lang = english ? "en" : "ja";
    const name = document.createElement("b");
    name.textContent = (state[r.uid]?.favorite ? "★ " : "") + label(r);
    bubble.append(name);
    if (!english && r.reading !== r.name) {
      const reading = document.createElement("small");
      reading.textContent = r.reading;
      bubble.append(reading);
    }
    const x = Math.max(0.16, Math.min(0.84, pos?.x ?? 0.5));
    const y = Math.max(0.14, Math.min(0.9, pos?.y ?? 0.55));
    bubble.classList.toggle("belowPin", y < 0.36);
    bubble.style.setProperty("--pin-x", x * 100 + "cqw");
    bubble.style.left = x * 100 + "%";
    bubble.style.top = y * 100 + "%";
    return bubble;
  }
  const search = el<HTMLInputElement>("search");
  const order = el<HTMLSelectElement>("order");
  const searchButton = el<HTMLButtonElement>("toggleSearch");
  function searching(open: boolean) {
    search.hidden = !open;
    searchButton.setAttribute("aria-expanded", String(open));
    if (open) {
      search.focus();
      baseTop = grid.getBoundingClientRect().top + scrollY;
    }
    else {
      search.value = "";
      render();
    }
  }
  searchButton.onclick = () => searching(search.hidden);
  const listMode = el("listMode"),
    gridMode = el("gridMode");
  const result = el("galleryStatus");
  let list = localStorage["sora.galleryView"] === "list";
  function changeView(useList: boolean) {
    list = useList;
    localStorage["sora.galleryView"] = list ? "list" : "grid";
    render();
  }
  listMode.onclick = () => changeView(true);
  gridMode.onclick = () => changeView(false);
  const fitOrder = () => {
    const text = order.selectedOptions[0]?.textContent ?? "";
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.font = getComputedStyle(order).font;
    order.style.width = Math.ceil(ctx.measureText(text).width) + 34 + "px";
  };
  search.oninput = order.onchange = () => {
    fitOrder();
    render();
  };
  window.addEventListener("sora-language", fitOrder);
  const match = semanticSearch(kg, usageBySense, neighbors);
  function emptyActions() {
    const actions = document.createElement("div");
    actions.className = "galleryActions";
    for (const id of ["start", "choose"]) {
      const source = el<HTMLButtonElement>(id);
      const action = document.createElement("button");
      action.type = "button";
      const icon = source.querySelector("svg");
      if (icon) action.append(icon.cloneNode(true));
      action.append(t(id === "start" ? "Camera" : "Import"));
      action.onclick = () => {
        sheet.dispatchEvent(new Event("pagedismiss"));
        source.click();
      };
      actions.append(action);
    }
    return actions;
  }
  function updateStats(found: Concept[]) {
    const favorites = found.filter((r) => state[r.uid].favorite).length;
    el("stats").textContent = t(
      "{0} favorites · {1} known",
      favorites,
      found.filter((r) => state[r.uid].mastery >= 0.9).length,
    ).replace(/^1 favorites/, "1 favorite");
  }
  // A full render tears down decoded thumbnails and scroll position.
  // Only removing a favorite from a filtered view changes membership.
  function detailClosed(r: Concept) {
    if (sheet.hidden || !currentRows.includes(r)) return;
    if (order.value === "favorite" && !state[r.uid]?.favorite) {
      render();
      return;
    }
    const tile = grid.querySelector(`article[data-uid="${CSS.escape(r.uid)}"]`);
    const title = tile?.querySelector(".bubbleOverlay b, strong");
    if (title) title.textContent = (state[r.uid]?.favorite ? "★ " : "") + label(r);
    updateStats(pool().filter(collected));
  }
  function render() {
    grid.replaceChildren();
    listMode.setAttribute("aria-pressed", String(list));
    gridMode.setAttribute("aria-pressed", String(!list));
    grid.classList.toggle("wordList", list);
    const all = pool();
    const found = all.filter(collected);
    hasRecords = found.length > 0;
    sheet.classList.toggle("emptyGallery", !hasRecords);
    el("meter").setAttribute("aria-labelledby", "progress");
    labelToggle.hidden = list || !toggle.checked || !hasRecords;
    if (!hasRecords && selecting) {
      selecting = false;
      selected.clear();
    }
    // Progress counts distinct labels in the current study language only,
    // so JA and EN collection never inflate each other.
    const totalLabels = new Set(all.map((r) => label(r))).size;
    const foundLabels = new Set(found.map((r) => label(r))).size;
    el("progress").textContent = t(
      "{0} of {1} collected",
      foundLabels,
      totalLabels.toLocaleString(locale),
    );
    el<HTMLProgressElement>("meter").max = totalLabels;
    el<HTMLProgressElement>("meter").value = foundLabels;
    updateStats(found);
    const query = kana(search.value.trim());
    const matches = match(query);
    if(query)for(const r of found)if(r.kind==="personal"&&kana([r.name,r.reading,r.meaning].join(" ")).includes(query))matches.set(r.uid,4);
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
      const scans = (m: typeof x) => scansIn(m, lang());
      if (order.value === "seen") return scans(y).length - scans(x).length;
      const last = (m: typeof x) => scans(m).at(-1) ?? 0;
      return last(y) - last(x);
    });
    result.textContent =
      rows.length && rows.length !== found.length
        ? t("{0} results", rows.length).replace(/^1 results/, "1 result")
        : "";
    currentRows = rows;
    currentMatches = matches;
    syncSelectionBar();
    if (!rows.length) {
      grid.style.paddingTop = grid.style.paddingBottom = "";
      const msg = document.createElement("p");
      msg.textContent = !found.length
        ? "Scan an object or import a photo to collect your first word."
        : query
          ? "No matching words. Try another search."
          : "Tap the star in a word’s details to add a favorite.";
      msg.textContent = t(msg.textContent);
      grid.replaceChildren(msg);
      if (!found.length) grid.append(emptyActions());
      return;
    }
    grid.replaceChildren();
    baseTop = grid.getBoundingClientRect().top + scrollY;
    windowStart = -1;
    paintWindow();
  }
  // Virtualized atlas: only the visible window of cards exists in the DOM,
  // however many photos are collected. Grid cards are square (photo +
  // bubble, no text below); list rows are fixed height.
  let currentRows: Concept[] = [];
  let currentMatches = new Map<string, number>();
  let baseTop = 0,
    windowStart = -1,
    paintQueued = false;
  function paintWindow() {
    if (sheet.hidden || !currentRows.length) return;
    const width = grid.clientWidth || innerWidth;
    const gap = 8;
    const cols = list ? 1 : Math.max(2, Math.floor((width + gap) / (165 + gap)));
    grid.style.setProperty("--columns", String(cols));
    grid.style.setProperty("--gap", gap + "px");
    const colW = (width - (cols - 1) * gap) / cols;
    const rowH = list ? 72 : colW + gap;
    const totalRows = Math.ceil(currentRows.length / cols);
    const firstRow = Math.max(
      0,
      Math.floor((scrollY - baseTop) / rowH) - 2,
    );
    const visibleRows = Math.ceil(innerHeight / rowH) + 4;
    const start = firstRow * cols;
    if (start === windowStart && grid.childElementCount) return;
    windowStart = start;
    const slice = currentRows.slice(start, start + visibleRows * cols);
    grid.style.paddingTop = firstRow * rowH + "px";
    grid.style.paddingBottom =
      Math.max(0, (totalRows - firstRow - visibleRows) * rowH) + "px";
    // Leave overlapping rows mounted so scrolling preserves decoded photos.
    const end = start + slice.length;
    for (const child of Array.from(grid.children)) {
      const index = Number((child as HTMLElement).dataset.index);
      if (index < start || index >= end) child.remove();
    }
    slice.forEach((r, i) => {
      const node = grid.children[i];
      if (node?.getAttribute("data-uid") !== r.uid)
        grid.insertBefore(card(r, start + i), node ?? null);
    });
  }
  addEventListener(
    "scroll",
    () => {
      if (sheet.hidden) return;
      const y = scrollY;
      const delta = y - lastScrollY;
      if (y < 48) showProgress(true);
      else if (delta > 10) showProgress(false);
      else if (delta < -10) showProgress(true);
      if (Math.abs(delta) > 2) lastScrollY = y;
      if (paintQueued) return;
      paintQueued = true;
      requestAnimationFrame(() => {
        paintQueued = false;
        paintWindow();
      });
    },
    { passive: true },
  );
  // Tapping empty gallery space (not a card or any control) brings the
  // collection progress back.
  sheet.addEventListener("click", (event) => {
    if (selecting) return;
    const target = event.target as Element;
    if (
      target.closest(
        "article,button,input,select,a,summary,.toolbar,.pageBar,.overview,#selectionBar",
      )
    )
      return;
    showProgress(true);
  });
  addEventListener("resize", () => {
    windowStart = -1;
    if (!sheet.hidden && currentRows.length) {
      grid.style.paddingTop = grid.style.paddingBottom = "";
      baseTop = grid.getBoundingClientRect().top + scrollY;
      paintWindow();
    }
  });
  function card(r: Concept, index = 0) {
    const item = document.createElement("article");
    item.dataset.uid = r.uid;
    item.dataset.index = String(index);
    item.classList.toggle("selected", selected.has(r.uid));
    const tile = document.createElement("button");
    tile.setAttribute("aria-label", label(r));
    if (selecting) tile.setAttribute("aria-pressed", String(selected.has(r.uid)));
    const check = document.createElement("span");
    check.className = "selectCheck";
    check.setAttribute("aria-hidden", "true");
    check.textContent = selected.has(r.uid) ? "✓" : "";
    // Photo-library selection: long-press a card to enter selection and
    // keep sliding to select more; tap toggles while selecting; a plain
    // tap outside selection opens the word. Shift-click selects a range,
    // Cmd/Ctrl-click toggles, for desktop.
    let pressTimer = 0;
    let suppressClick = false;
    let dragSelecting = false;
    let anchor = index;
    const selectRangeTo = (to: number) => {
      const [from, end] = anchor < to ? [anchor, to] : [to, anchor];
      for (let i = from; i <= end; i++) {
        const row = currentRows[i];
        if (row && !selected.has(row.uid)) setSelected(row, true);
      }
    };
    tile.addEventListener("contextmenu", (event) => event.preventDefault());
    tile.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      suppressClick = false;
      dragSelecting = false;
      anchor = index;
      const startX = event.clientX;
      const startY = event.clientY;
      clearTimeout(pressTimer);
      if (!selecting) {
        pressTimer = window.setTimeout(() => {
          suppressClick = true;
          dragSelecting = true;
          enterSelection(r);
          navigator.vibrate?.(12);
        }, 460);
      }
      const move = (moveEvent: PointerEvent) => {
        if (
          !dragSelecting &&
          Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 12
        )
          clearTimeout(pressTimer);
        if (!dragSelecting) return;
        moveEvent.preventDefault();
        // Auto-scroll near the viewport edges while drag-selecting.
        if (moveEvent.clientY < 90) scrollBy(0, -14);
        else if (moveEvent.clientY > innerHeight - 90) scrollBy(0, 14);
        const over = document
          .elementFromPoint(moveEvent.clientX, moveEvent.clientY)
          ?.closest<HTMLElement>("article[data-index]");
        if (over) selectRangeTo(Number(over.dataset.index));
      };
      const up = () => {
        clearTimeout(pressTimer);
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        removeEventListener("pointercancel", up);
      };
      addEventListener("pointermove", move, { passive: false });
      addEventListener("pointerup", up);
      addEventListener("pointercancel", up);
    });
    tile.onclick = (event) => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (event.shiftKey && selecting) {
        selectRangeTo(index);
        return;
      }
      if (selecting || event.metaKey || event.ctrlKey) {
        if (!selecting) enterSelection();
        setSelected(r, !selected.has(r.uid));
        return;
      }
      show(r);
    };
    if (list) {
      const title = document.createElement("strong"),
        reading = document.createElement("span"),
        meaning = document.createElement("span");
      title.lang = english ? "en" : "ja";
      reading.lang = "ja";
      title.textContent = (state[r.uid].favorite ? "★ " : "") + label(r);
      reading.textContent = english ? "" : r.reading !== r.name ? r.reading : "";
      meaning.textContent =
        locale === "zh" && usageBySense[r.uid]?.zh
          ? usageBySense[r.uid].zh
          : english && r.kind!=="personal"
            ? ""
            : r.meaning.split(/,| \(/)[0];
      meaning.className = "gloss";
      tile.append(title, reading, meaning);
      item.append(tile, check);
      const hear = document.createElement("button");
      hear.className = "hear";
      hear.setAttribute("aria-label", t("Listen to") + " " + label(r));
      hear.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/></svg>';
      press(
        hear,
        (slow) => playWord(r, slow),
        () => playWord(r, true),
      );
      item.append(hear);
      return item;
    }
    // Grid card: photo + message bubble only, no word text below.
    const picture = document.createElement("div");
    picture.className = "picture";
    const fallback = bubbleOverlay(r);
    picture.append(fallback);
    tile.append(picture);
    if (currentMatches.get(r.uid) === 1) {
      const badge = document.createElement("small");
      badge.textContent = t("Related");
      badge.className = "related";
      picture.append(badge);
    }
    item.append(tile, check);
    if (toggle.checked) {
      // Avoid flashing the text-only label while a hidden photo is loading.
      fallback.hidden = true;
      savedPhoto(db, r)
        .then((p) => {
          fallback.hidden = false;
          if (!p || !toggle.checked || !tile.isConnected) return;
          fallback.replaceWith(thumbnail(p, label(r)));
          // Legacy photos have the bubble burned in; clean photos get a
          // live bubble in the current study language at the dragged spot.
          if (p.bubble || !p.clean) {
            const bubble = bubbleOverlay(r, p.bubble ?? p.focus);
            const pin = document.createElement("span");
            pin.className = "galleryPin";
            pin.setAttribute("aria-hidden", "true");
            pin.style.left = bubble.style.left;
            pin.style.top = bubble.style.top;
            item.classList.toggle("upperPin", parseFloat(pin.style.top) < 35);
            picture.append(bubble, pin);
          }
        })
        .catch((error) => {
          fallback.hidden = false;
          fail(error);
        });
    }
    return item;
  }

  // Recycle bin lives in Settings > Data & backups, not in the gallery.
  const trashSummary = el("trashSummary");
  const trashPanel = el("trashPanel");
  async function forgetEmpty(r:Concept){
    const m=state[r.uid];
    if(m.trash||Object.values(m.langScans??{}).some(a=>a?.length))return;
    await memory.remove(r.uid);
    await replacePhoto(db,r);
    if(m.own){delete state[r.uid];r.name=r.english=r.meaning=r.reading=""}
    else{delete m.firstSeen;delete m.seenDay;delete m.sightings;delete m.lastSeen}
  }
  async function renderTrash() {
    const expired=purgeTrash(state);
    for(const uid of expired){
      const row=kg.find(r=>r.uid===uid);
      if(row)await forgetEmpty(row);
    }
    if(expired.length)await persist(expired);
    const language = lang();
    const rows = kg
      .filter((r) => state[r.uid]?.trash?.[language])
      .sort(
        (a, b) =>
          state[b.uid].trash![language]!.at - state[a.uid].trash![language]!.at,
      );
    trashSummary.textContent = t("Recycle bin") + (rows.length ? ` (${rows.length})` : "");
    trashPanel.replaceChildren();
    const note = document.createElement("p");
    note.className = "trashNote";
    note.textContent = rows.length ? t("Deleted records are kept for 30 days.") : t("Recycle bin is empty.");
    trashPanel.append(note);
    const list = document.createElement("div");
    list.className = "trashList";
    trashPanel.append(list);
    for (const r of rows) {
      const entry = state[r.uid].trash![language]!;
      const row = document.createElement("div"); row.className = "trashRow";
      const thumb = document.createElement("div");
      thumb.className = "trashThumb";
      thumb.setAttribute("aria-hidden", "true");
      thumb.textContent = label(r).trim().charAt(0).toUpperCase();
      savedPhoto(db, r)
        .then((photo) => {
          if (!photo?.url || !thumb.isConnected) return;
          const img = document.createElement("img");
          img.src = photo.url;
          img.alt = "";
          thumb.replaceChildren(img);
        })
        .catch(() => {});
      const text = document.createElement("div"); text.className = "trashText";
      const name = document.createElement("span");
      name.className = "trashName";
      name.textContent = label(r);
      name.title = label(r);
      const meta = document.createElement("small");
      meta.className = "trashMeta";
      const left = Math.max(0, Math.ceil(30 - (day() - entry.at)));
      meta.textContent =
        t(language === "en" ? "English" : "Japanese") +
        " · " +
        (left > 0 ? t("{0} days left", left) : t("Clears today"));
      text.append(name, meta);
      const restore = document.createElement("button");
      restore.className = "trashRestore";
      restore.textContent = t("Restore");
      restore.onclick = async () => {
        const m = state[r.uid]; const saved = m.trash![language]!;
        m.langScans ??= {}; m.langScans[language] = [...(m.langScans[language] ?? []), ...saved.scans].sort((a,b)=>a-b);
        delete m.trash![language]; if (!Object.keys(m.trash!).length) delete m.trash;
        await persist(); render(); renderTrash();
      };
      row.append(thumb, text, restore); list.append(row);
    }
    if (rows.length) {
      const clear = document.createElement("button"); clear.textContent = t("Clear recycle bin"); clear.className = "trashClear";
      clear.onclick = async () => {
        if (
          !(await ask(
            "Clear recycle bin",
            t(
              "Permanently delete all {0} records in the recycle bin? This cannot be undone.",
              rows.length,
            ),
          ))
        )
          return;
        for (const r of rows) {
          const m = state[r.uid]; delete m.trash![language];
          const other = (m.langScans && Object.values(m.langScans).some((x)=>x?.length)) || Object.keys(m.trash!).length;
          if (!Object.keys(m.trash!).length) delete m.trash;
          if (!other) await forgetEmpty(r);
        }
        await persist(rows.map(r=>r.uid)); render(); renderTrash();
      };
      trashPanel.append(clear);
    }
  }
  syncSelectionBar();
  renderTrash();
  sheet.addEventListener("pageback", event => {
    if (selecting) {
      event.preventDefault();
      exitSelection();
      selectMode.focus({preventScroll:true});
    } else if (!search.hidden) {
      event.preventDefault();
      searching(false);
      searchButton.focus({preventScroll:true});
    }
  });
  selectMode.onclick = () => (selecting ? exitSelection() : enterSelection());
  selectionCancel.onclick = exitSelection;
  selectionAll.onclick = () => {
    const allSelected =
      currentRows.length && currentRows.every((r) => selected.has(r.uid));
    for (const r of currentRows) {
      if (allSelected) selected.delete(r.uid);
      else selected.add(r.uid);
    }
    syncSelectionBar();
    refreshCards();
  };
  selectionDelete.onclick = async () => {
    const rows = kg.filter((r) => selected.has(r.uid) && collected(r));
    if (!rows.length) return;
    if (
      !(await ask(
        "Delete scan record",
        t(
          "Move {0} records to the recycle bin? They can be restored within 30 days.",
          rows.length,
        ),
      ))
    )
      return;
    const language = lang();
    for (const r of rows) {
      const m = state[r.uid];
      const scans = m.langScans?.[language] ?? [];
      m.trash ??= {};
      m.trash[language] = { at: day(), scans: [...scans] };
      if (m.langScans) {
        delete m.langScans[language];
      }
    }
    try {
      await persist();
    } catch (error) {
      fail(error);
      return;
    }
    exitSelection();
    render();
    renderTrash();
  };
  el("gallery").onclick = () => {
    selecting = false;
    selected.clear();
    progressVisible = true;
    lastScrollY = 0;
    search.hidden = true;
    searchButton.setAttribute("aria-expanded", "false");
    search.value = "";
    order.value = "recent";
    fitOrder();
    present(sheet);
    requestAnimationFrame(() => render());
  };
  sheet.addEventListener("pageclose", () => {
    selecting = false;
    selected.clear();
    syncSelectionBar();
    grid.replaceChildren();
  });
  window.addEventListener("sora-study", () => {
    selecting = false;
    selected.clear();
    renderTrash();
    if (!sheet.hidden) render();
    else syncSelectionBar();
  });
  window.addEventListener("sora-language", () => {
    renderTrash();
    if (!sheet.hidden) render();
    else syncSelectionBar();
  });
  async function details(r: Concept) {
    detailID = r.uid;
    const panel = el("photoPanel");
    const preview = el("photoPreview");
    preview.replaceChildren();
    panel.replaceChildren();
    el("forgetSlot").replaceChildren();
    const m = state[r.uid];
    if (!collected(r)) return;
    const info = document.createElement("dl");
    const date = (when: number) =>
      new Date(when * 86400000).toLocaleDateString(locale, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    const scans = scansIn(m, lang());
    for (const [label, value] of [
      [t("First seen"), date(scans[0])],
      [t("Last seen"), date(scans.at(-1)!)],
      [t("Sightings"), String(scans.length)],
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
      if (photo.bubble) {
        const eye = document.createElement("button");
        eye.type = "button";
        eye.className = "labelToggle";
        // Reveal only this photo while the detail is open.
        paintEye(eye, true);
        eye.onclick = () => paintEye(eye, !frame.classList.toggle("hideLabel"));
        frame.append(bubbleOverlay(r, photo.bubble), eye);
      }
      function collapse(value: boolean) {
        frame.hidden = value;
        fold.setAttribute("aria-expanded", String(!value));
        fold.setAttribute("aria-controls", "photoFrame");
        fold.textContent = t(value ? "Show photo" : "Hide photo");
      }
      collapse(localStorage["sora.collapse"] === "yes");
      let transition: Animation | undefined;
      fold.onclick = () => {
        const before = preview.getBoundingClientRect().height;
        transition?.cancel();
        localStorage["sora.collapse"] = frame.hidden ? "no" : "yes";
        collapse(!frame.hidden);
        if (preview.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
          const after = preview.getBoundingClientRect().height;
          preview.style.overflow = "clip";
          transition = preview.animate(
            [{ height: before + "px" }, { height: after + "px" }],
            { duration: 190, easing: "cubic-bezier(.2,.7,.2,1)" },
          );
          transition.onfinish = () => preview.style.removeProperty("overflow");
        }
      };
      preview.append(fold, frame);
      const caption = document.createElement("small");
      caption.textContent =
        t("Saved photo") + " · " + new Date(photo.at).toLocaleString(locale);
      panel.append(caption);
      memory.controls(r, image, el("forgetSlot"));
      const remove = document.createElement("button");
      remove.className = "remove";
      remove.id = "removePhoto";
      remove.setAttribute("aria-label", t("Delete photo"));
      remove.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/></svg>';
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
    // One scan event per concept+language per 6.5s window; every event's
    // time and study language are recorded in langScans.
    const visitKey = r.uid + ":" + lang();
    if (Date.now() - (checked.get(visitKey) ?? 0) < 6500) return false;
    checked.set(visitKey, Date.now());
    const previous = recent.get(r.uid);
    const already = visited.has(visitKey);
    const latest = toggle.checked ? signature(frame, box) : undefined;
    visited.add(visitKey);
    const m = state[r.uid],
      now = Date.now() / 86400000;
    m.firstSeen ??= m.seenDay ?? now;
    m.lastSeen = now;
    m.sightings = (m.sightings ?? 0) + 1;
    m.langScans ??= {};
    (m.langScans[lang()] ??= []).push(now);
    if (already && previous && latest && !different(previous, latest))
      return true;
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
  async function saveView(
    r: Concept,
    url: string,
    focus?: Focus,
    bubble?: Focus,
  ) {
    // One saved photo per concept, shared across study languages: if a
    // photo already exists (e.g. from a JA scan), an EN scan only records
    // the EN scan time in observe(), updates the dragged bubble position,
    // and keeps the existing photo — never a duplicate.
    const existing = await savedPhoto(db, r);
    if (existing) {
      if (existing.clean && (bubble || existing.bubble))
        await replacePhoto(db, r, { ...existing, bubble, focus });
      return;
    }
    return replacePhoto(db, r, {
      url,
      focus,
      bubble,
      clean: true,
      at: Date.now(),
      signature: recent.get(r.uid),
    });
  }
  return {
    sheet,
    reset,
    observe,
    details,
    detailClosed,
    render,
    renderTrash,
    toggle,
    tags,
    indexExisting,
    saveView,
  };
}
