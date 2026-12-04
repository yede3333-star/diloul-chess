/**
 * Progress toward the next rank (SPEC §5.3): each goal of the current rank, from 0 to 1.
 * Pure: the pages pass what they know (opening masteries, puzzle stats).
 */
import { RANK_GOALS, type Goal } from "@/config/ranks";
import type { Area, PuzzleStats } from "@/lib/storage/types";

export type RankContext = {
  /** Built openings with the player's mastery (0–1) at the current rank. */
  openings: { side: "white" | "black"; mastery: number }[];
  puzzles: PuzzleStats | null;
};

export type GoalState = { goal: Goal; value: number; done: boolean; count: number; target: number };

export function goalState(goal: Goal, ctx: RankContext): GoalState {
  switch (goal.kind) {
    case "mastery": {
      const best = ctx.openings
        .filter((o) => o.side === goal.side)
        .map((o) => o.mastery * 100)
        .sort((a, b) => b - a)
        .slice(0, goal.count);
      const count = best.filter((m) => m >= goal.pct).length;
      const value = best.reduce((sum, m) => sum + Math.min(1, m / goal.pct), 0) / goal.count;
      return { goal, value, done: count >= goal.count, count, target: goal.count };
    }
    case "puzzlesSolved": {
      const solved = ctx.puzzles?.solved ?? 0;
      return { goal, value: Math.min(1, solved / goal.count), done: solved >= goal.count, count: Math.min(solved, goal.count), target: goal.count };
    }
    case "puzzleRating": {
      const rating = ctx.puzzles?.rating ?? 0;
      return { goal, value: Math.min(1, rating / goal.rating), done: rating >= goal.rating, count: Math.round(rating), target: goal.rating };
    }
    case "endgameSections":
      return { goal, value: 0, done: false, count: 0, target: 1 };
  }
}

export function rankProgress(area: Area, rank: number, ctx: RankContext): { goals: GoalState[]; progress: number; done: boolean; last: boolean } {
  const goals = (RANK_GOALS[area][rank] ?? []).map((g) => goalState(g, ctx));
  const last = rank >= RANK_GOALS[area].length;
  const progress = goals.length ? goals.reduce((s, g) => s + g.value, 0) / goals.length : 1;
  return { goals, progress, done: !last && goals.length > 0 && goals.every((g) => g.done), last };
}
