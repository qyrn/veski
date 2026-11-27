const DRIFT_CHECK_INTERVAL_MS = 250;
const HARD_RESYNC_THRESHOLD_SECONDS = 0.3;
const SOFT_RESYNC_THRESHOLD_SECONDS = 0.03;
const MAX_RATE_CORRECTION = 0.05;

export function syncAudioToVideo(
  video: HTMLVideoElement,
  audio: HTMLAudioElement,
): () => HTMLMediaElement {
  let videoPausedForAudio = false;
  let audioLeads = false;

  const audioShouldLeadWhileHidden = (): boolean =>
    document.visibilityState === "hidden" &&
    video.paused &&
    !video.ended &&
    !audio.paused &&
    !videoPausedForAudio;

  const handLeadBackToVideo = (): void => {
    if (!audioLeads) return;
    audioLeads = false;
    const audioWasPlaying = !audio.paused;
    video.currentTime = audio.currentTime;
    if (audioWasPlaying) video.play().catch(() => undefined);
  };

  const playAudioIfVideoRuns = (): void => {
    if (!video.paused && !video.ended) {
      audio.play().catch(() => video.pause());
    }
  };

  const snapAudioToVideo = (): void => {
    audio.currentTime = video.currentTime;
  };

  const snapAudioIfFarOff = (): void => {
    if (Math.abs(audio.currentTime - video.currentTime) > HARD_RESYNC_THRESHOLD_SECONDS) {
      snapAudioToVideo();
    }
  };

  const correctDrift = (): void => {
    if (video.paused || audio.paused || video.seeking) return;
    const drift = audio.currentTime - video.currentTime;
    if (Math.abs(drift) > HARD_RESYNC_THRESHOLD_SECONDS) {
      snapAudioToVideo();
      audio.playbackRate = video.playbackRate;
      return;
    }
    if (Math.abs(drift) < SOFT_RESYNC_THRESHOLD_SECONDS) {
      audio.playbackRate = video.playbackRate;
      return;
    }
    const correction = Math.max(-MAX_RATE_CORRECTION, Math.min(MAX_RATE_CORRECTION, -drift / 2));
    audio.playbackRate = video.playbackRate * (1 + correction);
  };

  const listeners: Array<[EventTarget, string, () => void]> = [
    [
      video,
      "play",
      () => {
        handLeadBackToVideo();
        playAudioIfVideoRuns();
      },
    ],
    [
      video,
      "playing",
      () => {
        snapAudioIfFarOff();
        playAudioIfVideoRuns();
      },
    ],
    [
      video,
      "pause",
      () => {
        if (videoPausedForAudio) return;
        if (audioShouldLeadWhileHidden()) {
          audioLeads = true;
          return;
        }
        audio.pause();
      },
    ],
    [video, "waiting", () => audio.pause()],
    [
      video,
      "seeking",
      () => {
        audio.pause();
        snapAudioToVideo();
      },
    ],
    [
      video,
      "ratechange",
      () => {
        audio.playbackRate = video.playbackRate;
      },
    ],
    [
      video,
      "volumechange",
      () => {
        audio.volume = video.volume;
        audio.muted = video.muted;
      },
    ],
    [video, "ended", () => audio.pause()],
    [
      audio,
      "waiting",
      () => {
        if (video.paused) return;
        videoPausedForAudio = true;
        video.pause();
      },
    ],
    [
      audio,
      "canplay",
      () => {
        if (!videoPausedForAudio) return;
        videoPausedForAudio = false;
        video.play().catch(() => undefined);
      },
    ],
    [
      document,
      "visibilitychange",
      () => {
        if (document.visibilityState === "visible") handLeadBackToVideo();
      },
    ],
  ];

  for (const [target, eventName, listener] of listeners) {
    target.addEventListener(eventName, listener);
  }
  window.setInterval(correctDrift, DRIFT_CHECK_INTERVAL_MS);
  return () => (audioLeads || audioShouldLeadWhileHidden() ? audio : video);
}
