import type { Concept } from "./knowledge.ts";
export type Action =
  | "dismiss"
  | "study"
  | "seen"
  | "open"
  | "known"
  | "new"
  | "confirm"
  | "wrong"
  | "favorite"
  | "hide"
  | "listen"
  | "quiz-right"
  | "quiz-wrong";
export type Memory = {
  own?: import("./personal.ts").OwnLabel;
  mastery: number;
  confidence: number;
  encounters: number;
  last_day: number;
  half_life: number;
  opened?: number;
  dismissed?: number;
  studied?: number;
  firstSeen?: number;
  lastSeen?: number;
  sightings?: number;
  seenDay?: number;
  // Every scan time (epoch days), filed under the study language in use.
  // The atlas shows only concepts with scans in the current language;
  // the saved photo stays one per concept, shared across languages.
  langScans?: Partial<Record<"ja" | "en", number[]>>;
  // Deleted scan records, per study language, kept 30 days in recycle bin.
  trash?: Partial<Record<"ja" | "en", { at: number; scans: number[] }>>;
  confirmed?: number;
  wrong?: number;
  favorite?: boolean;
  hiddenUntil?: number;
  listened?: number;
  quizRight?: number;
  quizWrong?: number;
  lastAction?: string;
};
export type State = Record<string, Memory>;
export type StudyLang = "ja" | "en";
/**
 * Migration: pre-langScans records only kept first/last/sightings with no
 * language. Their known scan times are filed under both languages so no
 * collected word disappears from either atlas; every new scan is filed
 * under exactly the language in use, so the atlases separate from here.
 */
export function migrateScans(state: State): boolean {
  let changed = false;
  for (const m of Object.values(state)) {
    if (m.langScans) continue;
    // A recycled record already used language-specific scans. An empty
    // index prevents legacy dates from recreating it after trash expires.
    if (m.trash) {
      m.langScans = {};
      changed = true;
      continue;
    }
    const first = m.firstSeen ?? m.seenDay;
    if (first === undefined) continue;
    const times = [...new Set([first, m.lastSeen ?? first])].sort(
      (a, b) => a - b,
    );
    m.langScans = { ja: [...times], en: [...times] };
    changed = true;
  }
  return changed;
}
export function purgeTrash(state: State, now = day()): string[] {
  const purged: string[] = [];
  for (const [uid, m] of Object.entries(state)) {
    if (!m.trash) continue;
    for (const lang of ["ja", "en"] as const)
      if (m.trash[lang] && now - m.trash[lang]!.at > 30) delete m.trash[lang];
    if (!Object.keys(m.trash).length) { delete m.trash; purged.push(uid); }
  }
  return purged;
}
export const scansIn = (m: Memory | undefined, lang: StudyLang) =>
  m?.langScans?.[lang] ?? [];
export const day = () => Date.now() / 86400000;
export function update(
  m: Memory | undefined,
  event: Action,
  now = day(),
): Memory {
  const p: Memory = m ?? {
    mastery: 0,
    confidence: 0,
    encounters: 0,
    last_day: now,
    half_life: 14,
  };
  const base = { ...p, lastAction: event };
  switch (event) {
    case "dismiss":
      return { ...base, dismissed: (p.dismissed ?? 0) + 1 };
    case "study":
      return { ...base, studied: (p.studied ?? 0) + 1 };
    case "seen":
      return Math.floor(p.seenDay ?? -1) === Math.floor(now)
        ? base
        : { ...base, seenDay: now, encounters: p.encounters + 1 };
    case "open":
      return { ...base, opened: now, encounters: p.encounters + 1 };
    case "known":
      return {
        ...base,
        mastery: 0.95,
        confidence: 0.8,
        last_day: now,
        half_life: Math.max(p.half_life, 30),
      };
    case "new":
      return {
        ...base,
        mastery: 0,
        confidence: 0.8,
        last_day: now,
        half_life: 7,
      };
    case "confirm":
      return { ...base, confirmed: (p.confirmed ?? 0) + 1 };
    case "wrong":
      return { ...base, wrong: (p.wrong ?? 0) + 1, hiddenUntil: now + 1 / 24 };
    case "favorite":
      return { ...base, favorite: !p.favorite };
    case "hide":
      return { ...base, hiddenUntil: now + 7 };
    case "listen":
      return { ...base, listened: (p.listened ?? 0) + 1 };
    case "quiz-right":
      return {
        ...base,
        quizRight: (p.quizRight ?? 0) + 1,
        mastery: Math.min(0.95, p.mastery + 0.25),
        confidence: 0.85,
        last_day: now,
        half_life: p.half_life * 1.6,
      };
    case "quiz-wrong":
      return {
        ...base,
        quizWrong: (p.quizWrong ?? 0) + 1,
        mastery: Math.max(0, p.mastery - 0.3),
        confidence: 0.85,
        last_day: now,
        half_life: Math.max(3, p.half_life / 2),
      };
  }
}
export const statusOf = (m: Memory) =>
  m.mastery >= 0.9
    ? "known"
    : m.favorite ||
        (m.confirmed ?? 0) > 0 ||
        (m.quizWrong ?? 0) > 0 ||
        m.confidence >= 0.8
      ? "learning"
      : "encountered";
