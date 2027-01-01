import { t } from "./locale.ts";
let pending: AbortController | undefined;
let email = "";
let available = false;
let generation = 0;
const marker = "yobina.signedIn";
const root = "/api/yobina/";
const node = (id: string) => document.getElementById(id)!;
export const signedIn = () => !!email && available && navigator.onLine;
function paint() {
  node("cloud").hidden = !signedIn();
  node("accountButton").textContent = t(email ? "Sign out" : "Sign in");
  (node("accountButton") as HTMLButtonElement).disabled = !navigator.onLine;
  node("apiStatus").textContent = email || t("Guest");
  node("accountHint").textContent = t(
    !navigator.onLine
      ? "Offline · Local tools still work."
      : !email
        ? "Sign in for DeepSeek translation, pronunciation and photo text recognition. Scans stay on this device."
        : available
          ? "Hold a translation or Retry to use DeepSeek. Photos are sent only after confirmation."
          : "Cloud tools are currently unavailable.",
  );
}
function reset() {
  generation++;
  cancelCloud();
  email = "";
  available = false;
  localStorage.removeItem(marker);
  window.dispatchEvent(new Event("yobina-session"));
  paint();
}
async function check() {
  if (!navigator.onLine || !localStorage.getItem(marker)) return paint();
  const id = ++generation;
  try {
    const res = await fetch(root + "session", {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (id !== generation) return;
    if (res.type === "opaqueredirect" || [401, 403].includes(res.status))
      return reset();
    if (!res.ok) throw Error();
    const data = await res.json();
    if (id !== generation) return;
    if (data.authenticated !== true || typeof data.email !== "string")
      return reset();
    email = data.email;
    available = data.available === true;
  } catch {
    if (id === generation) available = false;
  }
  paint();
}
export function settings() {
  if (location.hash === "#account") localStorage.setItem(marker, "1");
  node("accountButton").onclick = () => {
    if (email) {
      reset();
      location.assign("/cdn-cgi/access/logout");
    } else
      location.assign(
        location.hostname.endsWith(".pages.dev")
          ? "https://yobina.quest" + root + "login"
          : root + "login",
      );
  };
  window.addEventListener("storage", (e) => {
    if (e.key === marker) e.newValue ? void check() : reset();
  });
  window.addEventListener("online", check);
  window.addEventListener("offline", paint);
  window.addEventListener("sora-language", paint);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) void check();
  });
  paint();
  void check();
}
export function cancelCloud() {
  pending?.abort();
  pending = undefined;
}
export async function cloudRequest(
  action: "ocr" | "reading" | "translate",
  body: unknown,
  signal: AbortSignal,
) {
  if (!signedIn() || signal.aborted) throw Error("401");
  const id = generation;
  const res = await fetch(root + action, {
    method: "POST",
    cache: "no-store",
    redirect: "manual",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (id !== generation) throw Error("401");
  if (res.type === "opaqueredirect" || [401, 403].includes(res.status)) {
    reset();
    throw Error("401");
  }
  if (!res.ok) throw Error(String(res.status));
  const data = await res.json();
  if (typeof data.text !== "string") throw Error();
  return data.text as string;
}
export function cloudError(error: unknown) {
  return t(
    error instanceof Error && ["401", "403"].includes(error.message)
      ? "Sign in again in Settings."
      : "Cloud retry failed. Please try again.",
  );
}
export async function translate(
  text: string,
  lang: string,
  target: HTMLElement,
  status: HTMLElement,
) {
  if (!signedIn() || !text) return;
  cancelCloud();
  const ctrl = (pending = new AbortController());
  const timer = setTimeout(() => ctrl.abort(), 30000);
  status.textContent = t("Translating…");
  try {
    const value = await cloudRequest("translate", { text, lang }, ctrl.signal);
    if (ctrl !== pending || !target.isConnected) return;
    target.lang = lang;
    target.textContent = value;
    target.hidden = false;
    status.textContent = "";
  } catch (e) {
    if (ctrl === pending || !signedIn()) status.textContent = cloudError(e);
  } finally {
    clearTimeout(timer);
    if (ctrl === pending) pending = undefined;
  }
}
// The initiating element determines which operation a hold retries.
// A consumed hold must never also trigger its short-tap action.
export function press(
  button: HTMLElement,
  tap: (slow: boolean) => void,
  hold: (target: Element) => void,
) {
  let timer = 0,
    x = 0,
    y = 0,
    consumed = false;
  const clear = () => {
    clearTimeout(timer);
    button.classList.remove("slow");
  };
  button.oncontextmenu = (e) => e.preventDefault();
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    clear();
    consumed = false;
    x = e.clientX;
    y = e.clientY;
    const target = e.target as Element;
    button.setPointerCapture(e.pointerId);
    timer = window.setTimeout(() => {
      if (
        !button.isConnected ||
        !button.getClientRects().length ||
        document.hidden
      )
        return;
      consumed = true;
      button.classList.add("slow");
      hold(target);
    }, 500);
  };
  button.onpointermove = (e) => {
    if (
      button.hasPointerCapture(e.pointerId) &&
      Math.hypot(e.clientX - x, e.clientY - y) > 10
    ) {
      clear();
      consumed = true;
    }
  };
  button.onpointercancel =
    button.onlostpointercapture =
    button.onpointerup =
      clear;
  button.onclick = (e) => {
    clear();
    if (!consumed || !e.detail) tap(e.shiftKey);
    consumed = false;
  };
}
