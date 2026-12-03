import { describe, expect, it } from "vitest";
import {
  CAPTION_BACKGROUND_OPACITIES,
  cycledValue,
  DEFAULT_CAPTION_STYLE,
  parseCaptionStyle,
  steppedFontScale,
} from "./caption-style.ts";

describe("caption style", () => {
  it("keeps font sizes within YouTube's steps", () => {
    expect(steppedFontScale(1, 1)).toBe(1.5);
    expect(steppedFontScale(4, 1)).toBe(4);
    expect(steppedFontScale(0.5, -1)).toBe(0.5);
  });

  it("cycles opacities and wraps around", () => {
    expect(cycledValue(0.75, CAPTION_BACKGROUND_OPACITIES)).toBe(1);
    expect(cycledValue(1, CAPTION_BACKGROUND_OPACITIES)).toBe(0);
  });

  it("falls back to defaults on unknown values", () => {
    expect(parseCaptionStyle('{"fontScale":9,"textOpacity":0.5}')).toEqual({
      ...DEFAULT_CAPTION_STYLE,
      textOpacity: 0.5,
    });
    expect(parseCaptionStyle("not json")).toEqual(DEFAULT_CAPTION_STYLE);
  });
});
