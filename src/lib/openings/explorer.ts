import type { OnboardingLevel } from "@/lib/storage/types";

/** One move from the Lichess opening explorer, at the player's level. */
export type ExplorerMove = { san: string; uci: string; games: number; white: number; draws: number; black: number };
export type ExplorerResult = { total: number; moves: ExplorerMove[] };

/** Explorer rating buckets for a player's level (SPEC §7.4: games of players around their strength). */
export function ratingsFor(level: OnboardingLevel | undefined): number[] {
  switch (level) {
    case "none":
    case "rules":
      return [400, 1000];
    case "r800":
      return [800, 1000, 1200];
    case "r1600":
      return [1600, 1800, 2000];
    default:
      return [1200, 1400, 1600];
  }
}

/** Asks our server (which holds the Lichess token) for the explorer moves of a position. Null if unavailable. */
export async function fetchExplorer(fen: string, ratings: number[], signal?: AbortSignal): Promise<ExplorerResult | null> {
  try {
    const res = await fetch(`/api/explorer?fen=${encodeURIComponent(fen)}&ratings=${ratings.join(",")}`, { signal });
    if (!res.ok) return null;
    return (await res.json()) as ExplorerResult;
  } catch {
    return null;
  }
}

/** About the player's playing strength, for the computer opponent (Elo-like). */
export function strengthFor(level: OnboardingLevel | undefined): number {
  return { none: 600, rules: 700, r800: 900, r1200: 1250, r1600: 1600 }[level ?? "r1200"] ?? 1250;
}
