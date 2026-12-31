import type { Concept } from "./knowledge.ts";
import { asset, studyPack } from "./pack.ts";
import { t } from "./locale.ts";
type Pack = { index: Record<string, [number, number]>; audio: ArrayBuffer };
const packs = new Map<string, Promise<Pack>>();
function load(name: string) {
  let task = packs.get(name);
  if (!task) {
    task = Promise.all(
      [".json", ".bin"].map(async (suffix) => {
        const res = await fetch(asset(name + suffix));
        if (!res.ok) throw Error("Missing voice");
        return res;
      }),
    )
      .then(async ([index, audio]) => ({
        index: await index.json(),
        audio: await audio.arrayBuffer(),
      }))
      .catch((e) => {
        packs.delete(name);
        throw e;
      });
    packs.set(name, task);
  }
  return task;
}
export function pronunciation(onPlay: (r: Concept) => void) {
  const speed = document.querySelector<HTMLSelectElement>("#speed")!;
  speed.value = localStorage["sora.speed"] || "1";
  speed.onchange = () => {
    localStorage["sora.speed"] = speed.value;
  };
  let ctx: AudioContext | undefined,
    serial = 0;
  const playing = new Set<AudioBufferSourceNode>();
  function stop() {
    serial++;
    for (const node of playing) node.stop();
    playing.clear();
    window.speechSynthesis?.cancel();
  }
  async function play(
    text: string,
    status: HTMLElement,
    word?: Concept,
    parts?: string[],
    slow = false,
  ) {
    stop();
    const id = serial;
    status.textContent = "";
    if (!text) return;
    const rate = slow ? 0.5 : Number(speed.value);
    try {
      ctx ??= new AudioContext();
      const context = ctx;
      await context.resume();
      const buffers = await Promise.all(
        (parts ?? [text]).map(async (token) => {
          const { index, audio } = await load(
            parts && token !== word?.reading
              ? studyPack.sentences
              : studyPack.words,
          );
          const [start, len] = index[token];
          return context.decodeAudioData(audio.slice(start, start + len));
        }),
      );
      if (id !== serial) return;
      let at = context.currentTime;
      for (const buffer of buffers) {
        const node = context.createBufferSource();
        node.buffer = buffer;
        node.playbackRate.value = rate;
        node.connect(context.destination);
        playing.add(node);
        node.onended = () => playing.delete(node);
        // Remove encoder padding between clips in reusable sentence patterns.
        let first = 0,
          last = buffer.length;
        if (buffers.length > 1) {
          const samples = buffer.getChannelData(0);
          while (first < last && Math.abs(samples[first]) < 0.005) first++;
          while (last > first && Math.abs(samples[last - 1]) < 0.005) last--;
          first = Math.max(0, first - Math.round(buffer.sampleRate * 0.018));
          last = Math.min(
            buffer.length,
            last + Math.round(buffer.sampleRate * 0.035),
          );
        }
        const duration = (last - first) / buffer.sampleRate;
        node.start(at, first / buffer.sampleRate, duration);
        at += duration / rate;
      }
      if (word) onPlay(word);
    } catch {
      if (id !== serial) return;
      const voices = window.speechSynthesis
        ?.getVoices()
        .filter((v) => v.localService && /^ja([-_]|$)/i.test(v.lang));
      const voice = voices?.find((v) => v.default) ?? voices?.[0];
      const error = () => {
        if (id === serial)
          status.textContent = t("Audio unavailable. Reopen Sora online.");
      };
      if (!voice) return error();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "ja-JP";
      u.voice = voice;
      u.rate = rate;
      u.onstart = () => {
        if (word && id === serial) onPlay(word);
      };
      u.onerror = error;
      speechSynthesis.speak(u);
    }
  }
  document.querySelector<HTMLButtonElement>("#previewVoice")!.onclick = () =>
    play("メガネ", document.querySelector("#voiceInfo")!);
  return { play, stop };
}

export function speakOnPress(
  button: HTMLButtonElement,
  say: (slow: boolean) => void,
) {
  let timer = 0,
    consume = false;
  const cancel = () => {
    clearTimeout(timer);
    button.classList.remove("slow");
  };
  button.oncontextmenu = (e) => e.preventDefault();
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    cancel();
    consume = false;
    button.setPointerCapture(e.pointerId);
    timer = window.setTimeout(() => {
      if (!button.isConnected || !button.closest("dialog[open]")) return;
      consume = true;
      button.classList.add("slow");
      say(true);
    }, 450);
  };
  button.onpointerup = cancel;
  button.onpointercancel = cancel;
  button.onlostpointercapture = cancel;
  button.onclick = (e) => {
    if (!consume || !e.detail) say(e.shiftKey);
    consume = false;
  };
}
