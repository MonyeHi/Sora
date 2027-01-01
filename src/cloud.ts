import { capture } from "./composition.ts";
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

export function cloudReader(
  source: () => HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null,
  open: (d: HTMLDialogElement) => void,
  kg: Concept[],
  study: (word: Concept) => void,
  speak: (text: string, lang: string, slow: boolean) => void,
  stop: () => void,
) {
  const get = <T extends HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  const modal = get<HTMLDialogElement>("ocr"),
    preview = get<HTMLImageElement>("ocrPreview"),
    form = get<HTMLFormElement>("sendFrame"),
    send = get<HTMLButtonElement>("sendImage"),
    result = get("ocrText"),
    matches = get("ocrMatches");
  let request: AbortController | undefined;
  const translated = get("ocrTranslation"),
    retry = get("translateOcr"),
    info = get("cloudStatus");
  const language = () =>
    /[ぁ-ヿ]/.test(result.textContent || "")
      ? "ja"
      : /[一-鿿]/.test(result.textContent || "")
        ? "zh"
        : "en";
  const read = (slow = false) => {
    if (!retry.hidden) speak(result.textContent || "", language(), slow);
  };
  const redo = () => {
    if (!retry.hidden)
      translate(
        result.textContent || "",
        locale === language() ? (locale === "en" ? "ja" : "en") : locale,
        translated,
        info,
      );
  };
  retry.onclick = redo;
  press(
    result,
    () => read(),
    () => read(true),
  );
  press(
    translated,
    () => speak(translated.textContent || "", translated.lang, false),
    redo,
  );

  get("cloud").onclick = () => {
    const media = source();
    if (!media || !signedIn()) return;
    const canvas =
      media instanceof HTMLCanvasElement
        ? media
        : document.createElement("canvas");
    if (!(media instanceof HTMLCanvasElement)) capture(canvas, media);
    preview.src = canvas.toDataURL("image/jpeg", 0.83);
    form.hidden = false;
    translated.hidden = retry.hidden = true;
    info.textContent = "";
    result.textContent = "";
    matches.replaceChildren();
    send.disabled = false;
    open(modal);
    modal.scrollTop = 0;
  };
  modal.addEventListener("close", () => {
    request?.abort();
    cancelCloud();
    stop();
    translated.textContent = "";
    preview.removeAttribute("src");
    matches.replaceChildren();
    result.textContent = "";
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (send.disabled || !signedIn() || !modal.open) return;
    const ctrl = (request = new AbortController());
    const timer = setTimeout(() => ctrl.abort(), 30000);
    send.disabled = true;
    result.textContent = t("Reading text…");
    try {
      const raw = await cloudRequest(
        "ocr",
        { image: preview.src },
        ctrl.signal,
      );
      if (!modal.open || ctrl.signal.aborted) return;
      form.hidden = true;
      const text = raw.trim().normalize("NFKC");
      retry.hidden = !text;
      result.textContent = text || t("No text found.");
      for (const r of kg
        .filter(
          (r) =>
            (text.includes(r.name) &&
              (/[一-鿿]/.test(r.name) || r.name.length >= 2)) ||
            new RegExp(
              "\\b" + r.english.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b",
              "i",
            ).test(text),
        )
        .sort((a, b) => b.name.length - a.name.length)
        .slice(0, 8)) {
        const btn = document.createElement("button");
        btn.lang = english ? "en" : "ja";
        btn.textContent = label(r);
        btn.onclick = () => study(r);
        matches.append(btn);
      }
    } catch (error) {
      if (ctrl === request && modal.open)
        result.textContent = t(
          error instanceof Error && ["401", "403"].includes(error.message)
            ? "Sign in again in Settings."
            : "Cloud OCR unavailable. Check your connection or account.",
        );
    } finally {
      clearTimeout(timer);
      if (ctrl === request) send.disabled = false;
    }
  };
}
