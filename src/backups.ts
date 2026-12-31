import { migrateScans, statusOf, type State, type Memory } from "./learning.ts";
import type { Concept } from "./knowledge.ts";
export function snapshots(state: State, kg: Concept[]) {
  const byID = new Map(kg.map((r) => [r.uid, r]));
  const lines = [
    "Sora · Japanese / English word list",
    "Word · Reading · Meaning · Status · Encounters · Sense · English",
  ];
  for (const [uid, m] of Object.entries(state).sort()) {
    const r = byID.get(uid);
    lines.push(
      [
        r?.name ?? uid,
        r?.reading,
        r?.meaning,
        statusOf(m) + (m.favorite ? " ★" : ""),
        m.encounters,
        uid,
        r?.english,
      ].join(" · "),
    );
  }
  return {
    "sora-learning.json": JSON.stringify(
      { format: "sora-learning", version: 1, state },
      null,
      2,
    ),
    "sora-words.txt": lines.join("\n") + "\n",
  };
}
export function restoreMissing(state: State, pack: any) {
  if (
    pack?.format !== "sora-learning" ||
    pack.version !== 1 ||
    !pack.state ||
    typeof pack.state !== "object" ||
    Array.isArray(pack.state)
  )
    throw Error("Expected a Sora JSON backup");
  const additions: State = {};
  for (const [uid, m] of Object.entries(pack.state) as [string, Memory][]) {
    if (
      !/^word:\d+:sense:\d+$/.test(uid) ||
      !m ||
      ![m.mastery, m.confidence, m.last_day, m.half_life, m.encounters].every(
        Number.isFinite,
      ) ||
      m.mastery < 0 ||
      m.mastery > 1 ||
      m.confidence < 0 ||
      m.confidence > 1 ||
      m.half_life <= 0 ||
      !Number.isSafeInteger(m.encounters) ||
      m.encounters < 0 ||
      Object.entries(m).some(([k, v]) =>
        k === "trash"
          ? !v ||
            typeof v !== "object" ||
            Array.isArray(v) ||
            Object.entries(v).some(
              ([language, item]) =>
                !["ja", "en"].includes(language) ||
                !Number.isFinite(item?.at) ||
                !Array.isArray(item?.scans) ||
                item.scans.some((x: unknown) => !Number.isFinite(x)),
            )
          : k === "langScans"
            ? !v ||
              typeof v !== "object" ||
              Object.entries(v as object).some(
                ([lang, times]) =>
                  !["ja", "en"].includes(lang) ||
                  !Array.isArray(times) ||
                  times.some((x) => !Number.isFinite(x)),
              )
            : typeof v !== "boolean" &&
              typeof v !== "string" &&
              !Number.isFinite(v),
      )
    )
      throw Error("Invalid learning record in backup");
    if (!state[uid]) additions[uid] = m;
  }
  migrateScans(additions);
  Object.assign(state, additions);
  return Object.keys(additions).length;
}
export type Folder = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: "readwrite" }): Promise<PermissionState>;
};
export async function writeCopies(
  folder: Folder,
  files: ReturnType<typeof snapshots>,
) {
  if ((await folder.queryPermission({ mode: "readwrite" })) !== "granted")
    throw Error("Reconnect the backup folder to resume file copies.");
  for (const [name, body] of Object.entries(files)) {
    const file = await folder.getFileHandle(name, { create: true });
    const writer = await file.createWritable();
    await writer.write(body);
    await writer.close();
  }
}
