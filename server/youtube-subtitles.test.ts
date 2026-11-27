import { describe, expect, it } from "vitest";
import { parseSubtitleTracks } from "./youtube-subtitles.ts";

const formats = (language: string) => [
  { ext: "json3", url: `https://www.youtube.com/api/timedtext?lang=${language}&fmt=json3` },
  { ext: "vtt", url: `https://www.youtube.com/api/timedtext?lang=${language}&fmt=vtt` },
];

describe("parseSubtitleTracks", () => {
  it("lists manual tracks, the original automatic captions and a French translation", () => {
    const tracks = parseSubtitleTracks({
      subtitles: { en: formats("en"), de: formats("de"), live_chat: formats("chat") },
      automatic_captions: { "en-orig": formats("en-orig"), fr: formats("fr"), es: formats("es") },
    });
    expect(tracks.map((track) => track.trackId)).toEqual([
      "manual:en",
      "manual:de",
      "auto:en",
      "translated:fr",
    ]);
    expect(tracks[0]?.url).toContain("fmt=vtt");
  });

  it("skips the translation when French subtitles already exist or the video is French", () => {
    const withManualFrench = parseSubtitleTracks({
      subtitles: { fr: formats("fr") },
      automatic_captions: { "en-orig": formats("en-orig"), fr: formats("fr") },
    });
    expect(withManualFrench.map((track) => track.trackId)).toEqual(["manual:fr", "auto:en"]);

    const frenchVideo = parseSubtitleTracks({
      automatic_captions: { "fr-orig": formats("fr-orig"), fr: formats("fr") },
    });
    expect(frenchVideo.map((track) => track.trackId)).toEqual(["auto:fr"]);
  });

  it("returns nothing for a video without captions", () => {
    expect(parseSubtitleTracks({ title: "silent" })).toEqual([]);
  });
});
