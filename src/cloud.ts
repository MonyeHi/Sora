import { capture } from "./composition.ts";
import type { Concept } from "./knowledge.ts";
import { t } from "./locale.ts";

export function cloudReader(
  source: () => HTMLImageElement | HTMLVideoElement | null,
  open: (d: HTMLDialogElement) => void,
  kg: Concept[],
  study: (word: Concept) => void,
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
  let request: AbortController | undefined,
    sessionKey = "";
  get("cloud").onclick = () => {
    const media = source();
    if (!media) return;
    const canvas = document.createElement("canvas");
    capture(canvas, media);
    preview.src = canvas.toDataURL("image/jpeg", 0.83);
    form.hidden = false;
    key.value = sessionKey;
    result.textContent = "";
    matches.replaceChildren();
    send.disabled = false;
    open(modal);
    modal.scrollTop = 0;
  };
  modal.addEventListener("close", () => {
    request?.abort();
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
      sessionKey = key.value.trim();
      form.hidden = true;
      const text = raw.trim().normalize("NFKC");
      result.textContent = text || t("No text found.");
      for (const r of kg
        .filter(
          (r) =>
            text.includes(r.name) &&
            (/[一-鿿]/.test(r.name) || r.name.length >= 2),
        )
        .sort((a, b) => b.name.length - a.name.length)
        .slice(0, 8)) {
        const btn = document.createElement("button");
        btn.lang = "ja";
        btn.textContent = r.name;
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
