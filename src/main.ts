import { pronunciation } from "./speech.ts";
import { visualMemory } from "./examples.ts";
import { vocabulary, type Choice } from "./recognition.ts";
import type { Box } from "./grounding.ts";
import type { Point } from "./detector.ts";
import { installApp } from "./install.ts";
import { navigation } from "./navigation.ts";
import { capture, composite } from "./composition.ts";
import { gallery } from "./gallery.ts";
import { readLocal, storeLocal } from "./evidence.ts";
import { seal, unlock, type Vault } from "./vault.ts";
import { restoreMissing, type Folder } from "./backups.ts";
import { crops } from "./grounding.ts";
import { pullArchive } from "./github.ts";
import { knowledge, expand, type Concept } from "./knowledge.ts";
import { rank } from "./decision.ts";
import {
  day,
  load,
  openStore,
  save,
  update,
  exportYomu,
  importYomu,
  quizChoices,
  type Action,
} from "./evidence.ts";
import { merge, flow, anchor, type Track } from "./tracking.ts";
const el = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
const video = el<HTMLVideoElement>("video"),
  main = el("main"),
  labels = el("#labels"),
  status = el("output"),
  stop = el("#stop"),
  level = el<HTMLSelectElement>("select"),
  dialog = el<HTMLDialogElement>("dialog"),
  input = el<HTMLInputElement>("input");
