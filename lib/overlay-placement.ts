const PLACEMENT_CHECK_INTERVAL_MS = 250;
const MIN_Z_INDEX = 2000;

interface Placement {
  top: number;
  left: number;
  width: number;
  height: number;
  radius: string;
  zIndex: number;
}

function samePlacement(first: Placement | null, second: Placement | null): boolean {
  return (
    first !== null &&
    second !== null &&
    first.top === second.top &&
    first.left === second.left &&
    first.width === second.width &&
    first.height === second.height &&
    first.radius === second.radius &&
    first.zIndex === second.zIndex
  );
}

function zIndexAbove(target: HTMLElement): number {
  let highest = MIN_Z_INDEX - 1;
  for (let node: HTMLElement | null = target; node !== null; node = node.parentElement) {
    const zIndex = Number.parseInt(getComputedStyle(node).zIndex, 10);
    if (Number.isFinite(zIndex)) highest = Math.max(highest, zIndex);
  }
  return highest + 1;
}

function measure(target: HTMLElement | null): Placement | null {
  if (target === null) return null;
  const bounds = target.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return null;
  const roundedContainer = target.closest<HTMLElement>("#ytd-player") ?? target;
  return {
    top: Math.round(bounds.top + window.scrollY),
    left: Math.round(bounds.left + window.scrollX),
    width: Math.round(bounds.width),
    height: Math.round(bounds.height),
    radius: getComputedStyle(roundedContainer).borderRadius,
    zIndex: zIndexAbove(target),
  };
}

export function pinFrameOver(
  frame: HTMLIFrameElement,
  findTarget: () => HTMLElement | null,
  signal: AbortSignal,
): void {
  let applied: Placement | null = null;
  let observedTarget: HTMLElement | null = null;

  const place = (): void => {
    const target = findTarget();
    if (target !== observedTarget) {
      resizeObserver.disconnect();
      if (target !== null) resizeObserver.observe(target);
      observedTarget = target;
    }
    const placement = measure(target);
    if (samePlacement(placement, applied)) return;
    applied = placement;
    if (placement === null) {
      frame.style.visibility = "hidden";
      return;
    }
    Object.assign(frame.style, {
      visibility: "visible",
      top: `${placement.top}px`,
      left: `${placement.left}px`,
      width: `${placement.width}px`,
      height: `${placement.height}px`,
      borderRadius: placement.radius,
      zIndex: String(placement.zIndex),
    });
  };

  const resizeObserver = new ResizeObserver(place);
  const timer = window.setInterval(place, PLACEMENT_CHECK_INTERVAL_MS);
  window.addEventListener("resize", place);
  document.addEventListener("scroll", place, { capture: true, passive: true });
  document.addEventListener("yt-navigate-finish", place);
  signal.addEventListener("abort", () => {
    resizeObserver.disconnect();
    window.clearInterval(timer);
    window.removeEventListener("resize", place);
    document.removeEventListener("scroll", place, { capture: true });
    document.removeEventListener("yt-navigate-finish", place);
  });
  place();
}
