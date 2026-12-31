import { capture } from "./composition.ts";
import type { Concept } from "./knowledge.ts";
import { sessionKey, setKey, translate, press, cancelCloud } from "./retry.ts";
import { label, english } from "./study.ts";
import { t, locale } from "./locale.ts";

export function cloudReader(
  source: () => HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null,
  open: (d: HTMLDialogElement) => void,
  kg: Concept[],
  study: (word: Concept) => void,
  speak: (text: string, lang: string, cloud: boolean) => void,
  stop: () => void,
) {
  const get = <T extends HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  const modal = get<HTMLDialogElement>("ocr"),
    key = get<HTMLInputElement>("cloudKey"),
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
  const read = (cloud = false) => {
    if (!retry.hidden) speak(result.textContent || "", language(), cloud);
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
    if (!media) return;
    const canvas =
      media instanceof HTMLCanvasElement
        ? media
        : document.createElement("canvas");
    if (!(media instanceof HTMLCanvasElement)) capture(canvas, media);
    preview.src = canvas.toDataURL("image/jpeg", 0.83);
    form.hidden = false;
    key.value = sessionKey();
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
    key.value = "";
    matches.replaceChildren();
    result.textContent = "";
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (send.disabled || !key.value.trim() || !modal.open) return;
    const ctrl = (request = new AbortController());
    const timer = setTimeout(() => ctrl.abort(), 30000);
    send.disabled = true;
    result.textContent = t("Reading text…");
    try {
      const response = await fetch(
        "https://api.deepinfra.com/v1/openai/chat/completions",
        {
          method: "POST",
          credentials: "omit",
          redirect: "error",
          referrerPolicy: "no-referrer",
          signal: ctrl.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + key.value.trim(),
          },
          body: JSON.stringify({
            model: "deepseek-ai/DeepSeek-OCR",
            max_tokens: 768,
            temperature: 0,
            messages: [
              {
                role: "user",
                content: [
                  { type: "image_url", image_url: { url: preview.src } },
                  { type: "text", text: "Free OCR." },
                ],
              },
            ],
          }),
        },
      );
      if (!response.ok) throw Error(String(response.status));
      const raw = (await response.json()).choices?.[0]?.message?.content;
      if (typeof raw !== "string") throw Error();
      if (!modal.open || ctrl.signal.aborted) return;
      setKey(key.value);
      key.value = "";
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
            ? "Check your DeepInfra key."
            : "Cloud OCR unavailable. Check your connection or account.",
        );
    } finally {
      clearTimeout(timer);
      if (ctrl === request) send.disabled = false;
    }
  };
}
