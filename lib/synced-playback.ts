const DRIFT_CHECK_INTERVAL_MS = 250;
const HARD_RESYNC_THRESHOLD_SECONDS = 0.3;
const SOFT_RESYNC_THRESHOLD_SECONDS = 0.03;
const MAX_RATE_CORRECTION = 0.05;
const HAVE_FUTURE_DATA = 3;
const FIRST_HEAD_START_SECONDS = 0.5;
const MAX_HEAD_START_SECONDS = 4;
const MAX_CATCH_UP_ATTEMPTS = 3;
const CATCH_UP_SEEK_TOLERANCE = 1;

interface CatchUp {
  target: number;
  attempt: number;
  holdTimer: number | undefined;
}

export interface SyncedPlayback {
  leadingElement(): HTMLMediaElement;
  playInHiddenTab(): void;
  pauseInHiddenTab(): void;
}

export function playbackWithoutSeparateAudio(video: HTMLVideoElement): SyncedPlayback {
  return {
    leadingElement: () => video,
    playInHiddenTab: () => {
      video.play().catch(() => undefined);
    },
    pauseInHiddenTab: () => video.pause(),
  };
}

export function syncAudioToVideo(video: HTMLVideoElement, audio: HTMLAudioElement): SyncedPlayback {
  audio.volume = video.volume;
  audio.muted = video.muted;
  audio.playbackRate = video.playbackRate;
  let videoPausedForAudio = false;
  let audioLeads = false;
  let catchUp: CatchUp | null = null;

  const audioShouldLeadWhileHidden = (): boolean =>
    document.visibilityState === "hidden" &&
    video.paused &&
    !video.ended &&
    !audio.paused &&
    !videoPausedForAudio;

  const cancelCatchUp = (): void => {
    if (catchUp === null) return;
    window.clearTimeout(catchUp.holdTimer);
    catchUp = null;
  };

  const seekVideoAheadOfAudio = (headStartSeconds: number, attempt: number): void => {
    const target = audio.currentTime + headStartSeconds * video.playbackRate;
    catchUp = { target, attempt, holdTimer: undefined };
    video.currentTime = target;
  };

  const handLeadBackToVideo = (): void => {
    if (!audioLeads || catchUp !== null) return;
    if (audio.paused) {
      audioLeads = false;
      video.currentTime = audio.currentTime;
      return;
    }
    audio.playbackRate = video.playbackRate;
    seekVideoAheadOfAudio(FIRST_HEAD_START_SECONDS, 1);
    video.play().catch(() => undefined);
  };

  const finishCatchUp = (): void => {
    cancelCatchUp();
    audioLeads = false;
  };

  const holdVideoUntilAudioArrives = (current: CatchUp, seconds: number): void => {
    current.holdTimer = window.setTimeout(
      () => {
        finishCatchUp();
        video.play().catch(() => undefined);
      },
      (seconds / video.playbackRate) * 1000,
    );
    video.pause();
  };

  const settleCatchUp = (): void => {
    if (catchUp === null || catchUp.holdTimer !== undefined) return;
    if (video.seeking || video.readyState < HAVE_FUTURE_DATA) return;
    const delay = audio.currentTime - video.currentTime;
    if (delay < -HARD_RESYNC_THRESHOLD_SECONDS) {
      holdVideoUntilAudioArrives(catchUp, -delay);
    } else if (delay > HARD_RESYNC_THRESHOLD_SECONDS && catchUp.attempt < MAX_CATCH_UP_ATTEMPTS) {
      seekVideoAheadOfAudio(
        Math.min(FIRST_HEAD_START_SECONDS + delay, MAX_HEAD_START_SECONDS),
        catchUp.attempt + 1,
      );
    } else {
      finishCatchUp();
      snapAudioIfFarOff();
    }
  };

  const isCatchUpSeek = (): boolean =>
    catchUp !== null && Math.abs(video.currentTime - catchUp.target) < CATCH_UP_SEEK_TOLERANCE;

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
    if (audioLeads || video.paused || audio.paused || video.seeking) return;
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
        if (catchUp === null) playAudioIfVideoRuns();
      },
    ],
    [video, "seeked", settleCatchUp],
    [video, "canplay", settleCatchUp],
    [
      video,
      "playing",
      () => {
        if (catchUp !== null) {
          settleCatchUp();
          return;
        }
        snapAudioIfFarOff();
        playAudioIfVideoRuns();
      },
    ],
    [
      video,
      "pause",
      () => {
        if (videoPausedForAudio || catchUp?.holdTimer !== undefined) return;
        cancelCatchUp();
        if (audioShouldLeadWhileHidden()) {
          audioLeads = true;
          return;
        }
        audioLeads = false;
        audio.pause();
      },
    ],
    [
      video,
      "waiting",
      () => {
        if (catchUp === null) audio.pause();
      },
    ],
    [video, "emptied", finishCatchUp],
    [
      video,
      "seeking",
      () => {
        if (isCatchUpSeek()) return;
        const videoWasHeld = catchUp?.holdTimer !== undefined;
        finishCatchUp();
        audio.pause();
        snapAudioToVideo();
        if (videoWasHeld) video.play().catch(() => undefined);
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
    [
      video,
      "ended",
      () => {
        finishCatchUp();
        audio.pause();
      },
    ],
    [
      audio,
      "waiting",
      () => {
        if (audioLeads || video.paused) return;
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

  return {
    leadingElement: () => (audioLeads || audioShouldLeadWhileHidden() ? audio : video),
    playInHiddenTab: () => {
      if (!video.paused || video.ended) {
        video.play().catch(() => undefined);
        return;
      }
      cancelCatchUp();
      videoPausedForAudio = false;
      if (!audioLeads) snapAudioIfFarOff();
      audioLeads = true;
      audio.playbackRate = video.playbackRate;
      audio.play().catch(() => undefined);
    },
    pauseInHiddenTab: () => {
      cancelCatchUp();
      videoPausedForAudio = false;
      video.pause();
      audio.pause();
    },
  };
}
