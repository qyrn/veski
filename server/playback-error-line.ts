const MAX_DETAIL_LENGTH = 300;

export function playbackErrorLine(videoId: string, detail: string): string {
  const printableDetail = detail.replace(/[^\x20-\x7e]+/g, " ").slice(0, MAX_DETAIL_LENGTH);
  return `playback error on ${videoId}: ${printableDetail}`;
}
