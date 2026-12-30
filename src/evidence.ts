export * from "./learning.ts";
import type { State } from "./learning.ts";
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
    r.onsuccess = () => resolve(r.result ?? {});
    r.onerror = () => reject(r.error);
  });
}
export function save(db: IDBDatabase, state: State) {
  const tx = db.transaction("memory", "readwrite");
  tx.objectStore("memory").put(state, "state");
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
