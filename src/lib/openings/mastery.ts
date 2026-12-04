/**
 * Opening mastery (SPEC §7.8): the share of the current rank's player positions that are memorised,
 * each weighted by how often it is reached (product of the opponent's move frequencies on the way).
 * A position is memorised when its card is in Review with a stability of 7 days or more.
 */
import { RANK_KEYS } from "@/config/rank-keys";
import { isMemorised, openingCardId } from "@/lib/srs/fsrs";
import type { SrsCard } from "@/lib/storage/types";
import { fenKey, type OpeningNode, type OpeningTree } from "./types";

/** A position where the player is to move: its key, weight, and the rank index where it appears. */
export type MasteryPosition = { k: string; w: number; r: number };

/** Built on the server from the tree, sent to the pages (small: no moves). */
export function masteryPositions(tree: OpeningTree): MasteryPosition[] {
  const out = new Map<string, MasteryPosition>();
  const walk = (nodes: OpeningNode[], fen: string, reach: number) => {
    for (const n of nodes) {
      if (n.side === "user") {
        const k = fenKey(fen);
        if (!out.has(k)) out.set(k, { k, w: Number(reach.toPrecision(4)), r: RANK_KEYS.indexOf(n.tier) });
        walk(n.children, n.fen, reach);
      } else walk(n.children, n.fen, reach * (n.freq ?? 1));
    }
  };
  walk(tree.children, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 1);
  return [...out.values()];
}

/** Mastery 0–1 of one opening at a rank (positions of that rank and below). */
export function masteryOf(positions: MasteryPosition[], cards: SrsCard[], openingId: string, rank: number): number {
  const byId = new Map(cards.map((c) => [c.id, c]));
  let total = 0;
  let known = 0;
  for (const p of positions) {
    if (p.r > rank) continue;
    total += p.w;
    if (isMemorised(byId.get(openingCardId(openingId, `${p.k} 0 1`)))) known += p.w;
  }
  return total ? known / total : 0;
}
