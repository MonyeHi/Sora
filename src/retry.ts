import { t } from "./locale.ts";
let pending: AbortController | undefined;
let email = "";
let available = false;
let generation = 0;
const marker = "yobina.signedIn";
const root = "/api/account/";
const node = (id: string) => document.getElementById(id)!;
export const signedIn = () => !!email && available && navigator.onLine;
let account:
  | {
      id: string;
      verifiedUntil: number;
      pro: boolean;
      portal: boolean;
      ongoing: boolean;
      billing: boolean;
      test: boolean;
      until?: number;
      status?: string;
      hasPassword: boolean;
    }
  | undefined;
const input = (id: string) => node(id) as HTMLInputElement;
const verify = () =>
  location.assign(
    location.hostname.endsWith(".pages.dev")
      ? "https://yobina.quest/api/yobina/login"
      : "/api/yobina/login",
  );
function drawAccount() {
  node("guestAuth").hidden = !!email;
  node("memberAuth").hidden = !email;
  if (!account || !email) return;
  const fresh = account.verifiedUntil > Date.now();
  input("userEmail").value = email;
  node("passwordSet").hidden = node("removeAccount").hidden = !fresh;
  node("verify").hidden = node("verifyHint").hidden = fresh;
  if (!fresh && sessionStorage["yobina.verifying"] === "1") {
    node("verifyHint").textContent = t(
      "If no code arrives, sign out first, then choose Email code.",
    );
  }
  const last = localStorage["yobina.synced." + account.id];
  node("lastSync").textContent = last
    ? t("Last sync · {0}", new Date(+last).toLocaleString())
    : "";
  node("checkout").hidden = !account.billing || account.ongoing;
  node("portal").hidden = !account.billing || !account.portal;
  node("refreshPlan").hidden = !account.billing;
  node("planStatus").textContent =
    (account.test ? t("Test mode") + " · " : "") +
    t(
      !account.billing
        ? "Billing is not available yet."
        : account.pro
          ? account.status === "scheduled_cancel"
            ? "Pro ends {0}"
            : "Pro active through {0}"
          : account.ongoing
            ? "Check payment in Creem."
            : "Renews monthly until canceled in Creem.",
      new Date(account.until ?? 0).toLocaleDateString(),
    );
}
async function post(op: string, body: unknown = {}) {
  const response = await fetch(root + op, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    if (response.status === 401 && op !== "login") reset();
    throw Error(String(response.status));
  }
  return response.json();
}
function message(key: string) {
  const out = node("authNotice");
  out.textContent = t(key);
  out.scrollIntoView({ block: "nearest" });
}
let busy = false;
async function runAction(op: string, fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  node("authNotice").textContent = "";
  node("cloudSettings").setAttribute("inert", "");
  try {
    await fn();
  } catch (e) {
    const status = (e as Error).message;
    message(
      status === "429"
        ? "Too many attempts. Try again later."
        : status === "401" && op === "login"
          ? "Check your email and password."
          : status === "409" && op === "delete"
            ? "Finish checkout or end your subscription first."
            : status === "409"
              ? "Account changed. Refresh and try again."
              : status === "413"
                ? "History exceeds the cloud size limit."
                : status === "403"
                  ? "Verify your email again."
                  : "Could not complete the request. Try again.",
    );
  } finally {
    busy = false;
    node("cloudSettings").removeAttribute("inert");
  }
}
function leave() {
  sessionStorage.removeItem("yobina.verifying");
  reset();
  location.assign("/cdn-cgi/access/logout");
}
export function connectAccount(
  ask: import("./confirm.ts").Ask,
  sync: ReturnType<typeof import("./sync.ts").syncHistory>,
) {
  node("syncHistory").onclick = () =>
    void runAction("sync", async () => {
      const owner = account!.id;
      if (
        !(await ask(
          "Sync now",
          t(
            "Merge all learning history on this device with {0}? The merged history stays here after sign-out.",
            email,
          ),
          false,
        ))
      )
        return;
      await sync(owner, (body) => post("sync", body));
      localStorage["yobina.synced." + owner] = String(Date.now());
      drawAccount();
      message("History synced.");
    });
  node("removeAccount").onclick = () =>
    void runAction("delete", async () => {
      const owner = account!.id;
      if (
        !(await ask(
          "Delete account",
          "Permanently delete your account and cloud history? Local records will remain.",
        ))
      )
        return;
      await post("delete", { owner });
      localStorage.removeItem("yobina.synced." + owner);
      leave();
    });
}
function actions() {
  node("accountButton").onclick = () =>
    email
      ? void runAction("logout", async () => {
          await post("logout");
          leave();
        })
      : verify();
  node("forgot").onclick = verify;
  node("prefs").addEventListener("pageclose", () => {
    for (const id of ["newPass", "repeatPass", "loginPass"])
      input(id).value = "";
    node("authNotice").textContent = "";
  });
  node("verify").onclick = () => {
    sessionStorage["yobina.verifying"] = "1";
    verify();
  };
  node("passwordLogin").onsubmit = (e) => {
    e.preventDefault();
    void runAction("login", async () => {
      const password = input("loginPass").value;
      input("loginPass").value = "";
      await post("login", { email: input("loginEmail").value, password });
      localStorage.setItem(marker, "1");
      await check();
    });
  };
  node("passwordSet").onsubmit = (e) => {
    e.preventDefault();
    void runAction("password", async () => {
      const password = input("newPass").value;
      if (password !== input("repeatPass").value)
        return message("Passwords do not match.");
      await post("password", { owner: account!.id, password });
      leave();
    });
  };
  node("revoke").onclick = () =>
    void runAction("revoke", async () => {
      await post("revoke", { owner: account!.id });
      leave();
    });
  node("refreshPlan").onclick = () => void check();
  for (const op of ["checkout", "portal"])
    node(op).onclick = () =>
      void runAction(op, async () => {
        const data = await post(op, { owner: account!.id });
        location.assign(data.url);
      });
}

function paint() {
  drawAccount();
  node("cloud").hidden = !signedIn();
  node("accountButton").textContent = t(email ? "Sign out" : "Email code");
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
  account = undefined;
  for (const id of [
    "newPass",
    "repeatPass",
    "loginPass",
    "loginEmail",
    "userEmail",
  ])
    input(id).value = "";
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
    if (account?.id !== data.id) {
      input("newPass").value = input("repeatPass").value = "";
    }
    account = data;
    email = data.email;
    if (data.verifiedUntil > Date.now())
      (node("security") as HTMLDetailsElement).open = true;
    available = data.available === true;
  } catch {
    if (id === generation) available = false;
  }
  paint();
}
export function settings() {
  if (location.hash === "#account") localStorage.setItem(marker, "1");
  actions();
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
