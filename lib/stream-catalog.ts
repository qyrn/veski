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

export type SubtitleKind = "manual" | "auto" | "translated";

export interface SubtitleOption {
  subtitlePath: string;
  languageCode: string;
  kind: SubtitleKind;
}

export interface Chapter {
  start: number;
  title: string;
}

export interface Storyboard {
  tileWidth: number;
  tileHeight: number;
  rows: number;
  columns: number;
  framesPerSecond: number;
  sheetUrls: string[];
}

export interface LiveCatalog {
  kind: "live";
  title: string;
  thumbnailUrl: string | null;
  manifestUrl: string;
}

export interface StreamCatalog {
  kind: "video";
  title: string;
  thumbnailUrl: string | null;
  videoOptions: VideoStreamOption[];
  audio: AudioStreamOption;
  hlsManifestUrl: string | null;
  dashAvailableAtMs: number | null;
  subtitles: SubtitleOption[];
  chapters: Chapter[];
  storyboard: Storyboard | null;
}

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function isYoutubeVideoId(candidate: string): boolean {
  return YOUTUBE_VIDEO_ID_PATTERN.test(candidate);
}
