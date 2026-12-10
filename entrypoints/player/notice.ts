import { requireElement } from "./dom.ts";

const NOTICE_DURATION_MS = 1000;

export interface Notice {
  flash(text: string): void;
  pin(text: string): void;
  unpin(): void;
}

export function mountNotice(): Notice {
  const notice = requireElement("notice", HTMLElement);
  let hideTimer: number | undefined;
  let pinned = false;
  const show = (text: string): void => {
    notice.textContent = text;
    notice.hidden = false;
    window.clearTimeout(hideTimer);
  };
  return {
    flash(text) {
      if (pinned) return;
      show(text);
      hideTimer = window.setTimeout(() => {
        notice.hidden = true;
      }, NOTICE_DURATION_MS);
    },
    pin(text) {
      pinned = true;
      show(text);
    },
    unpin() {
      pinned = false;
      notice.hidden = true;
    },
  };
}
