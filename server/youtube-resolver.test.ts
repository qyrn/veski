import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const VIDEO_ID = "video000001";
const LAST_ATTEMPT_DELAY_MS = 5000;

const fetchVideoJson = vi.fn();
const fetchVideoJsonWithoutAccount = vi.fn();
const wait = vi.fn();

vi.mock("node:timers/promises", () => ({ setTimeout: wait }));
vi.mock("./yt-dlp-runner.ts", () => ({ fetchVideoJson, fetchVideoJsonWithoutAccount }));
vi.mock("./youtube-formats.ts", () => ({ parseVideoInfo: (videoJson: unknown) => videoJson }));

const botCheck = (): Error => new Error("Sign in to confirm you’re not a bot");
const liveInfo = () => ({ kind: "live", expiresAtMs: Date.now() + 60 * 60 * 1000 });

describe("last attempt after a refused Chrome session", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("tries an opened video once more without account, then caches it", async () => {
    const info = liveInfo();
    fetchVideoJson.mockRejectedValue(botCheck());
    fetchVideoJsonWithoutAccount.mockResolvedValue(info);
    const { resolveCatalogInfo, resolveVideo } = await import("./youtube-resolver.ts");
    await expect(resolveCatalogInfo(VIDEO_ID)).resolves.toEqual({ info, streamsSigned: true });
    expect(wait).toHaveBeenCalledExactlyOnceWith(LAST_ATTEMPT_DELAY_MS);
    await expect(resolveVideo(VIDEO_ID)).resolves.toEqual(info);
    expect(fetchVideoJsonWithoutAccount).toHaveBeenCalledTimes(1);
  });

  it("shares the last attempt between two requests for the same video", async () => {
    fetchVideoJson.mockRejectedValue(botCheck());
    fetchVideoJsonWithoutAccount.mockResolvedValue(liveInfo());
    const { resolveCatalogInfo } = await import("./youtube-resolver.ts");
    await Promise.all([resolveCatalogInfo(VIDEO_ID), resolveCatalogInfo(VIDEO_ID)]);
    expect(fetchVideoJsonWithoutAccount).toHaveBeenCalledTimes(1);
  });

  it("gives up when the last attempt is refused too", async () => {
    fetchVideoJson.mockRejectedValue(botCheck());
    fetchVideoJsonWithoutAccount.mockRejectedValue(botCheck());
    const { resolveCatalogInfo } = await import("./youtube-resolver.ts");
    await expect(resolveCatalogInfo(VIDEO_ID)).rejects.toThrow("not a bot");
    expect(fetchVideoJsonWithoutAccount).toHaveBeenCalledTimes(1);
  });

  it("skips the last attempt for a prefetch and for any other failure", async () => {
    const { resolveCatalogInfo, resolveVideo } = await import("./youtube-resolver.ts");
    fetchVideoJson.mockRejectedValue(botCheck());
    await expect(resolveVideo(VIDEO_ID)).rejects.toThrow("not a bot");
    fetchVideoJson.mockRejectedValue(new Error("Private video"));
    await expect(resolveCatalogInfo(VIDEO_ID)).rejects.toThrow("Private video");
    expect(fetchVideoJsonWithoutAccount).not.toHaveBeenCalled();
  });
});
