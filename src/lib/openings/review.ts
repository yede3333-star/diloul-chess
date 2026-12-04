/**
 * A review session (SPEC §10): the due positions of one opening, never shown alone. Each is reached by
 * playing its line from the first move (the player makes every one of their moves, the opponent's play
 * by themselves). Due positions on the same line are reviewed in one go.
 * Pure: runs in the browser, where the due cards are.
 */
import { Chess } from "chess.js";
import type { LessonScript, LessonUnit, Ply } from "@/components/lesson/types";
import { repertoirePositions, softMoves } from "./lesson";
import { fenKey, type Bi, type OpeningNode, type OpeningTree } from "./types";

/** At most this many due positions in one session. */
export const REVIEW_MAX = 20;

/** First path (tree order, most played first) to each position where the player is to move. */
function pathsToUserMoves(tree: OpeningTree): Map<string, OpeningNode[]> {
  const map = new Map<string, OpeningNode[]>();
  const walk = (nodes: OpeningNode[], prefix: OpeningNode[], fen: string) => {
    for (const n of [...nodes].sort((a, b) => (b.freq ?? 0) - (a.freq ?? 0))) {
      const path = [...prefix, n];
      if (n.side === "user" && !map.has(fenKey(fen))) map.set(fenKey(fen), path);
      walk(n.children, path, n.fen);
    }
  };
  walk(tree.children, [], new Chess().fen());
  return map;
}

export function reviewScript(
  tree: OpeningTree,
  due: Set<string>,
  { title, hint, max = REVIEW_MAX }: { title: Bi; hint: (fen: string, san: string) => Bi; max?: number },
): { script: LessonScript; positions: Set<string> } | null {
  const paths = pathsToUserMoves(tree);
  const targets = [...due].map((k) => paths.get(k)).filter((p): p is OpeningNode[] => !!p);
  if (!targets.length) return null;

  // Keep the longest lines; a due position on the way of a longer line is reviewed inside it.
  const key = (p: OpeningNode[]) => p.map((n) => n.san).join(" ");
  const kept: OpeningNode[][] = [];
  for (const p of [...targets].sort((a, b) => b.length - a.length)) if (!kept.some((k) => `${key(k)} `.startsWith(`${key(p)} `))) kept.push(p);
  kept.sort((a, b) => key(a).localeCompare(key(b)));

  const repertoire = repertoirePositions(tree);
  const covered = new Set<string>();
  const units: LessonUnit[] = [];
  for (const path of kept) {
    if (covered.size >= max) break;
    const game = new Chess();
    const plies: Ply[] = path.map((node) => {
      const fen = game.fen();
      game.move(node.san);
      if (node.side === "opponent") return { san: node.san, side: "opponent" };
      if (due.has(fenKey(fen))) covered.add(fenKey(fen));
      return { san: node.san, side: "user", hint: hint(fen, node.san), soft: softMoves(fen, node, repertoire) };
    });
    units.push({ plies, learn: false, minPasses: 1, maxPasses: 1 });
  }
  return {
    script: { id: `${tree.id}:review`, kind: "review", title, orientation: tree.color, slides: [], units, count: covered.size },
    positions: covered,
  };
}
