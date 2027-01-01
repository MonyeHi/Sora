import { json } from "./yobina.mjs";
const fields = new Set(
  "mastery confidence encounters last_day half_life opened dismissed studied firstSeen lastSeen sightings seenDay confirmed wrong hiddenUntil listened quizRight quizWrong".split(
    " ",
  ),
);
const numeric = (x) => Number.isFinite(x) && x >= 0;
const times = (x) => Array.isArray(x) && x.every(numeric);
const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
function valid(m) {
  return (
    record(m) &&
    ["mastery", "confidence", "encounters", "last_day", "half_life"].every(
      (k) => numeric(m[k]),
    ) &&
    m.mastery <= 1 &&
    m.confidence <= 1 &&
    Object.entries(m).every(([k, v]) => {
      if (fields.has(k)) return numeric(v);
      if (k === "favorite") return typeof v === "boolean";
      if (k === "lastAction")
        return typeof v === "string" && /^[a-z-]{1,16}$/.test(v);
      if (k !== "langScans" && k !== "trash") return false;
      return (
        record(v) &&
        Object.entries(v).every(
          ([l, x]) =>
            ["ja", "en"].includes(l) &&
            (k === "langScans"
              ? times(x)
              : record(x) &&
                Object.keys(x).length === 2 &&
                numeric(x.at) &&
                times(x.scans)),
        )
      );
    })
  );
}
export async function history(env, user, body) {
  if (body.owner !== user.id) return json({}, 403);
  if (!("state" in body)) {
    const prior = await env.DB.prepare(
      "SELECT version,data FROM history WHERE userId=?",
    )
      .bind(user.id)
      .first();
    return json({
      version: prior?.version ?? null,
      state: JSON.parse(prior?.data ?? "{}"),
    });
  }
  if (
    !record(body.state) ||
    !Object.entries(body.state).every(
      ([k, m]) => /^word:\d+:sense:\d+$/.test(k) && valid(m),
    )
  )
    return json({}, 400);
  const version = crypto.randomUUID(),
    data = JSON.stringify(body.state);
  const result =
    body.version === null
      ? await env.DB.prepare(
          "INSERT OR IGNORE INTO history(userId,version,data) VALUES (?,?,?)",
        )
          .bind(user.id, version, data)
          .run()
      : await env.DB.prepare(
          "UPDATE history SET version=?,data=? WHERE userId=? AND version=?",
        )
          .bind(version, data, user.id, body.version)
          .run();
  return result.meta.changes ? json({ version }) : json({}, 409);
}
