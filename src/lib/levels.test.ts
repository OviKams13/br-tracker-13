import { describe, expect, it } from "vitest";
import { level } from "./levels";

describe("level", () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7])("%i of 7 is level %i", (done) => {
    expect(level(done, 7)).toBe(done);
  });

  it.each([
    [1, 1, 7],
    [4, 5, 6],
    [9, 10, 6],
    [10, 10, 7],
    [1, 10, 1],
  ])("%i of %i is level %i", (done, total, expected) => {
    expect(level(done, total)).toBe(expected);
  });

  it("is empty outside a phase", () => {
    expect(level(0, 0)).toBe(0);
  });
});
