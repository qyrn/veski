export interface AudioTrackDescription {
  name: string;
  youtubeTags: string | undefined;
}

const ORIGINAL_MARK = "original";

function decodedTags(youtubeTags: string | undefined): string {
  if (youtubeTags === undefined) return "";
  try {
    return atob(youtubeTags);
  } catch {
    return "";
  }
}

export function pickOriginalAudioTrack(tracks: readonly AudioTrackDescription[]): number {
  const byTags = tracks.findIndex((track) =>
    decodedTags(track.youtubeTags).includes(ORIGINAL_MARK),
  );
  if (byTags !== -1) return byTags;
  return tracks.findIndex((track) => track.name.toLowerCase().includes(ORIGINAL_MARK));
}
