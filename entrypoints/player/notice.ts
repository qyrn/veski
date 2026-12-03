import { requireElement } from "./dom.ts";

const NOTICE_DURATION_MS = 1000;

export function mountNotice(): (text: string) => void {
  const notice = requireElement("notice", HTMLElement);
  let hideTimer: number | undefined;
  return (text) => {
    notice.textContent = text;
    notice.hidden = false;
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      notice.hidden = true;
    }, NOTICE_DURATION_MS);
  };
}
