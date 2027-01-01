import type { Concept } from "./knowledge.ts";
import type { State } from "./learning.ts";
export type OwnLabel = {
  word: string;
  reading: string;
  meaning: string;
  lang: "ja" | "en";
};
export const localID = (id: string) =>
  /^local:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
export function validLabel(v: unknown): v is OwnLabel {
  if (!v || typeof v !== "object") return false;
  const a = v as OwnLabel;
  return (
    Object.keys(a).length === 4 &&
    ["ja", "en"].includes(a.lang) &&
    [a.word, a.reading, a.meaning].every(
      (x, i) =>
        typeof x === "string" &&
        x.length <= [40, 60, 160][i] &&
        !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(x),
    ) &&
    !!a.word.trim()
  );
}
export function personalConcept(uid: string, own: OwnLabel): Concept {
  if (!localID(uid) || !validLabel(own)) throw Error("Invalid custom label");
  return {
    uid,
    id: uid,
    name: own.word,
    english: own.word,
    reading: own.reading || own.word,
    meaning: own.meaning,
    level: null,
    kind: "personal",
    threshold: 2,
    margin: 1,
    temporal: false,
    utility: 0,
    offset: -1,
    affix: [],
    links: [],
  };
}
export function loadPersonal(kg: Concept[], state: State) {
  const ids = new Set(kg.map((r) => r.uid));
  for (const [uid, m] of Object.entries(state))
    if (localID(uid) && validLabel(m.own) && !ids.has(uid))
      kg.push(personalConcept(uid, m.own));
}

// Opt-in history sync has a narrow schema even when a backup included unknown fields.
const counters = new Set(
  "mastery confidence encounters last_day half_life opened dismissed studied firstSeen lastSeen sightings seenDay confirmed wrong hiddenUntil listened quizRight quizWrong".split(
    " ",
  ),
);
const events = new Set(
  "dismiss study seen open known new confirm wrong favorite hide listen quiz-right quiz-wrong".split(
    " ",
  ),
);
export function graphState(state: State): State {
  const clean: State = {};
  for (const [id, m] of Object.entries(state)) {
    if (!/^word:\d+:sense:\d+$/.test(id) || m.own) continue;
    const row = Object.fromEntries(
      Object.entries(m).filter(
        ([key, v]) => counters.has(key) && Number.isFinite(v),
      ),
    ) as State[string];
    if (typeof m.favorite === "boolean") row.favorite = m.favorite;
    if (m.lastAction && events.has(m.lastAction)) row.lastAction = m.lastAction;
    if (m.langScans) row.langScans = {};
    for (const lang of ["en", "ja"] as const) {
      const scans = m.langScans?.[lang],
        trash = m.trash?.[lang];
      if (Array.isArray(scans))
        row.langScans![lang] = scans.filter(Number.isFinite);
      if (trash && Number.isFinite(trash.at) && Array.isArray(trash.scans)) {
        row.trash ??= {};
        row.trash[lang] = {
          at: trash.at,
          scans: trash.scans.filter(Number.isFinite),
        };
      }
    }
    clean[id] = row;
  }
  return clean;
}
