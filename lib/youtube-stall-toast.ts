const CHECK_INTERVAL_MS = 500;
const TOAST_SELECTOR = "tp-yt-paper-toast, yt-notification-action-renderer";
const STALL_MESSAGE_PATTERN =
  /ne se lance pas|ne démarre pas|ne se charge pas|se bloque|not playing|isn.t playing|interruptions|stuck/i;

function updateToasts(hideStalls: boolean): void {
  for (const toast of document.querySelectorAll<HTMLElement>(TOAST_SELECTOR)) {
    const isStallToast = STALL_MESSAGE_PATTERN.test(toast.textContent ?? "");
    if (hideStalls && isStallToast) {
      toast.style.display = "none";
      toast.dataset.veskiHidden = "true";
    } else if (toast.dataset.veskiHidden !== undefined) {
      toast.style.removeProperty("display");
      delete toast.dataset.veskiHidden;
    }
  }
}

export function hideStallToastsWhileActive(signal: AbortSignal): void {
  const timer = window.setInterval(() => updateToasts(true), CHECK_INTERVAL_MS);
  signal.addEventListener("abort", () => {
    window.clearInterval(timer);
    updateToasts(false);
  });
}
