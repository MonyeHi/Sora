export * from "./learning.ts";
import { migrateScans, type State } from "./learning.ts";
export function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("sora", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("memory");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export function load(db: IDBDatabase) {
  return new Promise<State>((resolve, reject) => {
    const r = db.transaction("memory").objectStore("memory").get("state");
    r.onsuccess = () => {
      const state: State = r.result ?? {};
      migrateScans(state); // persisted by the startup save in main
      resolve(state);
    };
    r.onerror = () => reject(r.error);
  });
}
import { snapshots, writeCopies, type Folder } from "./backups.ts";
import type { Concept } from "./knowledge.ts";
export function readLocal<T>(db: IDBDatabase, key: string) {
  return new Promise<T | undefined>((resolve, reject) => {
    const r = db.transaction("memory").objectStore("memory").get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export function storeLocal(db: IDBDatabase, key: string, value?: unknown) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("memory", "readwrite", { durability: "strict" });
    const store = tx.objectStore("memory");
    if (value === undefined) store.delete(key);
    else store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
let writes = Promise.resolve();
export function save(
  db: IDBDatabase,
  state: State,
  kg: Concept[],
  report: (msg: string) => void,
  purge?: string[],
  newPhoto?: { uid: string; photo: import("./backups.ts").PhotoRecord },
) {
  const pending = structuredClone(state);
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("memory", "readwrite", { durability: "strict" });
    const store = tx.objectStore("memory");
    if (newPhoto) store.put(newPhoto.photo, "picture:" + newPhoto.uid);
    const prior = store.get("state");
    const keys = store.getAllKeys();
    const values = store.getAll();
    let files: ReturnType<typeof snapshots>;
    values.onsuccess = () => {
      const merged = { ...prior.result, ...pending };
      // Explicitly purged personal entries cannot be merged back from prior storage.
      for (const id of purge ?? [])
        if (id.startsWith("local:") && !pending[id]) delete merged[id];
      // Atlas photos ride along in the JSON backup (clean picture:
      // wins over a legacy labeled: copy), so an origin move keeps them.
      const photos: Record<string, any> = {};
      (keys.result as string[]).forEach((key, i) => {
        const uid = String(key).replace(/^(picture|labeled):/, "");
        if (uid === key) return;
        if (String(key).startsWith("picture:") || !photos[uid])
          photos[uid] = values.result[i];
      });
      files = snapshots(merged, kg, photos);
      store.put(merged, "state");
      for (const [name, body] of Object.entries(files)) store.put(body, name);
    };
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      resolve();
      writes = writes
        .then(async () => {
          const folder = await readLocal<Folder>(db, "folder");
          if (folder) {
            await writeCopies(folder, files);
            report("JSON and word list saved locally and in " + folder.name);
          } else report("JSON and word list saved in this browser.");
        })
        .catch((e) =>
          report("Saved locally. Folder backup failed. " + String(e)),
        );
    };
  });
}
