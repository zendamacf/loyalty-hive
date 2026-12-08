import { describe, expect, it } from "bun:test";

import { axisTicks, formatPercent } from "./charts";

describe("[Unit] charts", () => {
  it("makes whole-number ticks with a round step that reach the max", () => {
    expect(axisTicks(31)).toEqual([0, 10, 20, 30, 40]);
    expect(axisTicks(79)).toEqual([0, 20, 40, 60, 80]);
    expect(axisTicks(1200)).toEqual([0, 500, 1000, 1500]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(0)).toEqual([0, 1]);
  });

  it("formats a percent, or a dash when the whole is zero", () => {
    expect(formatPercent(1000, 1284)).toBe("78%");
    expect(formatPercent(0, 0)).toBe("—");
  });
});
