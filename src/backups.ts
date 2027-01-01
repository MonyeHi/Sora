import { localID, validLabel } from "./personal.ts";
import { migrateScans, statusOf, type State, type Memory } from "./learning.ts";
import type { Concept } from "./knowledge.ts";
// Atlas photos live in IndexedDB under picture:/labeled: keys, separate
// from learning state. They are part of the backup so moving to a new
// origin (e.g. a custom domain) does not lose the collection's photos.
export type PhotoRecord = {
  url: string;
  at: number;
  clean?: boolean;
  bubble?: { x: number; y: number };
  focus?: { x: number; y: number };
  signature?: number[];
};
export function snapshots(
  state: State,
  kg: Concept[],
  photos: Record<string, PhotoRecord> = {},
) {
  const byID = new Map(kg.map((r) => [r.uid, r]));
  const lines = [
    "Yobina · Japanese / English word list",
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
    "yobina-learning.json": JSON.stringify(
      { format: "yobina-learning", version: 1, state, photos },
      null,
      2,
    ),
    "yobina-words.txt": lines.join("\n") + "\n",
  };
}
export function restoreMissing(state: State, pack: any) {
  if (
    !["yobina-learning", "sora-learning"].includes(pack?.format) ||
    pack.version !== 1 ||
    !pack.state ||
    typeof pack.state !== "object" ||
    Array.isArray(pack.state)
  )
    throw Error("Expected a Yobina JSON backup");
  const additions: State = {};
  for (const [uid, m] of Object.entries(pack.state) as [string, Memory][]) {
    if (
      (!/^word:\d+:sense:\d+$/.test(uid) && !localID(uid)) ||
      !m ||
      (localID(uid) ? !validLabel(m.own) : m.own !== undefined) ||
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
        k === "own"
          ? !validLabel(v)
          : k === "trash"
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

const point = (v: any) =>
  v === undefined || (!!v && Number.isFinite(v.x) && Number.isFinite(v.y));
/** Validated atlas photos from a backup pack, keyed by concept UID. */
export function restorePhotos(pack: any): Record<string, PhotoRecord> {
  const photos = pack?.photos ?? {};
  if (!photos || typeof photos !== "object" || Array.isArray(photos))
    throw Error("Invalid photos in backup");
  for (const [uid, photo] of Object.entries(photos) as [string, any][]) {
    if (
      (!/^word:\d+:sense:\d+$/.test(uid) && !localID(uid)) ||
      !photo ||
      typeof photo.url !== "string" ||
      !/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(
        photo.url,
      ) ||
      !Number.isFinite(photo.at) ||
      !point(photo.bubble) ||
      !point(photo.focus) ||
      (photo.clean !== undefined && typeof photo.clean !== "boolean") ||
      (photo.signature !== undefined &&
        (!Array.isArray(photo.signature) ||
          photo.signature.some((x: unknown) => !Number.isFinite(x))))
    )
      throw Error("Invalid photo in backup");
  }
  return photos;
}
