import { describe, expect, it } from "vitest";
import { computeStreak } from "@/lib/storage/streak";

describe("computeStreak (SPEC §12.4, §17.5)", () => {
  it("counts consecutive days ending today", () => {
    expect(computeStreak({ "2026-11-25": 1, "2026-11-26": 2, "2026-11-27": 1 }, "2026-11-27")).toEqual({ days: 3, doneToday: true, frozen: [] });
  });
  it("is still alive from yesterday when today is not done yet", () => {
    expect(computeStreak({ "2026-11-25": 1, "2026-11-26": 1 }, "2026-11-27")).toEqual({ days: 2, doneToday: false, frozen: [] });
  });
  it("covers one missed day per week (freeze); a frozen day does not count", () => {
    // Fri 27 Nov 2026: played 24 and 26, missed 25 → the freeze of that week covers it.
    expect(computeStreak({ "2026-11-24": 1, "2026-11-26": 1 }, "2026-11-27")).toEqual({ days: 2, doneToday: false, frozen: ["2026-11-25"] });
  });
  it("breaks on a second miss in the same week", () => {
    expect(computeStreak({ "2026-11-23": 1, "2026-11-25": 1, "2026-11-27": 1 }, "2026-11-27")).toEqual({ days: 2, doneToday: true, frozen: ["2026-11-26"] });
  });
  it("uses one freeze in each week", () => {
    // Missed Sat 21 (week of 16 Nov) and Wed 25 (week of 23 Nov).
    const a = { "2026-11-20": 1, "2026-11-22": 1, "2026-11-23": 1, "2026-11-24": 1, "2026-11-26": 1 };
    expect(computeStreak(a, "2026-11-26")).toEqual({ days: 5, doneToday: true, frozen: ["2026-11-25", "2026-11-21"] });
  });
  it("breaks on two missed days in a row, and never starts with a freeze", () => {
    expect(computeStreak({ "2026-11-23": 1 }, "2026-11-27")).toEqual({ days: 0, doneToday: false, frozen: [] });
    expect(computeStreak({}, "2026-11-27")).toEqual({ days: 0, doneToday: false, frozen: [] });
  });
  it("can be computed without freeze", () => {
    expect(computeStreak({ "2026-11-24": 1, "2026-11-26": 1 }, "2026-11-27", { freeze: false })).toEqual({ days: 1, doneToday: false, frozen: [] });
  });
  it("crosses month boundaries", () => {
    expect(computeStreak({ "2026-11-30": 1, "2026-12-01": 1 }, "2026-12-01")).toEqual({ days: 2, doneToday: true, frozen: [] });
  });
});
