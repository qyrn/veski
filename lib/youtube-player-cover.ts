const COVER_ATTRIBUTE = "data-veski-cover";

const COVER_STYLE = `
html[${COVER_ATTRIBUTE}] .html5-video-player {
  background: #000 !important;
}
html[${COVER_ATTRIBUTE}] .html5-video-player > *,
html[${COVER_ATTRIBUTE}] #video-preview {
  opacity: 0 !important;
  pointer-events: none !important;
}
`;

export function installYoutubePlayerCover(): void {
  const style = document.createElement("style");
  style.textContent = COVER_STYLE;
  document.documentElement.append(style);
}

export function coverYoutubePlayer(covered: boolean): void {
  document.documentElement.toggleAttribute(COVER_ATTRIBUTE, covered);
}
