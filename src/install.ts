// Chromium provides a one-use native prompt. Safari and other browsers
// expose installation only through their own menus.
type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
export function installApp(
  button: HTMLButtonElement,
  guide: HTMLDialogElement,
) {
  let pending: InstallPrompt | undefined;
  let ready = false;
  const standalone = matchMedia("(display-mode: standalone)");
  let installed = !!(navigator as Navigator & { standalone?: boolean })
    .standalone;
  const update = () => {
    button.hidden = !ready || installed || standalone.matches;
  };
  standalone.addEventListener("change", update);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pending = event as InstallPrompt;
    update();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    pending = undefined;
    guide.close();
    update();
  });
  return {
    ready() {
      ready = true;
      update();
    },
    connect(show: (dialog: HTMLDialogElement) => void) {
      button.onclick = async () => {
        const request = pending;
        if (!request) return show(guide);
        pending = undefined;
        try {
          await request.prompt();
          if ((await request.userChoice).outcome === "accepted")
            button.hidden = true;
        } catch {
          show(guide);
        }
      };
    },
  };
}
