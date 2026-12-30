import { readLocal, storeLocal } from "./evidence.ts";
import type { Example } from "./recognition.ts";
import type { Concept } from "./knowledge.ts";

export async function visualMemory(
  db: IDBDatabase,
  fail: (e: unknown) => void,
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
  enabled.checked = localStorage["sora.remember"] === "on";
  function sync() {
    enabled.parentElement!.hidden = !photos.checked;
    status.hidden = !active();
    status.textContent =
      rows.length +
      " saved · Confirm a match or remember a Gallery photo. Examples stay on this device.";
    clear.hidden = !rows.length;
    worker?.postMessage({ examples: active() ? rows : [] });
  }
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
  const remove = (uid: string) =>
    rows.some((e) => e.uid === uid)
      ? save(rows.filter((e) => e.uid !== uid))
      : Promise.resolve();
  enabled.onchange = () => {
    localStorage["sora.remember"] = enabled.checked ? "on" : "off";
    generation++;
    sync();
  };
  photos.addEventListener("change", () => {
    generation++;
    sync();
  });
  clear.onclick = () => {
    if (
      confirm(
        "Clear visual examples? Your Gallery and learning history will stay.",
      )
    )
      save([]).catch(fail);
  };
  function remember(uid: string, vector: Float32Array) {
    if (!active() || vector.length !== 768 || !vector.every(Number.isFinite))
      return;
    return save([...rows.filter((e) => e.uid !== uid), { uid, vector }]);
  }
  function controls(r: Concept, img: HTMLImageElement, panel: HTMLElement) {
    if (!active()) return;
    const btn = document.createElement("button");
    const known = () => rows.some((e) => e.uid === r.uid);
    const label = () => {
      btn.textContent = known()
        ? "Forget visual example"
        : "Remember this photo";
    };
    label();
    btn.onclick = async () => {
      if (!worker || !active()) return;
      btn.disabled = true;
      const stamp = generation;
      try {
        if (known()) await remove(r.uid);
        else {
          if (
            !confirm(
              "Confirm this photo shows " +
                r.name +
                " and use it for recognition on this device?",
            )
          )
            return;
          const frame = await createImageBitmap(img);
          const request = ++counter;
          const vector = await new Promise<Float32Array>((resolve, reject) => {
            pending.set(request, { resolve, reject });
            worker!.postMessage({ frame, request }, [frame]);
          });
          if (stamp === generation && btn.isConnected)
            await remember(r.uid, vector);
        }
        label();
      } catch (e) {
        fail(e);
        btn.textContent = "Couldn’t update · Retry";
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
    controls,
    remove,
    remember,
    active,
  };
}
