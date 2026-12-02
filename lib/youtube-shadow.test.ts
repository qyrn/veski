import { describe, expect, it } from "vitest";
import type { BridgeReport } from "./bridge-protocol.ts";
import { createShadowController, type YoutubePlayerApi } from "./youtube-shadow.ts";

interface PlayerStart {
  time: number;
  state: number;
  muted: boolean;
  videoId?: string;
}

const WATCHED_VIDEO_ID = "9FNQgJmkGYE";

function fakePlayer(start: PlayerStart) {
  const calls: string[] = [];
  let time = start.time;
  let state = start.state;
  let muted = start.muted;
  let rate = 1;
  const player: YoutubePlayerApi = {
    mute: () => {
      muted = true;
      calls.push("mute");
    },
    unMute: () => {
      muted = false;
      calls.push("unMute");
    },
    isMuted: () => muted,
    playVideo: () => {
      state = 1;
      calls.push("play");
    },
    pauseVideo: () => {
      state = 2;
      calls.push("pause");
    },
    seekTo: (seconds) => {
      time = seconds;
      calls.push(`seek ${seconds}`);
    },
    getCurrentTime: () => time,
    getPlayerState: () => state,
    getVideoData: () => ({ video_id: start.videoId ?? WATCHED_VIDEO_ID }),
    getPlaybackRate: () => rate,
    setPlaybackRate: (value) => {
      rate = value;
      calls.push(`rate ${value}`);
    },
    setPlaybackQualityRange: (minimum) => {
      calls.push(`quality ${minimum}`);
    },
  };
  return { player, calls };
}

function setup(start: PlayerStart, adShowing = false) {
  const { player, calls } = fakePlayer(start);
  const reports: BridgeReport[] = [];
  let now = 0;
  const controller = createShadowController({
    findPlayer: () => player,
    isAdShowing: () => adShowing,
    withoutSavingQuality: (change) => change(),
    report: (report) => reports.push(report),
    now: () => now,
  });
  const shadow = (time: number, paused = false, rate = 1) =>
    controller.handle({
      action: "shadow",
      videoId: WATCHED_VIDEO_ID,
      time,
      paused,
      rate,
      followTime: true,
    });
  return { controller, calls, reports, shadow, advance: (ms: number) => (now += ms) };
}

describe("createShadowController", () => {
  it("mutes YouTube, drops it to the lowest quality and lets ads run", () => {
    const { calls, shadow } = setup({ time: 0, state: 2, muted: false }, true);
    shadow(42);
    expect(calls).toEqual(["mute", "quality tiny", "play"]);
  });

  it("reports where YouTube resumes, then follows Veski", () => {
    const { calls, reports, shadow } = setup({ time: 312, state: 1, muted: true });
    shadow(0);
    expect(reports).toEqual([{ type: "resume-point", time: 312 }]);
    calls.length = 0;
    shadow(312.5, false, 1.5);
    expect(calls).toEqual(["rate 1.5"]);
    shadow(400, true, 1.5);
    expect(calls.slice(-2)).toEqual(["pause", "seek 400"]);
  });

  it("ignores YouTube while it still plays the previous video", () => {
    const { calls, reports, shadow } = setup({
      time: 931,
      state: 1,
      muted: true,
      videoId: "nNZnbeiT79I",
    });
    shadow(0);
    shadow(0.5);
    expect(reports).toEqual([]);
    expect(calls).toEqual(["quality tiny"]);
  });

  it("stops waiting for a resume point after a few seconds", () => {
    const { reports, shadow, advance, calls } = setup({ time: 0, state: -1, muted: true });
    shadow(0);
    advance(7000);
    shadow(20);
    expect(reports).toEqual([]);
    shadow(20);
    expect(calls).toContain("seek 20");
  });

  it("reports a skip made on the YouTube video by another extension", () => {
    const { controller, reports, shadow } = setup({ time: 58, state: 1, muted: true });
    shadow(58);
    shadow(59);
    controller.noticeSeek(60, 95);
    expect(reports.filter((report) => report.type === "skip")).toEqual([
      { type: "skip", from: 60, to: 95 },
    ]);
  });

  it("ignores its own seeks, backward seeks and seeks far from Veski", () => {
    const { controller, reports, shadow } = setup({ time: 10, state: 1, muted: true });
    shadow(10);
    shadow(200);
    controller.noticeSeek(14, 200.2);
    controller.noticeSeek(200, 150);
    controller.noticeSeek(20, 120);
    expect(reports.filter((report) => report.type === "skip")).toEqual([]);
  });

  it("ignores seeks before Veski is followed and during ads", () => {
    const beforeSync = setup({ time: 0, state: -1, muted: true });
    beforeSync.controller.noticeSeek(0, 312);
    expect(beforeSync.reports).toEqual([]);

    const duringAd = setup({ time: 58, state: 1, muted: true }, true);
    duringAd.shadow(58);
    duringAd.controller.noticeSeek(58, 95);
    expect(duringAd.reports).toEqual([]);
  });

  it("gives the sound back only when it muted YouTube itself", () => {
    const mutedByVeski = setup({ time: 0, state: 1, muted: false });
    mutedByVeski.shadow(0);
    mutedByVeski.controller.handle({ action: "release", resumePlayback: true });
    expect(mutedByVeski.calls).toContain("unMute");

    const mutedByUser = setup({ time: 0, state: 1, muted: true });
    mutedByUser.shadow(0);
    mutedByUser.controller.handle({ action: "release", resumePlayback: false });
    expect(mutedByUser.calls).not.toContain("unMute");
    expect(mutedByUser.calls.at(-1)).toBe("pause");
  });
});
