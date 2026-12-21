import type { FailureKind } from "./playback-failure.ts";

const TOAST_DURATION_MS = 9000;

const FAILURE_MESSAGES: Readonly<Record<FailureKind, string>> = {
  unavailable:
    "Impossible de lire cette vidéo de mon côté (privée, réservée aux adultes ou supprimée), du coup YouTube reprend la main.",
  blocked:
    "YouTube me bloque un peu en ce moment, désolé. Attends quelques minutes puis recharge la page, et si ça dure, vérifie que t'es connecté à YouTube dans Chrome et que KWallet est ouvert.",
  extractor:
    "yt-dlp a pas réussi à lire cette vidéo, c'est souvent qu'il a besoin d'une mise à jour : lance « sudo pacman -Syu » puis recharge la page.",
  "server-down":
    "Le serveur local répond pas. Relance-le avec « systemctl --user restart veski », puis recharge la page.",
  playback: "La lecture a planté de mon côté, YouTube prend le relais pour cette vidéo.",
};

const TOAST_STYLE = `
  :host { all: initial; }
  .toast {
    position: fixed;
    left: 24px;
    bottom: 24px;
    z-index: 2100;
    max-width: 440px;
    padding: 14px 16px;
    border-radius: 8px;
    border-left: 4px solid #ffb020;
    background: #212121;
    color: #fff;
    font: 14px/1.45 "Roboto", "Noto Sans", system-ui, sans-serif;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    cursor: pointer;
  }
  .name { font-weight: 600; margin-right: 6px; color: #ffb020; }
`;

let currentToast: HTMLElement | null = null;

export function showFallbackToast(kind: FailureKind): void {
  currentToast?.remove();
  const host = document.createElement("div");
  host.dataset.veskiToast = kind;
  const shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = TOAST_STYLE;
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = "Veski";
  toast.append(name, FAILURE_MESSAGES[kind]);
  shadow.append(style, toast);
  document.body.append(host);
  currentToast = host;
  const dismiss = (): void => {
    host.remove();
    if (currentToast === host) currentToast = null;
  };
  toast.addEventListener("click", dismiss);
  window.setTimeout(dismiss, TOAST_DURATION_MS);
}
