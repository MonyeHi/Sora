import { t } from "./locale.ts";
export function confirmations(show: (dialog: HTMLDialogElement) => void) {
  const modal = document.querySelector<HTMLDialogElement>("#confirmation")!;
  const submit = modal.querySelector<HTMLButtonElement>("#accept")!;
  return (action: string, message: string, danger = true) => {
    if (modal.open) return Promise.resolve(false);
    modal.querySelector("h2")!.textContent = t(action);
    modal.querySelector("p")!.textContent = t(message);
    submit.textContent = t(action);
    submit.classList.toggle("danger", danger);
    modal.returnValue = "";
    return new Promise<boolean>((resolve) => {
      modal.onclose = () => resolve(modal.returnValue === "accept");
      show(modal);
    });
  };
}
export type Ask = ReturnType<typeof confirmations>;
