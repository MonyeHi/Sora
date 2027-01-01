import type { Concept } from "./knowledge.ts";
import { t, locale } from "./locale.ts";
export let english = false;
export const label = (r: Concept) => (english ? r.english : r.name);
export const japanese = (r: Concept) =>
  r.name + (r.reading === r.name ? "" : " · " + r.reading);
export function configureStudy() {
  english = localStorage["sora.lang"] === "en";
  const byId = (id: string) => document.getElementById(id)!;
  const select = byId("study") as HTMLSelectElement;
  const paint = () => {
    const code = english ? "en" : "ja";
    document.documentElement.dataset.study = code;
    select.value = code;
    document.querySelector("h1")!.textContent = t(
      english ? "English in view" : "Japanese in view",
    );
    document.title = "Yobina · " + document.querySelector("h1")!.textContent;
    const scene = document.querySelector<HTMLElement>(".scene")!;
    const sample = scene.querySelector<HTMLElement>(".sample")!;
    const title = {
      en: "The Rocky Mountains, Lander’s Peak by Albert Bierstadt",
      ja: "葛飾北斎「凱風快晴」",
    }[code];
    sample.lang = code;
    sample.textContent = english ? "mountain" : "山";
    const hint = document.createElement("span");
    hint.lang = locale;
    hint.textContent = english
      ? locale === "en"
        ? ""
        : "山"
      : locale === "en"
        ? "mountain"
        : locale === "zh"
          ? "山峰"
          : "やま";
    if (hint.textContent) sample.append(hint);
    scene.setAttribute("aria-label", title + " · " + sample.textContent);
    byId("export").hidden = english;
    byId("difficulty").hidden = english;
    byId("ruby").parentElement!.hidden = english;
    // Preview follows the study language, never the interface locale:
    // Japanese study shows and speaks Japanese even in a Chinese UI.
    byId("previewText").lang = code;
    byId("previewText").textContent = english
      ? "Welcome to Yobina, your world of English."
      : "Yobinaへようこそ。日本語の世界です。";
    byId("order").querySelector("[value=kana]")!.textContent = t(
      english ? "Alphabetical" : "Reading",
    );
  };
  function change(value: boolean) {
    english = value;
    localStorage["sora.lang"] = value ? "en" : "ja";
    paint();
    window.dispatchEvent(new Event("sora-study"));
  }
  select.onchange = () => change(select.value === "en");
  window.addEventListener("sora-language", paint);
  paint();
}