const fail = (e: unknown) => (status.textContent = String(e));
const installer = installApp(
  el<HTMLButtonElement>("#installApp"),
  el<HTMLDialogElement>("#installGuide"),
);
let installation: Promise<unknown> = Promise.resolve();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type !== "sora-download") return;
    el("#download").hidden = e.data.pct >= 100;
    el<HTMLProgressElement>("#bar").value = e.data.pct;
    el("#install").textContent = `Offline setup · ${e.data.pct}%`;
  });
  installation = navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .then(async (registration) => {
      if (!registration.active && registration.installing)
        await new Promise<void>((ok, fail) => {
          const worker = registration.installing!;
          worker.onstatechange = () => {
            if (worker.state === "activated") ok();
            if (worker.state === "redundant") fail();
          };
        });
      return navigator.serviceWorker.ready;
    })
    .then(() => {
      el("#download").hidden = false;
      el<HTMLProgressElement>("#bar").hidden = true;
      el("#install").textContent = "Available offline";
      installer.ready();
    })
    .catch(() => (el("#install").textContent = "Offline installation failed"));
} else el("#install").textContent = "Use HTTPS for camera and offline access";
async function run() {
  const db = await openStore(),
    state = await load(db),
    kg = await knowledge();
  const policy = {
    profiles: await (
      await fetch(import.meta.env.BASE_URL + "profiles.json")
    ).json(),
    table: new Float32Array(
      await (
        await fetch(import.meta.env.BASE_URL + "policy.bin")
      ).arrayBuffer(),
    ),
  };
  const settings = el("#prefs"),
    scan = el<HTMLSelectElement>("#scan"),
    ruby = el<HTMLSelectElement>("#ruby"),
    repo = el<HTMLInputElement>("#repo"),
    token = el<HTMLInputElement>("#token"),
    pull = el<HTMLButtonElement>("#pull");
  const passphrase = el<HTMLInputElement>("#pass");
  const report = (text: string) => {
    el("#backup").textContent = text;
  };
  const persist = () =>
    save(db, state, kg, report).catch((e) => {
      report("Save failed. " + String(e));
      throw e;
    });
  const vaultStatus = async () => {
    const saved = await readLocal<Vault>(db, "vault");
    el("#vault").textContent = saved
      ? "Encrypted token saved for " + saved.repo
      : "No token saved.";
    el("#forget").hidden = !saved;
  };
  await vaultStatus();
  el("#forget").onclick = async () => {
    if (
      !confirm(
        "Remove the encrypted GitHub token from this device? Learning records will stay.",
      )
    )
      return;
    await storeLocal(db, "vault");
    passphrase.value = token.value = "";
    await vaultStatus();
  };
  const choose = (
    window as Window & {
      showDirectoryPicker?: (o: {
        mode: "readwrite";
      }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;
  el("#folder").hidden = !choose;
  el("#disconnect").hidden = !(await readLocal(db, "folder"));
  el("#folder").onclick = async () => {
    if (!choose) return;
    try {
      const root = await choose.call(window, { mode: "readwrite" });
      const folder = await root.getDirectoryHandle("Sora-" + Date.now(), {
        create: true,
      });
      await storeLocal(db, "folder", folder);
      el("#disconnect").hidden = false;
      await persist();
    } catch (e) {
      report(String(e));
    }
  };
  el("#disconnect").onclick = async () => {
    await storeLocal(db, "folder");
    el("#disconnect").hidden = true;
    report("Folder copies stopped. Existing files preserved.");
  };
  for (const [id, name] of [
    ["json", "sora-learning.json"],
    ["words", "sora-words.txt"],
  ]) {
    el("#" + id).onclick = async () => {
      const body = await readLocal<string>(db, name);
      if (!body) return report("No backup available.");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([body], {
          type: id === "json" ? "application/json" : "text/plain;charset=utf-8",
        }),
      );
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    };
  }
  navigator.storage?.persist?.().catch(() => false);
  await persist().catch(fail);
  el("#difficulty").append(level);
  level.hidden = false;
  repo.value = localStorage["sora.repo"] || "";
  scan.value = localStorage["sora.scan"] || "auto";
  ruby.value = localStorage["sora.ruby"] || "always";
  scan.onchange = () => {
    localStorage["sora.scan"] = scan.value;
    if (!locked) reset();
  };
  ruby.onchange = () => {
    localStorage["sora.ruby"] = ruby.value;
    paint();
  };
  const exit = el<HTMLButtonElement>("#exit");
  const nav = navigation(video, exit);
  installer.connect(nav.show);
  el("#settings").onclick = () => nav.showPage(settings);
  settings.addEventListener("pageclose", () => {
    voice.stop();
    passphrase.value = token.value = "";
  });
  pull.onclick = async () => {
    const repository = repo.value.trim(),
      entered = token.value.trim(),
      password = passphrase.value;
    passphrase.value = "";
    token.value = "";
    pull.disabled = true;
    el("#sync").textContent = "Reading learning records…";
    try {
      const encrypted = entered
        ? await seal(repository, entered, password)
        : undefined;
      const secret =
        entered ||
        (await unlock(
          repository,
          await readLocal<Vault>(db, "vault"),
          password,
        ));
      const pack = await pullArchive(repository, secret);
      if (encrypted) {
        await storeLocal(db, "vault", encrypted);
        await vaultStatus();
      }
      const n = importYomu(state, kg, pack);
      await persist();
      localStorage["sora.repo"] = repository;

      el("#sync").textContent =
        "Matched " + n + " of " + pack.rows.length + " learning records.";
    } catch (e) {
      el("#sync").textContent = String(e);
    } finally {
      pull.disabled = false;
    }
  };
  level.selectedIndex = Number(localStorage["sora.level"] || 0);
  level.onchange = () => {
    localStorage["sora.level"] = String(level.selectedIndex);
    paint();
  };
  let current: Concept;

  async function record(event: Action, r = current) {
    state[r.uid] = update(state[r.uid], event);
    await persist();
  }

  el("#export").onclick = () => {
    const blob = new Blob([JSON.stringify(exportYomu(state, kg), null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sora-yomu-update.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  el("#import").onclick = () => el<HTMLInputElement>("#importfile").click();
  el<HTMLInputElement>("#importfile").onchange = async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const n =
        data.format === "sora-learning"
          ? restoreMissing(state, data)
          : importYomu(state, kg, data);
      await persist();

      el("#sync").textContent = `Imported ${n} records`;
    } catch (err) {
      el("#sync").textContent = String(err);
    }
  };
  const voice = pronunciation((r) => record("listen", r).catch(fail));
  const playWord = (r: Concept) =>
    voice.play(
      r.reading,
      el(dialog.open ? "#speechStatus" : "#galleryStatus"),
      r,
    );
  const memory = await visualMemory(db, fail);
  const lexicon = vocabulary(kg);
  const album = gallery(
    db,
    kg,
    state,
    show,
    fail,
    nav.showPage,
    memory,
    playWord,
  );
  const snapshot = document.createElement("canvas");
  let openedAt = 0;
  album.sheet.addEventListener("pageclose", voice.stop);
  const remove = el<HTMLButtonElement>("#deleteScan");
  remove.onclick = async () => {
    if (
      album.sheet.hidden ||
      !confirm(
        "Delete the scan record for " +
          current.name +
          "? Its sightings, saved photo and visual example will be removed. Study progress will stay.",
      )
    )
      return;
    const uid = current.uid;
    const prior = state[uid];
    const clean = { ...prior };
    delete clean.firstSeen;
    delete clean.seenDay;
    delete clean.sightings;
    delete clean.lastSeen;
    remove.disabled = true;
    try {
      await memory.remove(uid);
      await save(db, { ...state, [uid]: clean }, kg, report, uid);
      state[uid] = clean;
      album.render();
      if (dialog.open && current.uid === uid) {
        openedAt = Infinity;
        dialog.close();
      }
    } catch {
      el("#speechStatus").textContent =
        "Could not delete this scan. Please retry.";
    } finally {
      remove.disabled = false;
    }
  };
  dialog.onclose = () => {
    voice.stop();
    if (!album.sheet.hidden) album.render();
    if (performance.now() - openedAt >= 3000) record("study").catch(fail);
  };
  function show(r: Concept) {
    openedAt = performance.now();
    remove.hidden = album.sheet.hidden;
    el("#speechStatus").textContent = "";
    current = r;
    el("#confirm").textContent = "Correct";
    album.details(r).catch(fail);
    const index = kg.indexOf(r);
    el("#kind").textContent = [r.kind, r.level, lexicon.tier[index]]
      .filter(Boolean)
      .join(" · ");
    el("h2").textContent = r.name;
    el("#reading").textContent = r.reading === r.name ? "" : r.reading;
    el("#meaning").textContent = r.meaning;
    el("#example").textContent = r.phrase || "";
    el("#quiz").hidden = true;
    el("#favorite").textContent = state[r.uid]?.favorite
      ? "★ Favorite"
      : "☆ Favorite";
    const more = expand(r, kg).map(
      (l) => l.name + (l.detail ? " · " + l.detail.meaning : ""),
    );
    const family = lexicon.parent[index];
    if (family >= 0) {
      const relatives =
        family === index ? (lexicon.members.get(family) ?? []) : [family];
      for (const i of relatives.slice(0, 4))
        more.push(kg[i].name + " · " + kg[i].meaning);
    }
    el("#extra").textContent = more.length
      ? "Related language · not observed\n" + more.join("\n")
      : "";
    nav.show(dialog);
    record("open").catch(fail);
  }
  const act = (id: string, event: Action, close = false) =>
    (el("#" + id).onclick = () => {
      record(event).catch(fail);
      if (event === "wrong") memory.remove(current.uid).catch(fail);
      const track = tracks[0];
      if (
        event === "confirm" &&
        memory.active() &&
        track?.vector &&
        labels.firstChild &&
        kg[track.index] === current
      ) {
        memory
          .remember(current.uid, track.vector)
          ?.then(() => (el("#confirm").textContent = "Remembered"))
          .catch(fail);
      }
      if (event === "favorite")
        el("#favorite").textContent = state[current.uid]?.favorite
          ? "★ Favorite"
          : "☆ Favorite";
      if (close) {
        if (locked) status.textContent = "Ready for the next scan";
        dialog.close();
        paint();
      }
    });
  act("known", "known", true);
  act("new", "new", true);
  act("confirm", "confirm");
  act("wrong", "wrong", true);
  act("favorite", "favorite");
  act("hide", "hide", true);
  el("#listen").onclick = () => {
    playWord(current);
  };
  el("#example").onclick = () =>
    voice.play(current.phrase || "", el("#speechStatus"), current);
  el("#quizbtn").onclick = () => {
    const box = el("#quiz");
    box.hidden = false;
    box.replaceChildren();
    const q = document.createElement("p");
    q.textContent = `「${current.name}」 means?`;
    box.append(q);
    for (const c of quizChoices(current, kg)) {
      const b = document.createElement("button");
      b.textContent = c.meaning;
      b.onclick = () => {
        const right = c.uid === current.uid;
        record(right ? "quiz-right" : "quiz-wrong").catch(fail);
        q.textContent = right ? "✓ Correct" : `✗ It is: ${current.meaning}`;
        box.querySelectorAll("button").forEach((x) => (x.disabled = true));
      };
      box.append(b);
    }
  };
  const view = document.createElement("canvas"),
    ctx = view.getContext("2d", { willReadFrequently: true })!;
  const tiny = document.createElement("canvas"),
    tc = tiny.getContext("2d", { willReadFrequently: true })!;
  let source: HTMLImageElement | HTMLVideoElement | null = null,
    url = "",
    busy = false,
    epoch = 0,
    pass = 0,
    next = 0,
    last = 0,
    prev: Uint8Array | undefined,
    tracks: Track[] = [],
    delay = 400;
  let locked = false,
    lost = false,
    reference: Uint8Array | undefined,
    follow: ReturnType<typeof anchor> = null;
  const choices = el("#choices"),
    candidates = el("#candidates"),
    aim = el("#aim");
  let tap: Point | undefined,
    picked = false;
  function clearChoices() {
    choices.hidden = true;
    candidates.replaceChildren();
  }
  function suggest(list: Choice[], box: Box, vector?: Float32Array) {
    if (locked || !choices.hidden || !list.length || !box) return;
    for (const c of list) {
      const r = kg[c.index];
      if (!r || (state[r.uid]?.hiddenUntil ?? 0) > day()) continue;
      const m = state[r.uid];
      if (m?.mastery >= 0.9 && day() - m.last_day < 1) continue;
      const btn = document.createElement("button");
      const title = document.createElement("b"),
        subtitle = document.createElement("small");
      title.lang = "ja";
      title.textContent = r.name;
      subtitle.textContent = r.meaning.split(",")[0].split(" (")[0];
      btn.append(title, subtitle);
      btn.onclick = () => {
        if (locked || !btn.isConnected) return;
        picked = true;
        tracks = merge([], [{ ...box, ...c, context: 0 }], performance.now());
        tracks[0].age = 2;
        tracks[0].vector = vector;
        clearChoices();
        paint();
        record("confirm", r).catch(fail);
        if (vector) memory.remember(r.uid, vector)?.catch(fail);
      };
      candidates.append(btn);
    }
    if (candidates.childElementCount) {
      choices.hidden = false;
      status.textContent = "Choose a word or retry";
      again.hidden = false;
    }
  }
  labels.onclick = (e) => {
    if (
      !choices.hidden ||
      !source ||
      placement ||
      locked ||
      e.target !== labels ||
      !view.width
    )
      return;
    const scale = Math.min(innerWidth / view.width, innerHeight / view.height);
    const x = (e.clientX - innerWidth / 2) / scale + view.width / 2,
      y = (e.clientY - innerHeight / 2) / scale + view.height / 2;
    if (x < 0 || y < 0 || x >= view.width || y >= view.height) return;
    reset();
    tap = { x, y };
    aim.style.left = e.clientX + "px";
    aim.style.top = e.clientY + "px";
    status.textContent = "Checking this spot…";
  };
  let previousItem: Uint8Array | undefined;
  const advance = el<HTMLButtonElement>("#next");
  const again = el<HTMLButtonElement>("#again");
  function pause(message: string) {
    locked = true;
    again.hidden = false;
    document.body.classList.add("paused");
    status.textContent = message;
  }
  const still = el<HTMLCanvasElement>("#still");
  let misses = 0;
  let placement: { x: number; y: number } | undefined;
  function freeze() {
    const tag = labels.querySelector<HTMLElement>(".tag");
    if (!source || !tag || placement) return;
    const pin = tag.querySelector(".dot")!.getBoundingClientRect();
    capture(still, source);
    placement = lost
      ? { x: 0.5, y: 0.5 }
      : {
          x: (pin.left + pin.width / 2) / innerWidth,
          y: (pin.top + pin.height / 2) / innerHeight,
        };
    lost = false;
    document.body.classList.add("frozen");
    stop.hidden = true;
    status.textContent = album.toggle.checked
      ? album.tags.checked
        ? source === video
          ? "Drag to position · Next saves"
          : "Drag to position · × saves"
        : "Save without a tag"
      : "Drag to position · Photos off";
    paint();
  }
  stop.onclick = freeze;
  exit.onclick = () => finish(false);
  advance.onclick = () => finish(true);
  async function finish(continueScanning: boolean) {
    if (exit.disabled) return;
    const tag = labels.querySelector<HTMLElement>(".tag");
    if (continueScanning && (!tag || lost || source !== video)) return;
    exit.disabled = again.disabled = advance.disabled = true;
    try {
      if (tag && !lost && album.toggle.checked) {
        freeze();
        await album.saveView(
          kg[tracks[0].index],
          composite(still, album.tags.checked ? tag : undefined),
          placement,
        );
        const { index, vector } = tracks[0];
        if (vector) await memory.remember(kg[index].uid, vector)?.catch(fail);
      }
      if (!continueScanning || !source) return close();
      // Keep the live stream and history entry. Wait for a different view
      // before spending another inference on what may still be the same item.
      const baseline = prev;
      reset();
      previousItem = baseline;
      again.hidden = false;
      status.textContent = "Saved · Point at the next item";
    } catch {
      status.textContent = "Couldn’t save · Try again";
      if (
        !continueScanning &&
        confirm("Save failed. Close without saving this view?")
      )
        close();
    } finally {
      if (source) nav.restore();
      exit.disabled = again.disabled = advance.disabled = false;
    }
  }
  window.addEventListener("resize", () => {
    if (placement) paint();
  });
  again.onclick = () => {
    reset();
    status.textContent = "Hold steady · Tap an object to focus";
  };
  await installation;
  const worker = new Worker(new URL("./perception.ts", import.meta.url), {
    type: "module",
  });
  memory.attach(worker);
  function reset() {
    tap = undefined;
    aim.style.left = aim.style.top = "";
    picked = false;
    clearChoices();
    previousItem = undefined;
    advance.hidden = true;
    misses = 0;
    placement = undefined;
    still.hidden = true;
    still.width = 0;
    document.body.classList.remove("frozen");
    stop.hidden = true;
    locked = lost = false;
    follow = null;
    reference = undefined;
    again.hidden = true;
    document.body.classList.remove("paused");
    album.reset();
    snapshot.width = 0;
    epoch++;
    tracks = [];
    labels.replaceChildren();
    pass = 0;
    prev = undefined;
    next = 0;
  }
  function paint() {
    if (!choices.hidden) return;
    const now = performance.now();
    const visible = picked
      ? tracks.filter((t) => (state[kg[t.index].uid]?.hiddenUntil ?? 0) < day())
      : rank(
          tracks.filter(
            (t) =>
              t.age >= 2 &&
              (state[kg[t.index].uid]?.hiddenUntil ?? 0) < day() &&
              !t.miss,
          ),
          kg,
          level.selectedIndex,
          state,
          policy,
          day(),
        );
    visible.splice(1);
    if (!locked && visible.length) {
      const t = visible[0];
      tracks = [t];
      clearChoices();
      pause("Tap for details · Drag to place");
      if (reference && source === video) {
        follow = anchor(
          reference,
          tiny.width,
          tiny.height,
          (t.x * tiny.width) / view.width,
          (t.y * tiny.height) / view.height,
        );
        if (prev) moveAnchor(prev);
      }
    }
    const keep = new Set<Element>();
    for (const t of visible) {
      const r = kg[t.index];
      let tag = document.querySelector<HTMLElement>("#tag" + t.key);
      if (!tag) {
        tag = document.createElement("div");
        tag.id = "tag" + t.key;
        tag.className = "tag";
        requestAnimationFrame(() => tag?.classList.add("moving"));
        tag.innerHTML = `<button lang="ja"><span class="name"></span><span class="reading"></span></button><div class="arrow"></div><div class="dot"></div>`;
        const btn = tag.querySelector("button")!;
        let held = false,
          timer = 0,
          startX = 0,
          startY = 0,
          dragging = false,
          ox = 0,
          oy = 0;
        const cancel = () => clearTimeout(timer);
        btn.onpointerdown = (e) => {
          if (!e.isPrimary) return;
          startX = e.clientX;
          startY = e.clientY;
          dragging = false;
          held = false;
          btn.setPointerCapture(e.pointerId);
          timer = window.setTimeout(() => {
            if (tag?.isConnected) {
              held = true;
              record("favorite", r).catch(fail);
              paint();
            }
          }, 550);
        };
        btn.onpointermove = (e) => {
          if (!btn.hasPointerCapture(e.pointerId) || !e.isPrimary) return;
          const dx = e.clientX - startX,
            dy = e.clientY - startY;
          if (!dragging) {
            if (Math.hypot(dx, dy) < 6) return;
            cancel();
            held = dragging = true;
            freeze();
            ox = placement!.x * innerWidth;
            oy = placement!.y * innerHeight;
          }
          const pad = btn.offsetWidth / 2 + 8;
          placement = {
            x: Math.max(pad, Math.min(innerWidth - pad, ox + dx)) / innerWidth,
            y: tag!.classList.contains("below")
              ? Math.max(20, Math.min(innerHeight - 160, oy + dy))
              : Math.max(
                  btn.offsetHeight + 38,
                  Math.min(innerHeight - 100, oy + dy),
                ) / innerHeight,
          };
          paint();
        };
        btn.onpointerup = cancel;
        btn.onpointercancel = cancel;
        btn.oncontextmenu = (e) => e.preventDefault();
        btn.onclick = (e) => {
          cancel();
          if (!held || !e.detail) show(r);
          held = false;
        };
        labels.append(tag);
        if (!state[r.uid]) state[r.uid] = update(undefined, "seen");
        if (snapshot.width && !state[r.uid].firstSeen)
          album.observe(r, t, snapshot).catch(fail);
        record("seen", r).catch(fail);
      }
      const name = tag.querySelector(".name")!,
        reading = tag.querySelector(".reading")!;
      const title = (state[r.uid]?.favorite ? "★ " : "") + r.name;
      if (name.textContent !== title) name.textContent = title;
      const kana =
        r.reading === r.name ||
        ruby.value === "never" ||
        (ruby.value === "later" && now - t.since < 3000)
          ? ""
          : r.reading;
      if (reading.textContent !== kana) reading.textContent = kana;
      const scale = Math.min(
        innerWidth / view.width,
        innerHeight / view.height,
      );
      const x = placement
        ? placement.x * innerWidth
        : innerWidth / 2 + (t.x - view.width / 2) * scale;
      const y = placement
        ? placement.y * innerHeight
        : innerHeight / 2 + (t.y - view.height / 2) * scale;
      const pad = tag.querySelector("button")!.offsetWidth / 2 + 12;
      const left = Math.max(pad, Math.min(innerWidth - pad, x));
      if (!placement) tag.classList.toggle("below", y < 110);

      tag.classList.toggle("lost", lost);
      tag.style.setProperty("--offset", x - left + "px");
      tag.style.transform = "translate3d(" + left + "px," + y + "px,0)";
      keep.add(tag);
    }
    stop.hidden = !!placement || !visible.length;
    advance.hidden = source !== video || !visible.length || lost;
    for (const b of [...Array.from(labels.children)])
      if (!keep.has(b)) b.remove();
  }

  function moveAnchor(p: Uint8Array) {
    if (!tracks.length) return;
    const point = follow?.(p);
    if (!point && ++misses < 4) return;
    if (point) misses = 0;
    if (lost !== !point) {
      lost = !point;
      status.textContent = lost
        ? "Out of view · Retry or move back"
        : "Tap for details · Drag to place";
    }
    if (point) {
      tracks[0].x = (point.x * view.width) / tiny.width;
      tracks[0].y = (point.y * view.height) / tiny.height;
    }
  }
  function frame(now: number) {
    if (!source) return;
    requestAnimationFrame(frame);
    if (
      !choices.hidden ||
      placement ||
      now - last < (locked ? 28 : 65) ||
      document.hidden ||
      !settings.hidden ||
      !album.sheet.hidden ||
      dialog.open
    )
      return;
    last = now;
    const w = video.videoWidth || (source as HTMLImageElement).naturalWidth,
      h = video.videoHeight || (source as HTMLImageElement).naturalHeight;
    if (!w || !h) return;
    const ratio = source === video ? innerWidth / innerHeight : w / h,
      W = Math.round(768 * Math.min(ratio, 1)),
      H = Math.round(768 * Math.min(1 / ratio, 1));
    if (view.width !== W || view.height !== H) {
      if (!locked) reset();
      else if (source === video) follow = null;
      view.width = W;
      view.height = H;
      tiny.width = Math.round(W / 5);
      tiny.height = Math.round(H / 5);
    }
    const z = Math.max(W / w, H / h);
    if (!locked)
      ctx.drawImage(source, (W - w * z) / 2, (H - h * z) / 2, w * z, h * z);
    const a = tiny.width,
      b = tiny.height;
    if (locked) {
      if (!labels.firstChild) return;
      if (source === video) {
        tc.drawImage(
          source,
          ((W - w * z) * a) / (2 * W),
          ((H - h * z) * b) / (2 * H),
          (w * z * a) / W,
          (h * z * b) / H,
        );
        const rgba = tc.getImageData(0, 0, a, b).data;
        const mono = new Uint8Array(a * b);
        for (let i = 0; i < mono.length; i++)
          mono[i] = (rgba[4 * i] + 2 * rgba[4 * i + 1] + rgba[4 * i + 2]) / 4;
        prev = mono;
        moveAnchor(mono);
      }
      paint();
      return;
    }
    tc.drawImage(view, 0, 0, a, b);
    const raw = tc.getImageData(0, 0, a, b).data,
      p = new Uint8Array(a * b);
    let delta = 0;
    for (let i = 0; i < p.length; i++) {
      p[i] = (raw[4 * i] + raw[4 * i + 1] * 2 + raw[4 * i + 2]) / 4;
      if (prev) delta += Math.abs(prev[i] - p[i]) / p.length;
    }
    if (previousItem) {
      let changed = 0;
      for (let i = 0; i < p.length; i++)
        if (Math.abs(p[i] - previousItem[i]) > 22) changed++;
      if (changed < p.length * 0.04) return;
      previousItem = undefined;
      again.hidden = true;
      prev = p;
      status.textContent = "Hold steady · Tap an object to focus";
      return;
    }
    if (delta > 32) reset();
    if (prev && delta > 1)
      for (const t of tracks) {
        const [dx, dy] = flow(
          prev,
          p,
          a,
          b,
          Math.round((t.x / W) * a),
          Math.round((t.y / H) * b),
        );
        t.x += (dx * W) / a;
        t.y += (dy * H) / b;
      }
    prev = p;
    paint();
    if (locked) return;
    if (
      source !== video &&
      !busy &&
      pass >=
        (tap || scan.value === "focus" ? 2 : 2 + 2 * crops(W, H, 0.76).length)
    ) {
      pause("No clear match");
      return;
    }
    if (!busy && now >= next && delta < 18) {
      busy = true;
      const stamp = epoch;
      const step = pass++;
      const target = tap;
      reference = p;
      snapshot.width = W;
      snapshot.height = H;
      snapshot.getContext("2d")!.drawImage(view, 0, 0);
      createImageBitmap(view)
        .then((frame) =>
          worker.postMessage(
            {
              frame,
              focus: scan.value === "focus",
              pass: step,
              tap: target,
              epoch: stamp,
            },
            [frame],
          ),
        )
        .catch((e) => {
          busy = false;
          fail(e);
        });
    }
  }
  worker.onerror = (e) => fail(e.message);
  worker.onmessage = ({ data }) => {
    if (data.request) return memory.receive(data);
    busy = false;
    if (data.epoch !== undefined && data.epoch !== epoch) return;
    if (data.error) {
      next = Infinity;
      return fail(data.error);
    }
    if (data.ready) {
      album.indexExisting(() => !!source || document.hidden).catch(fail);
      status.textContent = "";
      for (const b of Array.from(main.querySelectorAll("button")))
        b.disabled = false;
      return;
    }
    if (locked || data.epoch !== epoch) return;
    tracks = merge(tracks, data.hits, performance.now(), data.boxes);
    // Revisit previously collected senses even if the ranker hides known words.
    if (
      snapshot.width &&
      settings.hidden &&
      album.sheet.hidden &&
      !dialog.open
    ) {
      for (const hit of data.hits) {
        const r = kg[hit.index],
          m = state[r.uid];
        if (!m?.firstSeen || (m.hiddenUntil ?? 0) > day()) continue;
        if (
          !tracks.some(
            (t) =>
              t.index === hit.index &&
              t.age >= 2 &&
              !t.miss &&
              Math.hypot(t.x - hit.x, t.y - hit.y) < hit.size * 0.58,
          )
        )
          continue;
        album
          .observe(r, hit, snapshot)
          .then((changed) => {
            if (changed) return record("seen", r);
          })
          .catch(fail);
      }
    }
    delay = Math.min(2200, Math.max(100, data.ms * 0.1, pass > 3 ? 500 : 80));
    next = performance.now() + delay;
    status.textContent = "Hold steady · Tap an object to focus";
    paint();
    if (!locked && data.choices?.length)
      suggest(data.choices, data.boxes[0], data.proposalVector);
  };
  function close() {
    nav.leaveCamera();
    document.body.classList.remove("scanning");
    source = null;
    reset();
    (video.srcObject as MediaStream | null)
      ?.getTracks()
      .forEach((t) => t.stop());
    video.srcObject = null;
    video.removeAttribute("src");
    video.load();
    if (url) URL.revokeObjectURL(url);
    input.value = "";
    main.hidden = false;
    stop.hidden = true;
    video.style.background = "";
    status.textContent = "";
  }

  window.addEventListener("pagehide", close);
  async function start(file?: File) {
    try {
      nav.enterCamera();
      document.body.classList.add("scanning");
      main.hidden = true;

      status.textContent = "Starting…";
      const stamp = epoch;
      if (file) url = URL.createObjectURL(file);
      if (file?.type.startsWith("image/")) {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (stamp !== epoch) return;
        video.style.background = "center / contain url(" + url + ")";
        source = img;
      } else {
        if (file) {
          video.src = url;
          video.loop = true;
        } else {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          });
          if (stamp !== epoch) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          video.srcObject = stream;
        }
        await video.play();
        if (stamp !== epoch) return;
        source = video;
      }
      status.textContent = "Tap an object to focus";
      requestAnimationFrame(frame);
    } catch (e) {
      if (main.hidden) {
        close();
        fail(e);
      }
    }
  }
  el("#start").onclick = () => start();
  el("#choose").onclick = () => input.click();
  input.onchange = () => {
    if (input.files?.[0]) start(input.files[0]);
  };
}
run().catch(fail);
