import { describe, expect, it } from "vitest";
import type { BridgeReport } from "./bridge-protocol.ts";
import { createShadowController, type YoutubePlayerApi } from "./youtube-shadow.ts";

function fakePlayer(start: { time: number; state: number; muted: boolean }) {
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

function setup(start: { time: number; state: number; muted: boolean }, adShowing = false) {
  const { player, calls } = fakePlayer(start);
  const reports: BridgeReport[] = [];
  let now = 0;
  const controller = createShadowController({
    findPlayer: () => player,
    isAdShowing: () => adShowing,
    report: (report) => reports.push(report),
    now: () => now,
  });
  const shadow = (time: number, paused = false, rate = 1) =>
    controller.handle({ action: "shadow", time, paused, rate, followTime: true });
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

  it("stops waiting for a resume point after a few seconds", () => {
    const { reports, shadow, advance, calls } = setup({ time: 0, state: -1, muted: true });
    shadow(0);
    advance(7000);
    shadow(20);
    expect(reports).toEqual([]);
    shadow(20);
    expect(calls).toContain("seek 20");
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
