// jsdom may not implement modal dialogs; define only what is missing.
export function installDialog(): void {
  const prototype = window.HTMLDialogElement.prototype;
  if (typeof prototype.showModal !== "function")
    prototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
  if (typeof prototype.close !== "function")
    prototype.close = function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
}
