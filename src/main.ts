import { knowledge, expand, type Concept } from "./knowledge.ts";
import { rank } from "./decision.ts";
import { day, load, openStore, save, update, exportYomu, importYomu, quizChoices, stats, type Action } from "./evidence.ts";
import { merge, flow, type Track } from "./tracking.ts";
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
let installation: Promise<unknown> = Promise.resolve();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type !== "sora-download") return;
    el("#download").hidden = e.data.pct >= 100;
    el<HTMLProgressElement>("#bar").value = e.data.pct;
    el("#install").textContent =
      `Downloading for offline use… ${e.data.pct}% (${(e.data.loaded / 1048576).toFixed(1)} / ${(e.data.total / 1048576).toFixed(1)} MB)`;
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
      el<HTMLProgressElement>("#bar").value = 100;
      el("#install").textContent = "Available offline · Camera stays on device";
    })
    .catch(() => (el("#install").textContent = "Offline installation failed"));
} else el("#install").textContent = "Use HTTPS for camera and offline access";
async function run() {
  await installation;
  const db = await openStore(),
    state = await load(db),
    kg = await knowledge();
  const policy = {
    profiles: await (await fetch(import.meta.env.BASE_URL + "profiles.json")).json(),
    table: new Float32Array(await (await fetch(import.meta.env.BASE_URL + "policy.bin")).arrayBuffer()),
  };
  level.selectedIndex = Number(localStorage["sora.level"] || 0);
  level.onchange = () => {
    localStorage["sora.level"] = String(level.selectedIndex);
    paint();
  };
  let current: Concept;
  const paintStats = () => {
    const s = stats(state);
    el("#stats").textContent =
      `Recognized ${s.recognized} · ★ ${s.favorite} · ✓ ${s.confirmed} · Known ${s.known}`;
  };
  async function record(event: Action, r = current) {
    state[r.uid] = update(state[r.uid], event);
    await save(db, state);
    paintStats();
  }
  paintStats();
  el("#export").onclick = () => {
    const blob = new Blob([JSON.stringify(exportYomu(state, kg), null, 2)], { type: "application/json" });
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
      const n = importYomu(state, kg, JSON.parse(await f.text()));
      await save(db, state);
      paintStats();
      status.textContent = `Imported ${n} Yomu records`;
    } catch (err) { fail(err); }
  };
  function speak(text: string) {
    const voice = window.speechSynthesis?.getVoices()
      .find((v) => v.localService && v.lang.startsWith("ja"));
    if (!voice) return false;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = "ja-JP";
    speechSynthesis.speak(u);
    return true;
  }
  function show(r: Concept) {
    current = r;
    el("#kind").textContent = [r.kind, r.level].filter(Boolean).join(" · ");
    el("h2").textContent = r.name;
    el("#reading").textContent = r.reading === r.name ? "" : r.reading;
    el("#meaning").textContent = r.meaning;
    el("#example").textContent = r.phrase || `これは${r.name}です。`;
    el("#quiz").hidden = true;
    el("#favorite").textContent = state[r.uid]?.favorite ? "★ Favorite" : "☆ Favorite";
    const more = expand(r, kg).map(
      (l) => l.name + (l.detail ? " · " + l.detail.meaning : ""));
    el("#extra").textContent = more.length
      ? "Related language · not observed\n" + more.join("\n") : "";
    dialog.showModal();
    record("open").catch(fail);
  }
  const act = (id: string, event: Action, close = false) =>
    (el("#" + id).onclick = () => {
      record(event).catch(fail);
      if (event === "favorite")
        el("#favorite").textContent = state[current.uid]?.favorite ? "★ Favorite" : "☆ Favorite";
      if (close) { dialog.close(); paint(); }
    });
  act("known", "known", true); act("new", "new", true);
  act("confirm", "confirm"); act("wrong", "wrong", true);
  act("favorite", "favorite"); act("hide", "hide", true);
  el("#listen").onclick = () => { speak(current.reading); record("listen").catch(fail); };
  el("#example").onclick = () => speak(el("#example").textContent || "");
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
  const worker = new Worker(new URL("./perception.ts", import.meta.url), {
    type: "module",
  });
  const view = document.createElement("canvas"),
    ctx = view.getContext("2d", { willReadFrequently: true })!;
  const tiny = document.createElement("canvas"),
    tc = tiny.getContext("2d", { willReadFrequently: true })!;
  let source: CanvasImageSource | null = null,
    url = "",
    busy = false,
    epoch = 0,
    pass = 0,
    next = 0,
    last = 0,
    prev: Uint8Array | undefined,
    tracks: Track[] = [],
    delay = 400;
  function reset() {
    epoch++;
    tracks = [];
    labels.replaceChildren();
    pass = 0;
    prev = undefined;
    next = 0;
  }
  function paint() {
    const now = performance.now();
    const visible = rank(
      tracks.filter(
        (t) =>
          t.age >= 2 &&
          (state[kg[t.index].uid]?.hiddenUntil ?? 0) < day() &&
          (kg[t.index].kind === "object" || now - t.since >= 2500),
      ),
      kg, level.selectedIndex, state, policy, day(),
    );
    const keep = new Set<Element>();
    for (const t of visible) {
      const r = kg[t.index];
      let tag = document.querySelector<HTMLElement>("#tag" + t.key);
      if (!tag) {
        tag = document.createElement("div");
        tag.id = "tag" + t.key;
        tag.className = "tag";
        tag.innerHTML = `<button lang="ja"><span class="name"></span><span class="reading"></span></button><div class="arrow"></div><div class="dot"></div>`;
        tag.querySelector("button")!.onclick = () => show(r);
        labels.append(tag);
        record("seen", r).catch(fail);
      }
      tag.querySelector(".name")!.textContent =
        (state[r.uid]?.favorite ? "★ " : "") + r.name;
      tag.querySelector(".reading")!.textContent =
        r.reading === r.name ? "" : r.reading;
      const pad = tag.offsetWidth / 2 + 5;
      tag.style.left = Math.max(pad, Math.min(innerWidth - pad, (t.x / view.width) * innerWidth)) + "px";
      // Anchor dot sits on the object point; bubble+arrow rise above it.
      tag.style.top = Math.max(150, Math.min(innerHeight - 40, (t.y / view.height) * innerHeight)) + "px";
      keep.add(tag);
    }
    for (const b of [...Array.from(labels.children)])
      if (!keep.has(b)) b.remove();
  }
  function frame(now: number) {
    if (!source) return;
    requestAnimationFrame(frame);
    if (now - last < 70 || document.hidden || dialog.open) return;
    last = now;
    const w = video.videoWidth || (source as HTMLImageElement).naturalWidth,
      h = video.videoHeight || (source as HTMLImageElement).naturalHeight;
    if (!w || !h) return;
    const ratio = innerWidth / innerHeight,
      W = Math.round(768 * Math.min(ratio, 1)),
      H = Math.round(768 * Math.min(1 / ratio, 1));
    if (view.width !== W || view.height !== H) {
      reset();
      view.width = W;
      view.height = H;
      tiny.width = Math.round(W / 10);
      tiny.height = Math.round(H / 10);
    }
    const z = Math.max(W / w, H / h);
    ctx.drawImage(source, (W - w * z) / 2, (H - h * z) / 2, w * z, h * z);
    const a = tiny.width,
      b = tiny.height;
    tc.drawImage(view, 0, 0, a, b);
    const raw = tc.getImageData(0, 0, a, b).data,
      p = new Uint8Array(a * b);
    let delta = 0;
    for (let i = 0; i < p.length; i++) {
      p[i] = (raw[4 * i] + raw[4 * i + 1] * 2 + raw[4 * i + 2]) / 4;
      if (prev) delta += Math.abs(prev[i] - p[i]) / p.length;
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
    if (!busy && now >= next && delta < 18) {
      busy = true;
      const stamp = epoch;
      createImageBitmap(view)
        .then((frame) =>
          worker.postMessage({ frame, pass: pass++, epoch: stamp }, [frame]),
        )
        .catch((e) => {
          busy = false;
          fail(e);
        });
    }
  }
  worker.onerror = (e) => fail(e.message);
  worker.onmessage = ({ data }) => {
    busy = false;
    if (data.error) {
      next = Infinity;
      return fail(data.error);
    }
    if (data.ready) {
      status.textContent = "On-device vision ready";
      for (const b of Array.from(main.querySelectorAll("button")))
        b.disabled = false;
      return;
    }
    if (data.epoch !== epoch) return;
    tracks = merge(tracks, data.hits, performance.now());
    delay = Math.min(2200, Math.max(120, data.ms * 0.35, pass > 3 ? 950 : 120));
    next = performance.now() + delay;
    status.textContent =
      (tracks.some((t) => t.age >= 2)
        ? "Exploring"
        : "Looking for a clear match") +
      " · " +
      data.provider.toUpperCase() +
      " · " +
      Math.round(data.ms) +
      " ms";
    paint();
  };
  function close() {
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
    status.textContent = "On-device vision ready";
  }
  stop.onclick = close;
  window.addEventListener("pagehide", close);
  async function start(file?: File) {
    try {
      main.hidden = true;
      stop.hidden = false;
      status.textContent = "Starting…";
      const stamp = epoch;
      if (file) url = URL.createObjectURL(file);
      if (file?.type.startsWith("image/")) {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (stamp !== epoch) return;
        video.style.background = "center / cover url(" + url + ")";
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
