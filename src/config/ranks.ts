import type { Area } from "@/lib/storage/types";

/**
 * Rank goals (SPEC §5.3): to leave a rank, reach every goal of it. One place to tune them.
 * `RANK_GOALS[area][r]` = the goals to go from rank r to rank r + 1 (no entry for "master").
 *
 * - mastery: `count` openings played with `side` mastered to at least `pct` % (SPEC §7.8: share of the
 *   current rank's positions, weighted by how often they are played, that are memorised).
 * - puzzlesSolved / puzzleRating: puzzles area (phase 2).
 * - endgameSections: every endgame section of the current rank (phase 3).
 */
export type Goal =
  | { kind: "mastery"; side: "white" | "black"; count: number; pct: number }
  | { kind: "puzzlesSolved"; count: number }
  | { kind: "puzzleRating"; rating: number }
  | { kind: "endgameSections" };

export const RANK_GOALS: Record<Area, Goal[][]> = {
  openings: [
    // start → novice
    [
      { kind: "mastery", side: "white", count: 1, pct: 30 },
      { kind: "mastery", side: "black", count: 1, pct: 30 },
    ],
    // novice → amateur
    [
      { kind: "mastery", side: "white", count: 1, pct: 50 },
      { kind: "mastery", side: "black", count: 2, pct: 40 },
    ],
    // amateur → trainee
    [
      { kind: "mastery", side: "white", count: 2, pct: 60 },
      { kind: "mastery", side: "black", count: 2, pct: 60 },
    ],
    // trainee → skilled
    [
      { kind: "mastery", side: "white", count: 2, pct: 70 },
      { kind: "mastery", side: "black", count: 3, pct: 70 },
    ],
    // skilled → expert
    [
      { kind: "mastery", side: "white", count: 3, pct: 80 },
      { kind: "mastery", side: "black", count: 3, pct: 80 },
    ],
    // expert → master
    [
      { kind: "mastery", side: "white", count: 3, pct: 90 },
      { kind: "mastery", side: "black", count: 4, pct: 90 },
    ],
  ],
  puzzles: [
    [{ kind: "puzzlesSolved", count: 5 }],
    [{ kind: "puzzleRating", rating: 800 }, { kind: "puzzlesSolved", count: 30 }],
    [{ kind: "puzzleRating", rating: 1000 }, { kind: "puzzlesSolved", count: 100 }],
    [{ kind: "puzzleRating", rating: 1200 }, { kind: "puzzlesSolved", count: 250 }],
    [{ kind: "puzzleRating", rating: 1400 }, { kind: "puzzlesSolved", count: 500 }],
    [{ kind: "puzzleRating", rating: 1700 }, { kind: "puzzlesSolved", count: 800 }],
  ],
  endgames: [[{ kind: "endgameSections" }], [{ kind: "endgameSections" }], [{ kind: "endgameSections" }], [{ kind: "endgameSections" }], [{ kind: "endgameSections" }], [{ kind: "endgameSections" }]],
};
