export const BRIDGE_COMMAND_EVENT = "veski:bridge-command";
export const BRIDGE_REPORT_EVENT = "veski:bridge-report";

export type BridgeCommand =
  | {
      action: "shadow";
      videoId: string;
      time: number;
      paused: boolean;
      rate: number;
      followTime: boolean;
    }
  | { action: "release"; resumePlayback: boolean }
  | { action: "reset" };

export type BridgeReport =
  | { type: "resume-point"; time: number }
  | { type: "skip"; from: number; to: number };

function parse(detail: unknown): Record<string, unknown> | null {
  if (typeof detail !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(detail);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export function readBridgeCommand(detail: unknown): BridgeCommand | null {
  const data = parse(detail);
  if (data === null) return null;
  if (
    data.action === "shadow" &&
    typeof data.videoId === "string" &&
    isFiniteNumber(data.time) &&
    typeof data.paused === "boolean" &&
    isFiniteNumber(data.rate) &&
    typeof data.followTime === "boolean"
  ) {
    return {
      action: "shadow",
      videoId: data.videoId,
      time: data.time,
      paused: data.paused,
      rate: data.rate,
      followTime: data.followTime,
    };
  }
  if (data.action === "reset") return { action: "reset" };
  if (data.action === "release" && typeof data.resumePlayback === "boolean") {
    return { action: "release", resumePlayback: data.resumePlayback };
  }
  return null;
}

export function readBridgeReport(detail: unknown): BridgeReport | null {
  const data = parse(detail);
  if (data === null) return null;
  if (data.type === "resume-point" && isFiniteNumber(data.time)) {
    return { type: "resume-point", time: data.time };
  }
  if (data.type === "skip" && isFiniteNumber(data.from) && isFiniteNumber(data.to)) {
    return { type: "skip", from: data.from, to: data.to };
  }
  return null;
}

export function sendBridgeCommand(command: BridgeCommand): void {
  document.dispatchEvent(
    new CustomEvent(BRIDGE_COMMAND_EVENT, { detail: JSON.stringify(command) }),
  );
}
