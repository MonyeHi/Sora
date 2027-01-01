import type { Concept } from "./knowledge.ts";
import {
  signedIn,
  cloudRequest,
  translate,
  press,
  cancelCloud,
} from "./retry.ts";
import { label, english } from "./study.ts";
import { t, locale } from "./locale.ts";
import { languageOf } from "./ocr.ts";
type Source = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
function freeze(media: Source) {
  const video = media instanceof HTMLVideoElement;
  const w = video
    ? media.videoWidth
    : media instanceof HTMLImageElement
      ? media.naturalWidth
      : media.width;
  const h = video
    ? media.videoHeight
    : media instanceof HTMLImageElement
      ? media.naturalHeight
      : media.height;
  if (!w || !h) return;
  // Match only the visible camera area. Imported photos use their original aspect ratio.
  const ratio = innerWidth / innerHeight;
  const sw = video ? Math.min(w, h * ratio) : w,
    sh = video ? Math.min(h, w / ratio) : h;
  const scale = Math.min(1, 2560 / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  canvas
    .getContext("2d")!
    .drawImage(
      media,
      (w - sw) / 2,
      (h - sh) / 2,
      sw,
      sh,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  return canvas;
}
function encode(frame: HTMLCanvasElement) {
  const copy = document.createElement("canvas");
  for (
    let scale = Math.min(1, 2000 / Math.max(frame.width, frame.height));
    ;
    scale *= 0.8
  ) {
    copy.width = Math.max(1, Math.round(frame.width * scale));
    copy.height = Math.max(1, Math.round(frame.height * scale));
    copy.getContext("2d")!.drawImage(frame, 0, 0, copy.width, copy.height);
    const url = copy.toDataURL("image/jpeg", 0.9);
    if (url.length < 1750000) return url;
  }
}
export function cloudReader(
  source: () => Source | null,
  open: (d: HTMLDialogElement) => void,
  kg: Concept[],
  study: (word: Concept) => void,
  speak: (text: string, lang: string, slow: boolean) => void,
  stop: () => void,
) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  const modal = get<HTMLDialogElement>("ocr"),
    preview = get<HTMLCanvasElement>("ocrPreview"),
    ctx = preview.getContext("2d")!,
    form = get<HTMLFormElement>("sendFrame"),
    result = get("ocrText"),
    matches = get("ocrMatches"),
    translated = get("ocrTranslation"),
    retry = get("translateOcr"),
    info = get("cloudStatus"),
    output = get("ocrOutput"),
    lang = get<HTMLSelectElement>("ocrLanguage"),
    editor = get<HTMLTextAreaElement>("ocrEditor"),
    edit = get("ocrEdit"),
    progress = get<HTMLProgressElement>("ocrProgress"),
    local = get("readLocal");
  let worker: Worker | undefined,
    request: AbortController | undefined,
    original: HTMLCanvasElement | undefined,
    timeout = 0,
    revision = 0;
  const text = () => (editor.hidden ? result.textContent || "" : editor.value);
  function tools() {
    form.hidden = !signedIn();
    retry.hidden = !signedIn() || !text().trim();
  }
  function pending(value: boolean) {
    modal.setAttribute("aria-busy", String(value));
    progress.hidden = !value;
    progress.removeAttribute("value");
    local.textContent = t(value ? "Cancel" : "Read on device");
    get<HTMLButtonElement>("sendImage").disabled = value;
  }
  function cancel(reuse = false) {
    revision++;
    clearTimeout(timeout);
    request?.abort();
    if (!reuse || !progress.hidden) {
      worker?.terminate();
      worker = undefined;
    }
    cancelCloud();
    stop();
    pending(false);
  }
  function clear(reuse = false) {
    cancel(reuse);
    info.textContent =
      result.textContent =
      translated.textContent =
      editor.value =
        "";
    editor.hidden = translated.hidden = output.hidden = true;
    result.hidden = false;
    edit.textContent = t("Edit");
    matches.replaceChildren();
    tools();
  }
  function vocabulary() {
    matches.replaceChildren();
    const value = text().normalize("NFKC").toLowerCase();
    const words = " " + value.replace(/[^a-z0-9]+/g, " ").trim() + " ";
    const seen = new Set<string>();
    const found = kg
      .filter(r=>r.kind!=="personal")
      .map((r) => {
        const term = r.english
          ?.toLowerCase()
          .replace(/[^a-z0-9]+/g, " ")
          .trim();
        const ja =
          r.name &&
          (/[一-鿿]/.test(r.name) || r.name.length >= 2) &&
          value.includes(r.name);
        const en = term && words.includes(" " + term + " ");
        return { r, size: ja ? r.name.length : en ? term.length : 0 };
      })
      .filter((x) => x.size)
      .sort((a, b) => b.size - a.size);
    for (const { r } of found) {
      if (seen.has(label(r))) continue;
      seen.add(label(r));
      const btn = document.createElement("button");
      btn.lang = english ? "en" : "ja";
      btn.textContent = label(r);
      btn.onclick = () => study(r);
      matches.append(btn);
      if (seen.size === 8) break;
    }
  }
  function show(value: string, note = "") {
    pending(false);
    clearTimeout(timeout);
    const clean = value.trim();
    if (!clean) {
      info.textContent = t("No text found. Crop closer or rotate the image.");
      return;
    }
    lang.value = languageOf(clean, english, locale);
    renderLines(clean);

    result.lang = lang.value;
    output.hidden = false;
    info.textContent = t(note);
    tools();
    vocabulary();
  }
  function localRead() {
    clear(true);
    pending(true);
    const id = revision;
    const fail = () => {
      if (id !== revision) return;
      cancel();
      info.textContent = t("On-device reading failed. Try a smaller crop.");
    };
    timeout = window.setTimeout(fail, 45000);
    info.textContent = t("Reading text…");
    try {
      const w = (worker ??= new Worker(
        new URL("./ocr-worker.ts", import.meta.url),
        { type: "module" },
      ));
      w.onerror = fail;
      w.onmessage = ({ data }) => {
        if (id !== revision) return;
        if (data.error) return fail();
        if ("progress" in data) {
          progress.value = data.progress;
          return;
        }
        const lines = data.lines as { text: string; score: number }[];
        show(
          lines.map((l) => l.text).join("\n"),
          data.truncated
            ? "First 36 regions scanned. Crop to read more."
            : lines.some((l) => l.score < 0.85)
              ? "Check unclear text before using it."
              : "",
        );
      };
      createImageBitmap(preview)
        .then((bitmap) => {
          if (id === revision) w.postMessage(bitmap, [bitmap]);
          else bitmap.close();
        })
        .catch(fail);
    } catch {
      fail();
    }
  }
  local.onclick = () => {
    if (!progress.hidden) {
      cancel();
      info.textContent = "";
    } else localRead();
  };
  const redo = () => {
    if (text().length > 2400) {
      info.textContent = t("Crop or edit to translate up to 2,400 characters.");
      return;
    }
    void translate(
      text(),
      locale === lang.value ? (locale === "en" ? "ja" : "en") : locale,
      translated,
      info,
    );
  };
  retry.onclick = redo;
  function renderLines(value: string, manual = false) {
    result.replaceChildren();
    for (const [i, line] of value.split("\n").entries()) {
      if (i) result.append("\n");
      if (!line) continue;
      const btn = document.createElement("button");
      btn.textContent = line;
      btn.lang = manual ? lang.value : languageOf(line, english, locale);
      const read = (slow: boolean) => speak(line, btn.lang, slow);
      press(btn, read, () => read(true));
      result.append(btn);
    }
  }
  press(
    translated,
    () => speak(translated.textContent || "", translated.lang, false),
    redo,
  );
  lang.onchange = () => {
    cancelCloud();
    stop();
    renderLines(text(), true);
    result.lang = lang.value;
    translated.hidden = true;
  };
  edit.onclick = () => {
    if (editor.hidden) {
      editor.value = text();
      editor.hidden = false;
      result.hidden = true;
      edit.textContent = t("Done");
      editor.focus();
      stop();
    } else {
      renderLines(editor.value);
      editor.hidden = true;
      result.hidden = false;
      edit.textContent = t("Edit");
      vocabulary();
      tools();
    }
  };
  editor.oninput = () => {
    cancelCloud();
    translated.hidden = true;
    matches.replaceChildren();
    tools();
  };
  get("ocrCopy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(text());
      info.textContent = t("Copied");
    } catch {
      if (editor.hidden) edit.click();
      editor.select();
    }
  };
  function draw(frame: HTMLCanvasElement) {
    preview.width = frame.width;
    preview.height = frame.height;
    ctx.drawImage(frame, 0, 0);
  }
  function start(auto: boolean) {
    const media = source();
    if (!media) return;
    original = freeze(media);
    if (!original) return;
    clear();
    draw(original);
    open(modal);
    modal.scrollTop = 0;
    if (auto) localRead();
  }
  get("readText").onclick = () => start(true);
  get("cloud").onclick = () => start(false);
  get("ocrReset").onclick = () => {
    if (original) {
      draw(original);
      localRead();
    }
  };
  get("ocrRotate").onclick = () => {
    const frame = freeze(preview)!;
    preview.width = frame.height;
    preview.height = frame.width;
    ctx.save();
    ctx.translate(preview.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(frame, 0, 0);
    ctx.restore();
    localRead();
  };
  let drag:
    { x: number; y: number; frame: HTMLCanvasElement; id: number } | undefined;
  function point(e: PointerEvent) {
    const rect = preview.getBoundingClientRect();
    return {
      x: Math.round(
        preview.width *
          Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      ),
      y: Math.round(
        preview.height *
          Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      ),
    };
  }
  preview.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || !progress.hidden) return;
    preview.setPointerCapture(e.pointerId);
    drag = { ...point(e), frame: freeze(preview)!, id: e.pointerId };
    get<HTMLButtonElement>("sendImage").disabled = true;
  };
  function selection(e: PointerEvent) {
    const a = drag!,
      b = point(e);
    return [
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.abs(a.x - b.x),
      Math.abs(a.y - b.y),
    ] as const;
  }
  preview.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const [x, y, w, h] = selection(e);
    ctx.drawImage(drag.frame, 0, 0);
    ctx.fillStyle = "#0008";
    ctx.fillRect(0, 0, preview.width, preview.height);
    if (w && h) ctx.drawImage(drag.frame, x, y, w, h, x, y, w, h);
    ctx.lineWidth = (2 * preview.width) / preview.clientWidth;
    ctx.strokeStyle = "#ff794f";
    ctx.strokeRect(x, y, w, h);
  };
  preview.onpointercancel = preview.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    const [x, y, w, h] = selection(e),
      frame = drag.frame;
    drag = undefined;
    get<HTMLButtonElement>("sendImage").disabled = false;
    if (
      e.type === "pointercancel" ||
      (w * preview.clientWidth) / preview.width < 12 ||
      (h * preview.clientHeight) / preview.height < 10
    )
      return draw(frame);
    preview.width = w;
    preview.height = h;
    ctx.drawImage(frame, -x, -y);
    localRead();
  };
  modal.addEventListener("close", () => {
    clear();
    drag = undefined;
    original = undefined;
    preview.width = preview.height = 0;
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!signedIn() || !modal.open || !progress.hidden || drag) return;
    cancel();
    pending(true);
    info.textContent = t("Reading text…");
    const ctrl = (request = new AbortController()),
      id = revision;
    timeout = window.setTimeout(() => ctrl.abort(), 30000);
    try {
      const raw = await cloudRequest(
        "ocr",
        { image: encode(preview) },
        ctrl.signal,
      );
      if (id !== revision || !modal.open) return;
      if (raw.trim()) clear();
      show(raw);
    } catch (error) {
      if (id === revision) {
        cancel();
        tools();
        info.textContent = t(
          error instanceof Error && ["401", "403"].includes(error.message)
            ? "Sign in again in Settings."
            : "Cloud OCR unavailable. Check your connection or account.",
        );
      }
    }
  };
}