const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return (h >>> 0).toString(16);
};
/** yomu-update packet (format v1) importable by Yomu reader / `Y import`. */
export function exportYomu(state: State, kg: Concept[], now = new Date()) {
  const stamp = `${now.getTime()}-yomu_local_sora`;
  const iso = now.toISOString();
  const rows = kg
    .filter((r) => state[r.uid] && !state[r.uid].own)
    .map((r) => {
      const m = state[r.uid];
      const data: Record<string, unknown> = {
        id: "lr:sora-" + hash(r.uid),
        aliases: [],
        kind: "vocabulary",
        lemma: r.name,
        reading: r.reading,
        pos: r.kind,
        sense: r.meaning,
        legacySense: false,
        meaning: r.meaning,
        meanings: [r.meaning],
        explanation: "",
        connection: "",
        function: "",
        origin: "sora",
        jlpt: r.level ?? "",
        graphUid: "",
        status: statusOf(m),
        contextEnabled: true,
        contextUpdatedAt: "",
        counterParts: [],
        mergedKeys: [],
        manualStatus: m.confidence >= 0.8,
        manualDefinition: false,
        notes: `sora: dismissed=${m.dismissed ?? 0} studied=${m.studied ?? 0} favorite=${m.favorite ? 1 : 0} confirmed=${m.confirmed ?? 0} wrong=${m.wrong ?? 0} listened=${m.listened ?? 0} quiz=${m.quizRight ?? 0}/${(m.quizRight ?? 0) + (m.quizWrong ?? 0)}`,
        variants: [],
        examples: r.phrase ? [{ ja: r.phrase, zh: "" }] : [],
        sources: [{ id: "sora", title: "Yobina camera" }],
        encodings: [],
        seenCount: m.encounters,
        askedCount: (m.quizRight ?? 0) + (m.quizWrong ?? 0),
        evidence: [
          {
            at: iso,
            text: `Yobina ${m.lastAction ?? "seen"}; mastery=${m.mastery.toFixed(2)}`,
          },
        ],
        confidence: Math.round(m.confidence * 100),
        graphMapping: {
          uid: r.uid,
          origin: "sora",
          confidence: 1,
          reason: "Yobina concept bank",
          status: "confirmed",
        },
        createdAt: iso,
        updatedAt: iso,
        lastSeenAt: iso,
      };
      return {
        kind: "learning",
        id: data.id as string,
        data,
        clock: Object.fromEntries(Object.keys(data).map((k) => [k, stamp])),
        deleted: "",
      };
    });
  return {
    format: "yomu-update",
    version: 1,
    account: "",
    createdAt: iso,
    rows,
  };
}
/** Merge a yomu-update packet back into Yobina state (by graph UID or exact lemma, reading and sense). */
export function importYomu(state: State, kg: Concept[], pack: any): number {
  if (
    pack?.format !== "yomu-update" ||
    pack.version !== 1 ||
    !Array.isArray(pack.rows)
  )
    throw Error("Not a yomu-update file");
  let n = 0;
  for (const row of pack.rows) {
    if (row.deleted || row.kind !== "learning") continue;
    const d = row.data ?? {};
    const uid = d.graphMapping?.uid || d.graphUid;
    const options = uid
      ? kg.filter((x) => x.uid === uid)
      : kg.filter(
          (x) =>
            x.name === d.lemma &&
            x.reading === d.reading &&
            d.sense === x.meaning,
        );
    const r = options.length === 1 ? options[0] : undefined;
    if (!r) continue;
    const timestamp = Date.parse(d.updatedAt || d.lastSeenAt || "") / 86400000;
    const date = Number.isFinite(timestamp)
      ? Math.min(timestamp, day())
      : day();
    const m = state[r.uid] ?? {
      mastery: 0,
      confidence: 0,
      encounters: 0,
      last_day: date,
      half_life: 14,
    };
    if (m.confidence >= 0.8 && m.last_day > date) continue;
    m.encounters = Math.max(
      m.encounters,
      Number.isSafeInteger(d.seenCount) ? d.seenCount : 0,
    );
    if (d.status === "known") {
      m.last_day = date;
      m.half_life = Math.max(30, m.half_life);
      m.mastery = Math.max(m.mastery, 0.95);
      m.confidence = Math.max(m.confidence, 0.8);
    } else if (d.status === "learning")
      m.confidence = Math.max(m.confidence, 0.8);
    if (/favorite=1/.test(d.notes ?? "")) m.favorite = true;
    state[r.uid] = m;
    n++;
  }
  return n;
}
export function quizChoices(r: Concept, kg: Concept[], rand = Math.random) {
  const pool = kg.filter((x) => x.kind!=="personal" && x.uid !== r.uid && x.meaning !== r.meaning);
  const picks: Concept[] = [];
  while (picks.length < 2 && pool.length)
    picks.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return [r, ...picks].sort(() => rand() - 0.5);
}
export const stats = (state: State) => {
  const v = Object.values(state);
  return {
    recognized: v.filter((m) => m.encounters > 0).length,
    favorite: v.filter((m) => m.favorite).length,
    confirmed: v.filter((m) => (m.confirmed ?? 0) > 0).length,
    known: v.filter((m) => m.mastery >= 0.9).length,
  };
};
