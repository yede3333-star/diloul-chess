import { fenKey } from "@/lib/openings/types";
import type { SrsCard } from "@/lib/storage/types";

/** Opening cards due at `now`, by opening id. `now = 0` (prerendering) means none. */
export function dueByOpening(cards: SrsCard[], now: number): Map<string, SrsCard[]> {
  const out = new Map<string, SrsCard[]>();
  if (!now) return out;
  for (const c of cards) {
    if (c.kind !== "opening" || !c.ref.startsWith("opening:") || Date.parse(c.due) > now) continue;
    const id = c.ref.slice("opening:".length);
    out.set(id, [...(out.get(id) ?? []), c]);
  }
  return out;
}

export const dueKeys = (cards: SrsCard[]) => new Set(cards.map((c) => fenKey(c.fen)));
