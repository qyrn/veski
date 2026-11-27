import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const started: string[] = [];
const finishers = new Map<string, () => void>();

vi.mock("./youtube-resolver.ts", () => ({
  isResolvedOrPending: (videoId: string) => started.includes(videoId),
  resolveVideo: (videoId: string) => {
    started.push(videoId);
    return new Promise<void>((resolve) => finishers.set(videoId, resolve));
  },
}));

const videoId = (index: number): string => `video${String(index).padStart(6, "0")}`;

async function finish(id: string): Promise<void> {
  finishers.get(id)?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("prefetchVideo", () => {
  beforeEach(() => {
    vi.resetModules();
    started.length = 0;
    finishers.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs two at a time, newest first, and skips duplicates", async () => {
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (const index of [1, 2, 3, 4, 4]) prefetchVideo(videoId(index));
    expect(started).toEqual([videoId(1), videoId(2)]);
    await finish(videoId(1));
    expect(started).toEqual([videoId(1), videoId(2), videoId(4)]);
  });

  it("forgets the oldest requests past eight queued", async () => {
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (let index = 1; index <= 12; index += 1) prefetchVideo(videoId(index));
    for (let round = 0; round < 10; round += 1) {
      const running = started.filter((id) => finishers.has(id));
      for (const id of running) await finish(id);
    }
    expect(started).not.toContain(videoId(3));
    expect(started).not.toContain(videoId(4));
    expect(started).toContain(videoId(5));
    expect(started).toHaveLength(10);
  });

  it("starts at most fifteen prefetches per minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (let index = 1; index <= 20; index += 1) {
      prefetchVideo(videoId(index));
      for (const id of started) await finish(id);
    }
    expect(started).toHaveLength(15);
    vi.setSystemTime(Date.now() + 61_000);
    prefetchVideo(videoId(21));
    expect(started).toContain(videoId(21));
  });
});
