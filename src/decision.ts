import type { Concept } from "./knowledge.ts";
import type { Hit } from "./grounding.ts";
import type { State, Memory } from "./evidence.ts";
export type Policy = { profiles: number[]; table: Float32Array };
export function value(
  r: Concept,
  level: number,
  state: State,
  policy: Policy,
  day: number,
) {
  const recall = (m?: Memory) =>
    m ? m.mastery * 2 ** (-Math.max(0, day - m.last_day) / m.half_life) : 0;
  const m = state[r.uid];
  let transfer = 0;
  for (const id of r.affix) {
    const a = state[id];
    if (a?.confidence >= 0.6 && recall(a) >= 0.5)
      transfer += a.confidence * recall(a);
  }
  const u = policy.profiles.indexOf(Math.round(r.utility * 100));
  if (u < 0) throw Error("No matching policy profile");
  const i =
    (((u * 3 + level) * 4 + Math.min(3, Math.round(transfer))) * 101 +
      Math.round(recall(m) * 100)) *
    2;
  const fit = r.level
    ? 1 / (1 + 0.4 * Math.abs(5 - 2 * level - Number(r.level[1])))
    : 0.65;
  const recent = m?.opened && day - m.opened < 1 / 144 ? 0.45 : 1;
  return policy.table[i] * policy.table[i + 1] * fit * recent;
}
export function rank<T extends Hit>(
  tracks: T[],
  kg: Concept[],
  level: number,
  state: State,
  policy: Policy,
  day: number,
) {
  const score = (t: T) =>
    value(kg[t.index], level, state, policy, day) *
    t.score *
    (1 + Math.max(0, t.context));
  const out: T[] = [];
  for (const t of tracks.slice().sort((a, b) => score(b) - score(a))) {
    const r = kg[t.index];
    if (state[r.uid]?.mastery >= 0.9 && day - state[r.uid].last_day < 1)
      continue;
    if (
      out.some(
        (a) =>
          kg[a.index].name === r.name ||
          Math.hypot(t.x - a.x, t.y - a.y) < Math.min(t.size, a.size) * 0.34 ||
          r.links.some((l) => kg[a.index].uid === l.uid),
      )
    )
      continue;
    out.push(t);
    if (out.length === 4) break;
  }
  return out;
}
