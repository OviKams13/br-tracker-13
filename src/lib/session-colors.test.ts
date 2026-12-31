import { describe, expect, it } from "vitest";
import {
  firstUnusedColor,
  GREY,
  PICKER_COLORS,
  sessionColor,
} from "./session-colors";

describe("session colours", () => {
  it("offers 9 colours in the order of the picker, never grey", () => {
    expect(PICKER_COLORS.map((c) => sessionColor(c).name)).toEqual([
      "Red",
      "Orange",
      "Yellow",
      "Green",
      "Blue",
      "Purple",
      "Pink",
      "Turquoise",
      "White",
    ]);
    expect(PICKER_COLORS).not.toContain(GREY);
  });

  it("preselects the first unused number", () => {
    expect(firstUnusedColor([])).toBe(0);
    expect(firstUnusedColor([0, 1, 3])).toBe(2);
    expect(firstUnusedColor([1, 1, 1])).toBe(0);
  });

  it("starts again from the first one when all 9 are used", () => {
    expect(firstUnusedColor([0, 1, 2, 3, 4, 5, 6, 7, 8])).toBe(0);
  });
});
