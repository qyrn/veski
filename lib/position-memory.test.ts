import { describe, expect, it } from "vitest";
import { readSavedPosition, savePosition } from "./position-memory.ts";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("position memory", () => {
  it("gives back where a video was paused", () => {
    const storage = memoryStorage();
    savePosition(storage, "aqz-KE-bpKQ", 271.5, 634, 1);
    expect(readSavedPosition(storage, "aqz-KE-bpKQ")).toBe(271.5);
    expect(readSavedPosition(storage, "dQw4w9WgXcQ")).toBeNull();
  });

  it("restarts from the beginning a video watched to the end or barely started", () => {
    const storage = memoryStorage();
    savePosition(storage, "aqz-KE-bpKQ", 271.5, 634, 1);
    savePosition(storage, "aqz-KE-bpKQ", 630, 634, 2);
    expect(readSavedPosition(storage, "aqz-KE-bpKQ")).toBe(0);
    savePosition(storage, "aqz-KE-bpKQ", 271.5, 634, 3);
    savePosition(storage, "aqz-KE-bpKQ", 2, 634, 4);
    expect(readSavedPosition(storage, "aqz-KE-bpKQ")).toBe(0);
  });

  it("keeps only the most recent videos", () => {
    const storage = memoryStorage();
    for (let index = 0; index < 205; index += 1) {
      savePosition(storage, `video${index}`, 60, 600, index);
    }
    expect(readSavedPosition(storage, "video0")).toBeNull();
    expect(readSavedPosition(storage, "video204")).toBe(60);
  });

  it("keeps the saved position while the duration is still unknown", () => {
    const storage = memoryStorage();
    savePosition(storage, "aqz-KE-bpKQ", 271.5, 634, 1);
    savePosition(storage, "aqz-KE-bpKQ", 0, Number.NaN, 2);
    expect(readSavedPosition(storage, "aqz-KE-bpKQ")).toBe(271.5);
  });

  it("ignores a corrupted save", () => {
    const storage = memoryStorage();
    storage.setItem("veski:positions", "{not json");
    expect(readSavedPosition(storage, "aqz-KE-bpKQ")).toBeNull();
  });
});
