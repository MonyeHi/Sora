export type Memory = {
  mastery: number;
  confidence: number;
  encounters: number;
  last_day: number;
  half_life: number;
  opened?: number;
};
export type State = Record<string, Memory>;
export const day = () => Date.now() / 86400000;
export function update(
  m: Memory | undefined,
  event: "open" | "known" | "new",
  now = day(),
): Memory {
  const prev = m ?? {
    mastery: 0,
    confidence: 0,
    encounters: 0,
    last_day: now,
    half_life: 14,
  };
  return event === "open"
    ? { ...prev, opened: now, encounters: prev.encounters + 1 }
    : {
        ...prev,
        mastery: event === "known" ? 0.95 : 0,
        confidence: 0.8,
        last_day: now,
      };
}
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
