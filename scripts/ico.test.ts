import { describe, expect, it } from "vitest";
import { ico } from "./ico";

describe("ico", () => {
  it("lists each image with its size and position", () => {
    const file = ico([
      { size: 16, png: Buffer.from("aa") },
      { size: 32, png: Buffer.from("bbb") },
    ]);
    expect(file.readUInt16LE(2)).toBe(1);
    expect(file.readUInt16LE(4)).toBe(2);
    const images = [0, 1].map((i) => {
      const entry = 6 + 16 * i;
      const offset = file.readUInt32LE(entry + 12);
      const length = file.readUInt32LE(entry + 8);
      return [
        file.readUInt8(entry),
        file.subarray(offset, offset + length).toString(),
      ];
    });
    expect(images).toEqual([
      [16, "aa"],
      [32, "bbb"],
    ]);
  });
});
