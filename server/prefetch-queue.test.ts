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

let botCheckRecent = false;

vi.mock("./bot-check-window.ts", () => ({ botCheckIsRecent: () => botCheckRecent }));

const videoId = (index: number): string => `video${String(index).padStart(6, "0")}`;

async function finish(id: string): Promise<void> {
  finishers.get(id)?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function finishAllRunning(): Promise<void> {
  for (const id of [...started]) await finish(id);
}

describe("prefetchVideo", () => {
  beforeEach(() => {
    vi.resetModules();
    started.length = 0;
    finishers.clear();
    botCheckRecent = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs two intent prefetches at a time, newest first, without duplicates", async () => {
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (const index of [1, 2, 3, 4, 4]) prefetchVideo(videoId(index), "intent");
    expect(started).toEqual([videoId(1), videoId(2)]);
    await finish(videoId(1));
    expect(started).toEqual([videoId(1), videoId(2), videoId(4)]);
  });

  it("runs visible thumbnails top first, and only when nothing more urgent waits", async () => {
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (const index of [1, 2, 3]) prefetchVideo(videoId(index), "visible");
    expect(started).toEqual([videoId(1), videoId(2)]);
    prefetchVideo(videoId(4), "intent");
    prefetchVideo(videoId(5), "intent");
    await finish(videoId(1));
    expect(started).toEqual([videoId(1), videoId(2), videoId(5)]);
    await finish(videoId(2));
    expect(started).toEqual([videoId(1), videoId(2), videoId(5), videoId(4)]);
  });

  it("moves a visible thumbnail up when it gets hovered", async () => {
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    prefetchVideo(videoId(1), "intent");
    prefetchVideo(videoId(2), "intent");
    prefetchVideo(videoId(3), "visible");
    prefetchVideo(videoId(3), "intent");
    await finish(videoId(1));
    expect(started).toContain(videoId(3));
  });

  it("forgets the oldest requests past eight queued", async () => {
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (let index = 1; index <= 12; index += 1) prefetchVideo(videoId(index), "intent");
    for (let round = 0; round < 10; round += 1) await finishAllRunning();
    expect(started).not.toContain(videoId(3));
    expect(started).not.toContain(videoId(4));
    expect(started).toHaveLength(10);
  });

  it("drops waiting prefetches after a bot check and resumes once it is over", async () => {
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (const index of [1, 2, 3]) prefetchVideo(videoId(index), "visible");
    botCheckRecent = true;
    await finishAllRunning();
    prefetchVideo(videoId(4), "intent");
    expect(started).toEqual([videoId(1), videoId(2)]);
    botCheckRecent = false;
    prefetchVideo(videoId(5), "intent");
    expect(started).toEqual([videoId(1), videoId(2), videoId(5)]);
  });

  it("starts at most ten prefetches per minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { prefetchVideo } = await import("./prefetch-queue.ts");
    for (let index = 1; index <= 40; index += 1) {
      prefetchVideo(videoId(index), "intent");
      await finishAllRunning();
    }
    expect(started).toHaveLength(10);
    vi.setSystemTime(Date.now() + 61_000);
    prefetchVideo(videoId(41), "intent");
    expect(started).toContain(videoId(41));
  });
});
