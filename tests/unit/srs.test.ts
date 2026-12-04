import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { masteryOf, masteryPositions } from "@/lib/openings/mastery";
import { reviewScript } from "@/lib/openings/review";
import { fenKey, type OpeningTree } from "@/lib/openings/types";
import { rankProgress } from "@/lib/ranks/progress";
import { AGAIN, cardsAfterSession, EASY, GOOD, gradeOf, HARD, isMemorised, lastRating, openingCardId, type Attempt } from "@/lib/srs/fsrs";
import type { SrsCard } from "@/lib/storage/types";

const tree = JSON.parse(readFileSync("data/openings/london.json", "utf8")) as OpeningTree;
const START = new Chess().fen();
const NOW = new Date("2026-12-01T10:00:00Z");
const DAY = 86_400_000;
const at = (moves: string[]) => {
  const g = new Chess();
  moves.forEach((m) => g.move(m));
  return g.fen();
};
const attempt = (fen: string, san: string, extra: Partial<Attempt> = {}): Attempt => ({ fen, san, taught: false, wrong: 0, hinted: false, ms: 5000, ...extra });

describe("grading (SPEC §10)", () => {
  it("maps an answer to Again / Hard / Good / Easy", () => {
    expect(gradeOf(attempt(START, "d4", { wrong: 1 }), undefined)).toBe(AGAIN);
    expect(gradeOf(attempt(START, "d4", { hinted: true }), undefined)).toBe(HARD);
    expect(gradeOf(attempt(START, "d4"), undefined)).toBe(GOOD);
    // Easy needs a quick answer and two successes in a row before.
    let cards: SrsCard[] = [];
    for (let i = 0; i < 2; i++) cards = cardsAfterSession([attempt(START, "d4")], cards, "london", new Date(NOW.getTime() + i * 5 * DAY)).cards;
    expect(gradeOf(attempt(START, "d4", { ms: 1500 }), cards[0])).toBe(EASY);
    expect(gradeOf(attempt(START, "d4", { ms: 1500 }), undefined)).toBe(GOOD);
  });

  it("a move taught now becomes a card: Good, or Hard if then missed from memory", () => {
    const fen = at(["d4", "d5"]);
    const good = cardsAfterSession([attempt(fen, "Bf4", { taught: true }), attempt(fen, "Bf4")], [], "london", NOW);
    expect(good.cards).toHaveLength(1);
    expect(good.cards[0]).toMatchObject({ id: openingCardId("london", fen), kind: "opening", ref: "opening:london", answerUci: "c1f4" });
    expect(lastRating(good.cards[0])).toBe(GOOD);
    expect(Date.parse(good.cards[0].due) - NOW.getTime()).toBeGreaterThan(DAY);
    const hard = cardsAfterSession([attempt(fen, "Bf4", { taught: true }), attempt(fen, "Bf4", { wrong: 2 })], [], "london", NOW);
    expect(lastRating(hard.cards[0])).toBe(HARD);
  });

  it("a known move missed from memory is Again and comes back within days", () => {
    const fen = at(["d4", "d5"]);
    const first = cardsAfterSession([attempt(fen, "Bf4", { taught: true })], [], "london", NOW).cards;
    const later = new Date(NOW.getTime() + 3 * DAY);
    const again = cardsAfterSession([attempt(fen, "Bf4", { wrong: 1 }), attempt(fen, "Bf4")], first, "london", later);
    expect(lastRating(again.cards[0])).toBe(AGAIN);
    expect(again.logs).toEqual([expect.objectContaining({ rating: AGAIN, cardId: first[0].id })]);
    expect(Date.parse(again.cards[0].due) - later.getTime()).toBeLessThanOrEqual(2 * DAY);
  });

  it("in a review, only due cards are graded (plus misses on the way)", () => {
    const a = at(["d4", "d5"]);
    const b = at(["d4", "d5", "Bf4", "Nc6"]);
    const only = new Set([openingCardId("london", b)]);
    const res = cardsAfterSession([attempt(START, "d4"), attempt(a, "Bf4", { wrong: 1 }), attempt(b, "e3")], [], "london", NOW, only);
    expect(res.cards.map((c) => fenKey(c.fen)).sort()).toEqual([fenKey(a), fenKey(b)].sort());
  });

  it("a position is memorised after successful reviews spaced over days", () => {
    let cards: SrsCard[] = [];
    let t = NOW.getTime();
    for (let i = 0; i < 3; i++) {
      cards = cardsAfterSession([attempt(START, "d4")], cards, "london", new Date(t)).cards;
      t = Date.parse(cards[0].due);
    }
    expect(isMemorised(cards[0])).toBe(true);
  });
});

describe("review sessions", () => {
  it("reviews due positions of one line together, from the first move", () => {
    const due = new Set([fenKey(at(["d4", "d5"])), fenKey(at(["d4", "d5", "Bf4", "Nc6", "e3", "Nf6"]))]);
    const hint = () => ({ ar: "h", fr: "h" });
    const r = reviewScript(tree, due, { title: { ar: "t", fr: "t" }, hint })!;
    expect(r.script.kind).toBe("review");
    expect(r.script.units).toHaveLength(1);
    expect(r.positions.size).toBe(2);
    const g = new Chess();
    for (const p of r.script.units[0].plies) g.move(p.san);
    expect(r.script.units[0].plies[0].san).toBe("d4");
  });
  it("returns nothing when no due position is in the tree", () => {
    expect(reviewScript(tree, new Set(["8/8/8/8/8/8/8/8 w - -"]), { title: { ar: "", fr: "" }, hint: () => ({ ar: "", fr: "" }) })).toBeNull();
  });
});

describe("mastery and rank goals (SPEC §7.8, §5.3)", () => {
  const positions = masteryPositions(tree);
  it("weights positions by how often they are reached", () => {
    const first = positions.find((p) => p.k === fenKey(START))!;
    expect(first.w).toBe(1);
    expect(positions.every((p) => p.w > 0 && p.w <= 1)).toBe(true);
  });
  it("is the weighted share of memorised positions at the rank", () => {
    expect(masteryOf(positions, [], "london", 0)).toBe(0);
    const memorised = (fen: string): SrsCard => ({
      id: openingCardId("london", fen),
      kind: "opening",
      ref: "opening:london",
      fen,
      answerUci: "a2a3",
      fsrs: { state: 2, stability: 30, difficulty: 5, scheduled_days: 30, reps: 3, lapses: 0, learning_steps: 0 },
      due: NOW.toISOString(),
    });
    const all = positions.filter((p) => p.r === 0).map((p) => memorised(`${p.k} 0 1`));
    expect(masteryOf(positions, all, "london", 0)).toBeCloseTo(1);
    expect(masteryOf(positions, all.slice(0, 1), "london", 0)).toBeGreaterThan(0.3); // the first move is reached in every game
  });
  it("goals: master one White and one Black opening at 30% to leave the start rank", () => {
    const ctx = (w: number, b: number) => ({ openings: [{ side: "white" as const, mastery: w }, { side: "black" as const, mastery: b }], puzzles: null });
    expect(rankProgress("openings", 0, ctx(0.35, 0.1)).done).toBe(false);
    expect(rankProgress("openings", 0, ctx(0.35, 0.31)).done).toBe(true);
    expect(rankProgress("openings", 0, ctx(0.15, 0)).progress).toBeCloseTo(0.25);
    expect(rankProgress("openings", 6, ctx(1, 1)).last).toBe(true);
  });
});
