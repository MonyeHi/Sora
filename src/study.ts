import type { Concept } from "./knowledge.ts";
import { t } from "./locale.ts";
export let english = false;
export const label = (r: Concept) => (english ? r.english : r.name);
export const japanese = (r: Concept) =>
  r.name + (r.reading === r.name ? "" : " · " + r.reading);
export function configureStudy() {
  english = localStorage["sora.lang"] === "en";
  const byId = (id: string) => document.getElementById(id)!;
  const toggle = byId("studyToggle"),
    select = byId("study") as HTMLSelectElement;
  const paint = () => {
    const code = english ? "en" : "ja";
    document.documentElement.dataset.study = code;
    toggle.textContent = code.toUpperCase();
    toggle.setAttribute(
      "aria-label",
      t("Study language") + " · " + (english ? "English" : "日本語"),
    );
    select.value = code;
    document.querySelector("h1")!.textContent = t(
      english ? "English in view" : "Japanese in view",
    );
    document.title = "Sora · " + document.querySelector("h1")!.textContent;
    const sample = document.querySelector(".sample")!;
    sample.textContent = english ? "mountain" : "山 ";
    if (!english) {
      const kana = document.createElement("span");
      kana.textContent = "やま";
      sample.append(kana);
    }
    byId("export").hidden = english;
    byId("difficulty").hidden = english;
    byId("ruby").parentElement!.hidden = english;
    // Preview follows the study language, never the interface locale:
    // Japanese study shows and speaks Japanese even in a Chinese UI.
    byId("previewText").textContent = english
      ? "Welcome to Sora, your world of English."
      : "Soraへようこそ。日本語の世界です。";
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
  toggle.onclick = () => change(!english);
  select.onchange = () => change(select.value === "en");
  window.addEventListener("sora-language", paint);
  paint();
}
