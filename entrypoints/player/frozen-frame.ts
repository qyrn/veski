const POSITION_TOLERANCE_SECONDS = 0.5;

function hideOnceFrameReachesPosition(
  video: HTMLVideoElement,
  frozenFrame: HTMLCanvasElement,
): void {
  video.requestVideoFrameCallback((_now, frame) => {
    if (Math.abs(frame.mediaTime - video.currentTime) > POSITION_TOLERANCE_SECONDS) {
      hideOnceFrameReachesPosition(video, frozenFrame);
      return;
    }
    frozenFrame.hidden = true;
  });
}

export function swapSourceBehindFrozenFrame(
  video: HTMLVideoElement,
  frozenFrame: HTMLCanvasElement,
  swapSource: () => void,
): void {
  const context = frozenFrame.getContext("2d");
  if (context !== null && video.videoWidth > 0) {
    frozenFrame.width = video.videoWidth;
    frozenFrame.height = video.videoHeight;
    context.drawImage(video, 0, 0);
    frozenFrame.hidden = false;
  }
  swapSource();
  hideOnceFrameReachesPosition(video, frozenFrame);
}
