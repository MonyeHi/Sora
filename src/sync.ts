import {graphState} from "./personal.ts";
import type { State, Memory } from "./learning.ts";
import { readLocal, storeLocal } from "./evidence.ts";
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const counts = [
  "encounters",
  "dismissed",
  "studied",
  "sightings",
  "confirmed",
  "wrong",
  "listened",
  "quizRight",
  "quizWrong",
] as const;

// Three-way reconciliation. Without a shared baseline, two copies of an import
// are indistinguishable, so take the higher counter rather than counting twice.
export function reconcile(base: State, local: State, remote: State): State {
  const result = structuredClone(remote);
  for (const [key, l] of Object.entries(local)) {
    const r = remote[key],
      b = base[key];
    if (!r || equal(b, r)) {
      result[key] = structuredClone(l);
      continue;
    }
    if (equal(l, b)) continue;
    const m: Memory = structuredClone(l.last_day > r.last_day ? l : r);
    for (const k of counts) {
      if (l[k] === undefined && r[k] === undefined) continue;
      const x = l[k] ?? 0,
        y = r[k] ?? 0;
      m[k] = b ? Math.max(x, y, x + y - (b[k] ?? 0)) : Math.max(x, y);
    }
    m.favorite = b
      ? l.favorite === b.favorite
        ? r.favorite
        : l.favorite
      : !!(l.favorite || r.favorite);
    if (l.firstSeen || r.firstSeen)
      m.firstSeen = Math.min(l.firstSeen ?? Infinity, r.firstSeen ?? Infinity);
    for (const k of ["lastSeen", "seenDay", "opened", "hiddenUntil"] as const)
      if (l[k] || r[k]) m[k] = Math.max(l[k] ?? 0, r[k] ?? 0);
    m.langScans = {};
    m.trash = {};
    for (const lang of ["en", "ja"] as const) {
      const a = l.langScans?.[lang] ?? [],
        c = r.langScans?.[lang] ?? [],
        prior = new Set(b?.langScans?.[lang]);
      const x = l.trash?.[lang],
        y = r.trash?.[lang],
        old = b?.trash?.[lang];
      const bin = equal(x, old)
        ? y
        : equal(y, old)
          ? x
          : (x?.at ?? 0) > (y?.at ?? 0)
            ? x
            : y;
      if (bin) m.trash[lang] = bin;
      const deleted = new Set(bin?.scans);
      const left = new Set(a),
        right = new Set(c);
      const scans = [...new Set([...a, ...c])]
        .filter(
          (n) =>
            !deleted.has(n) && (!prior.has(n) || (left.has(n) && right.has(n))),
        )
        .sort((i, j) => i - j);
      if (scans.length) m.langScans[lang] = scans;
    }
    if (!Object.keys(m.trash).length) delete m.trash;
    result[key] = m;
  }
  return result;
}

export function syncHistory(
  db: IDBDatabase,
  state: State,
  persist: () => Promise<void>,
) {
  return async (
    owner: string,
    post: (body: unknown) => Promise<{ state: State; version: string | null }>,
  ) => {
    const key = "history-base:" + owner;
    const base = (await readLocal<State>(db, key)) ?? {};
    const local = structuredClone(graphState(state));
    const remote = await post({ owner });
    const merged = reconcile(base, local, remote.state);
    if (!equal(remote.state, merged))
      await post({ owner, version: remote.version, state: merged });
    // Preserve activity that occurred while the upload was in flight.
    Object.assign(state, reconcile(local, graphState(state), merged));
    await persist();
    await storeLocal(db, key, merged);
  };
}
