import { describe, expect, it } from "vitest";
import { classifyResolveFailure, isBotCheck } from "./failure-kind.ts";

function ytDlpError(stderr: string): Error {
  return Object.assign(new Error("Command failed: yt-dlp"), { stderr });
}

describe("classifyResolveFailure", () => {
  it.each([
    ["ERROR: [youtube] abc: Private video. Sign in if you've been granted access", "unavailable"],
    [
      "ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate",
      "unavailable",
    ],
    ["ERROR: [youtube] abc: Sign in to confirm you’re not a bot.", "blocked"],
    ["ERROR: [youtube] abc: Requested format is not available", "extractor"],
  ])("reads %s as %s", (stderr, kind) => {
    expect(classifyResolveFailure(ytDlpError(stderr))).toBe(kind);
  });

  it("spots the bot check only", () => {
    expect(isBotCheck(ytDlpError("Sign in to confirm you're not a bot"))).toBe(true);
    expect(isBotCheck(ytDlpError("Sign in to confirm your age"))).toBe(false);
  });
});
