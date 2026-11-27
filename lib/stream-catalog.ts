export interface VideoStreamOption {
  streamPath: string;
  mimeType: string;
  codec: string;
  width: number;
  height: number;
  frameRate: number;
  bitrate: number;
}

export interface AudioStreamOption {
  streamPath: string;
  mimeType: string;
  codec: string;
}

export interface StreamCatalog {
  title: string;
  thumbnailUrl: string | null;
  videoOptions: VideoStreamOption[];
  audio: AudioStreamOption;
}

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function isYoutubeVideoId(candidate: string): boolean {
  return YOUTUBE_VIDEO_ID_PATTERN.test(candidate);
}
