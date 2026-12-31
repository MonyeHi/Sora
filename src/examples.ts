import type { Ask } from "./confirm.ts";
import { t } from "./locale.ts";
import { readLocal, storeLocal } from "./evidence.ts";
import type { Example } from "./recognition.ts";
import type { Concept } from "./knowledge.ts";

export async function visualMemory(
  db: IDBDatabase,
  fail: (e: unknown) => void,
  ask: Ask,
) {
  const key = "visual-examples:siglip2-w8a8-v1";
  const enabled = document.querySelector<HTMLInputElement>("#remember")!;
  const photos = document.querySelector<HTMLInputElement>("#photos")!;
  const clear = document.querySelector<HTMLButtonElement>("#forgetExamples")!;
  const status = document.querySelector<HTMLElement>("#memoryStatus")!;
  let rows = (await readLocal<Example[]>(db, key)) ?? [];
  let worker: Worker | undefined;
  let generation = 0;
  let counter = 0;
  const pending = new Map<
    number,
    { resolve: (v: Float32Array) => void; reject: (e: unknown) => void }
  >();
  const active = () => enabled.checked && photos.checked;
  enabled.checked = localStorage["sora.remember"] !== "off";
  function sync() {
    enabled.parentElement!.hidden = !photos.checked;
    status.hidden = !active();
    status.textContent = t(
      "{0} saved · New photos are remembered on this device. About 3 KB per word.",
      rows.length,
    );
    clear.hidden = !rows.length;
    worker?.postMessage({ examples: active() ? rows : [] });
  }
  window.addEventListener("sora-language", sync);
  async function save(next: Example[]) {
    const prev = rows;
    rows = next;
    generation++;
    try {
      await storeLocal(db, key, rows);
    } catch (e) {
      if (rows === next) rows = prev;
      throw e;
    } finally {
      sync();
    }
  }
  const removed = new Set<string>();
  const remove = (uid: string) => {
    // Invalidate any older Gallery photo still being encoded.
    removed.add(uid);
    generation++;
    return rows.some((e) => e.uid === uid)
      ? save(rows.filter((e) => e.uid !== uid))
      : Promise.resolve();
  };
  enabled.onchange = () => {
    localStorage["sora.remember"] = enabled.checked ? "on" : "off";
    generation++;
    sync();
  };
  photos.addEventListener("change", () => {
    generation++;
    sync();
  });
  clear.onclick = async () => {
    if (
      await ask(
        "Clear visual examples",
        t(
          "Clear visual examples? Your Gallery and learning history will stay.",
        ),
      )
    ) {
      localStorage["sora.indexed"] = "done";
      save([]).catch(fail);
    }
  };
  function remember(uid: string, vector: Float32Array) {
    if (!active() || vector.length !== 768 || !vector.every(Number.isFinite))
      return;
    if (rows.find((e) => e.uid === uid)?.vector === vector) return;
    return save([...rows.filter((e) => e.uid !== uid), { uid, vector }]);
  }
  async function encode(
    uid: string,
    img: HTMLImageElement,
    valid: () => boolean,
  ) {
    if (!worker || !active()) return;
    const stamp = generation;
    const frame = await createImageBitmap(img);
    const request = ++counter;
    const vector = await new Promise<Float32Array>((resolve, reject) => {
      pending.set(request, { resolve, reject });
      worker!.postMessage({ frame, request }, [frame]);
    });
    if (stamp === generation && valid()) await remember(uid, vector);
  }
  function controls(r: Concept, img: HTMLImageElement, panel: HTMLElement) {
    if (!active()) return;
    const btn = document.createElement("button");
    const known = () => rows.some((e) => e.uid === r.uid);
    const label = () => {
      btn.textContent = known()
        ? t("Forget visual example")
        : t("Remember this photo");
    };
    label();
    btn.onclick = async () => {
      if (!worker || !active()) return;
      btn.disabled = true;
      try {
        if (known()) await remove(r.uid);
        else {
          if (
            !(await ask(
              "Remember this photo",
              t(
                "Confirm this photo shows {0} and use it for recognition on this device?",
                r.name,
              ),
              false,
            ))
          )
            return;
          await encode(r.uid, img, () => btn.isConnected);
        }
        label();
      } catch (e) {
        fail(e);
        btn.textContent = t("Couldn’t update · Retry");
      } finally {
        btn.disabled = false;
      }
    };
    panel.append(btn);
  }
  function receive(data: {
    request: number;
    vector: Float32Array;
    error?: string;
  }) {
    const p = pending.get(data.request);
    pending.delete(data.request);
    if (data.error) p?.reject(data.error);
    else p?.resolve(data.vector);
  }
  return {
    attach(w: Worker) {
      worker = w;
      sync();
    },
    receive,
    skipImport: (uid: string) =>
      removed.has(uid) || rows.some((e) => e.uid === uid),
    encode,
    controls,
    remove,
    remember,
    active,
  };
}
