import { describe, expect, it } from "vitest";
import { parseDesktopVariables } from "./desktop-environment.ts";

describe("parseDesktopVariables", () => {
  it("keeps only the variables yt-dlp reads to pick a keyring", () => {
    const output = [
      "HOME=/home/someone",
      "XDG_CURRENT_DESKTOP=KDE",
      "KDE_SESSION_VERSION=6",
      "DESKTOP_SESSION=/usr/share/wayland-sessions/plasma.desktop",
      "PATH=/usr/bin",
      "",
    ].join("\n");
    expect(parseDesktopVariables(output)).toEqual({
      XDG_CURRENT_DESKTOP: "KDE",
      KDE_SESSION_VERSION: "6",
      DESKTOP_SESSION: "/usr/share/wayland-sessions/plasma.desktop",
    });
  });

  it("returns nothing when no desktop session is running", () => {
    expect(parseDesktopVariables("HOME=/home/someone\nPATH=/usr/bin\n")).toEqual({});
  });
});
