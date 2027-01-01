import { composite } from "./composition.ts";
import { english, label } from "./study.ts";
import { t } from "./locale.ts";
import { personalConcept, validLabel, type OwnLabel } from "./personal.ts";
import { day, update, type State, save, readLocal } from "./evidence.ts";
import type { Concept } from "./knowledge.ts";
import type { visualMemory } from "./examples.ts";
import { kana } from "./search.ts";

type Pin = { x: number; y: number };
export function manualRecord(
  db: IDBDatabase,
  state: State,
  kg: Concept[],
  memory: Awaited<ReturnType<typeof visualMemory>>,
  report: (s: string) => void,
  open: (d: HTMLDialogElement) => void,
  capture: (canvas: HTMLCanvasElement) => Pin | undefined,
  complete: (r: Concept, canvas: HTMLCanvasElement, p: Pin) => void,
) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  const dialog = get<HTMLDialogElement>("manual"),
    form = get<HTMLFormElement>("manualForm"),
    stage = get("manualStage"),
    canvas = get<HTMLCanvasElement>("manualCanvas"),
    pin = get("manualPin"),
    badge = get("manualBubble"),
    word = get<HTMLInputElement>("manualWord"),
    meaning = get<HTMLInputElement>("manualMeaning"),
    reading = get<HTMLInputElement>("manualReading"),
    suggestions = get("manualMatches"),
    submit = get<HTMLButtonElement>("manualSave"),
    message = get("manualStatus"),
    photos = get<HTMLInputElement>("photos"),
    tags = get<HTMLInputElement>("tags");
  let point: Pin = { x: 0.5, y: 0.5 },
    linked: Concept | undefined;
  function place() {
    pin.style.left = point.x * 100 + "%";
    pin.style.top = point.y * 100 + "%";
    badge.textContent = word.value.trim() || t("Your word");
    badge.style.left =
      Math.max(
        badge.offsetWidth / 2,
        Math.min(
          stage.clientWidth - badge.offsetWidth / 2,
          point.x * stage.clientWidth,
        ),
      ) + "px";
    badge.style.top =
      point.y * stage.clientHeight +
      (point.y < 0.35 ? 14 : -badge.offsetHeight - 14) +
      "px";
  }
  function updatePin(e: PointerEvent) {
    const rect = stage.getBoundingClientRect();
    point = {
      x: Math.max(0.16, Math.min(0.84, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0.14, Math.min(0.9, (e.clientY - rect.top) / rect.height)),
    };
    place();
  }
  stage.onpointerdown = (e) => {
    if (e.isPrimary && e.button === 0) {
      stage.setPointerCapture(e.pointerId);
      updatePin(e);
    }
  };
  stage.onpointermove = (e) => {
    if (stage.hasPointerCapture(e.pointerId)) updatePin(e);
  };
  stage.onkeydown = (e) => {
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    point.x = Math.min(
      0.84,
      Math.max(
        0.16,
        point.x + ({ ArrowLeft: -0.025, ArrowRight: 0.025 }[e.key] || 0),
      ),
    );
    point.y = Math.min(
      0.9,
      Math.max(
        0.14,
        point.y + ({ ArrowUp: -0.025, ArrowDown: 0.025 }[e.key] || 0),
      ),
    );
    place();
  };
  new ResizeObserver(() => {
    if (dialog.open) place();
  }).observe(stage);
  function hint() {
    const text = linked
      ? t("Link to existing word")
      : t("Private label · Included in local backups");
    message.textContent =
      text +
      " · " +
      t(
        !photos.checked
          ? "Photos off"
          : tags.checked
            ? "Tagged photo"
            : "Photo without tag",
      );
  }
  function refresh() {
    linked = undefined;
    reading.disabled = meaning.disabled = false;
    suggestions.replaceChildren();
    hint();
    place();
    const q = kana(word.value.trim());
    submit.disabled = !q;
    if (!q) return;
    const matches = kg
      .filter(
        (r) =>
          r.kind !== "personal" &&
          [r.name, r.reading, r.english].some((s) => kana(s).startsWith(q)),
      )
      .sort((a, b) => label(a).length - label(b).length);
    for (const row of matches.slice(0, 4)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = row.name + " · " + row.english;
      button.onclick = () => {
        linked = row;
        word.value = label(row);
        reading.value = row.reading;
        meaning.value = english ? row.name : row.english;
        reading.disabled = meaning.disabled = true;
        suggestions.replaceChildren();
        place();
        hint();
      };
      suggestions.append(button);
    }
  }
  word.oninput = refresh;
  get("addRecord").onclick = () => {
    const p = capture(canvas);
    if (!p) return;
    point = p;
    form.reset();
    reading.hidden = english;
    stage.style.aspectRatio = canvas.width + "/" + canvas.height;
    stage.style.setProperty(
      "--stageWidth",
      (36 * canvas.width) / canvas.height + "dvh",
    );
    open(dialog);
    dialog.scrollTop = 0;
    refresh();
  };
  dialog.addEventListener("close", () => {
    form.reset();
    suggestions.replaceChildren();
    badge.textContent = "";
    canvas.width = canvas.height = 0;
    linked = undefined;
  });
  let saving = false;
  dialog.oncancel = (e) => {
    if (saving) e.preventDefault();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (saving || !dialog.open) return;
    const own: OwnLabel = {
      word: word.value.trim(),
      meaning: meaning.value.trim(),
      reading: reading.value.trim(),
      lang: english ? "en" : "ja",
    };
    if (!linked && !validLabel(own)) {
      message.textContent = t("Check the word and try again.");
      return;
    }
    const row = linked ?? personalConcept("local:" + crypto.randomUUID(), own);
    const uid = row.uid,
      p = { ...point },
      now = day();
    const m = structuredClone(update(state[uid], "seen", now));
    if (!linked) m.own = own;
    m.firstSeen ??= now;
    m.lastSeen = now;
    m.sightings = (m.sightings ?? 0) + 1;
    m.langScans ??= {};
    (m.langScans[own.lang] ??= []).push(now);
    saving = true;
    dialog.inert = true;
    try {
      const photo =
        photos.checked &&
        !(await readLocal(db, "picture:" + uid)) &&
        !(await readLocal(db, "labeled:" + uid))
          ? {
              uid,
              photo: {
                url: composite(canvas),
                at: Date.now(),
                clean: true,
                focus: p,
                bubble: tags.checked ? p : undefined,
              },
            }
          : undefined;
      await save(
        db,
        { ...state, [uid]: m },
        linked ? kg : [...kg, row],
        report,
        undefined,
        photo,
      );
      state[uid] = m;
      if (!linked) kg.push(row);
      if (memory.active()) {
        const image = new Image(),
          size = Math.min(canvas.width, canvas.height) * 0.6;
        const crop = document.createElement("canvas");
        crop.width = crop.height = 256;
        crop
          .getContext("2d")!
          .drawImage(
            canvas,
            Math.max(
              0,
              Math.min(canvas.width - size, p.x * canvas.width - size / 2),
            ),
            Math.max(
              0,
              Math.min(canvas.height - size, p.y * canvas.height - size / 2),
            ),
            size,
            size,
            0,
            0,
            256,
            256,
          );
        image.src = crop.toDataURL("image/jpeg", 0.92);
        image
          .decode()
          .then(() =>
            memory.encode(
              uid,
              image,
              () => !!state[uid]?.langScans?.[own.lang]?.length,
            ),
          )
          .catch(() => report("Couldn’t update · Retry"));
      }
      complete(row, canvas, p);
      dialog.close();
    } catch {
      message.textContent = t("Couldn’t save · Try again");
    } finally {
      dialog.inert = false;
      saving = false;
    }
  };
  return dialog;
}
