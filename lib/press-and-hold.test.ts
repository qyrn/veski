import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPressAndHold, HOLD_DELAY_MS } from "./press-and-hold.ts";

function recorder() {
  const calls: string[] = [];
  const control = createPressAndHold({
    onTap: () => calls.push("tap"),
    onHoldStart: () => calls.push("hold-start"),
    onHoldEnd: () => calls.push("hold-end"),
  });
  return { calls, control };
}

describe("press and hold", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("taps on a short press", () => {
    const { calls, control } = recorder();
    control.press();
    vi.advanceTimersByTime(HOLD_DELAY_MS - 1);
    control.release();
    expect(calls).toEqual(["tap"]);
  });

  it("holds on a long press and ends on release, without a tap", () => {
    const { calls, control } = recorder();
    control.press();
    vi.advanceTimersByTime(HOLD_DELAY_MS);
    control.release();
    expect(calls).toEqual(["hold-start", "hold-end"]);
  });

  it("ignores key repeats while held", () => {
    const { calls, control } = recorder();
    control.press();
    vi.advanceTimersByTime(HOLD_DELAY_MS / 2);
    control.press();
    vi.advanceTimersByTime(HOLD_DELAY_MS / 2);
    control.press();
    control.release();
    expect(calls).toEqual(["hold-start", "hold-end"]);
  });

  it("cancels a short press without tapping, and ends a hold", () => {
    const short = recorder();
    short.control.press();
    short.control.cancel();
    vi.advanceTimersByTime(HOLD_DELAY_MS);
    expect(short.calls).toEqual([]);

    const long = recorder();
    long.control.press();
    vi.advanceTimersByTime(HOLD_DELAY_MS);
    long.control.cancel();
    expect(long.calls).toEqual(["hold-start", "hold-end"]);
  });

  it("ignores a release without a press", () => {
    const { calls, control } = recorder();
    control.release();
    expect(calls).toEqual([]);
  });
});
