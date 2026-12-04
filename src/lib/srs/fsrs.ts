/**
 * Spaced repetition (SPEC §10) with FSRS (ts-fsrs).
 *
 * - One card per position where the player must find their move (opening tree), id
 *   `opening:{openingId}:{fenKey}`. The answer is the player's move.
 * - Short-term learning steps are off: the lesson itself repeats the line until a clean pass, so a
 *   newly learned move comes back after days, not minutes.
 * - The FSRS state is stored as plain JSON in `SrsCard.fsrs` (dates as ISO strings), plus the last
 *   rating and the run of successes (for "Easy").
 */
import { Chess } from "chess.js";
import { createEmptyCard, fsrs, generatorParameters, State, type Card } from "ts-fsrs";
import { fenKey } from "@/lib/openings/types";
import type { ReviewLog, SrsCard } from "@/lib/storage/types";

export type Grade = 1 | 2 | 3 | 4;
export const AGAIN: Grade = 1;
export const HARD: Grade = 2;
export const GOOD: Grade = 3;
export const EASY: Grade = 4;

const scheduler = fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: true, maximum_interval: 365 }));

type Stored = {
  stability: number;
  difficulty: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  learning_steps: number;
  state: number;
  last_review?: string;
  /** Last rating given (1–4). */
  rating?: Grade;
  /** Correct first tries in a row (for "Easy"). */
  run?: number;
};

export const openingCardId = (openingId: string, fen: string) => `opening:${openingId}:${fenKey(fen)}`;

function toCard(c: SrsCard | undefined, now: Date): Card {
  if (!c || !("state" in c.fsrs)) return createEmptyCard(now);
  const f = c.fsrs as unknown as Stored;
  return {
    due: new Date(c.due),
    stability: f.stability,
    difficulty: f.difficulty,
    scheduled_days: f.scheduled_days,
    reps: f.reps,
    lapses: f.lapses,
    learning_steps: f.learning_steps,
    state: f.state as State,
    last_review: f.last_review ? new Date(f.last_review) : undefined,
  } as Card;
}

const stored = (c: SrsCard | undefined): Stored | undefined => (c && "state" in c.fsrs ? (c.fsrs as unknown as Stored) : undefined);

/** The last rating given to a card, if it was ever reviewed. */
export const lastRating = (c: SrsCard | undefined): Grade | undefined => stored(c)?.rating;

/** A position is "memorised" when its card is in Review with a stability of 7 days or more (SPEC §7.8). */
export function isMemorised(c: SrsCard | undefined): boolean {
  const f = stored(c);
  return !!f && f.state === State.Review && f.stability >= 7;
}

/** Schedules a card after one attempt; creates it on first sight. */
export function review(
  existing: SrsCard | undefined,
  base: Pick<SrsCard, "id" | "kind" | "ref" | "fen" | "answerUci">,
  grade: Grade,
  now: Date,
  elapsedMs = 0,
): { card: SrsCard; log: ReviewLog } {
  const next = scheduler.next(toCard(existing, now), now, grade).card;
  const prevRun = stored(existing)?.run ?? 0;
  const fsrsState: Stored = {
    stability: next.stability,
    difficulty: next.difficulty,
    scheduled_days: next.scheduled_days,
    reps: next.reps,
    lapses: next.lapses,
    learning_steps: next.learning_steps,
    state: next.state,
    last_review: now.toISOString(),
    rating: grade,
    run: grade >= GOOD ? prevRun + 1 : 0,
  };
  return {
    card: { ...base, fsrs: fsrsState as unknown as Record<string, unknown>, due: next.due.toISOString(), lastReview: now.toISOString() },
    log: { cardId: base.id, rating: grade, elapsedMs, reviewedAt: now.toISOString() },
  };
}

/** One answer to a position, as the lesson player records it. */
export type Attempt = {
  fen: string;
  san: string;
  /** Shown with the arrow (taught now), not played from memory. */
  taught: boolean;
  /** Wrong moves before the right one. */
  wrong: number;
  /** The hint button was used. */
  hinted: boolean;
  /** Time to answer, in ms. */
  ms: number;
};

/**
 * The grade of an answer from memory (SPEC §10): a wrong first try is Again; right after a mistake or a
 * hint is Hard; right first time is Good, or Easy when quick (under 3 s) and the card already succeeded
 * twice in a row.
 */
export function gradeOf(a: Attempt, card: SrsCard | undefined): Grade {
  if (a.wrong > 0) return AGAIN;
  if (a.hinted) return HARD;
  if (a.ms < 3000 && (stored(card)?.run ?? 0) >= 2) return EASY;
  return GOOD;
}

/**
 * The cards to save after a session.
 * - A move taught now (with the arrow) is a new card: Good, or Hard if the player then missed it from memory.
 * - A move played from memory is graded on its first attempt of the session; later attempts of the same
 *   position in the session (repetitions) do not count again.
 */
export function cardsAfterSession(
  attempts: Attempt[],
  cards: SrsCard[],
  openingId: string,
  now: Date,
  /** Review sessions: grade only these cards (the due ones), plus any position missed on the way. */
  only?: Set<string>,
): { cards: SrsCard[]; logs: ReviewLog[] } {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const groups = new Map<string, Attempt[]>();
  for (const a of attempts) {
    const id = openingCardId(openingId, a.fen);
    groups.set(id, [...(groups.get(id) ?? []), a]);
  }
  const out: SrsCard[] = [];
  const logs: ReviewLog[] = [];
  for (const [id, list] of groups) {
    const first = list[0];
    const existing = byId.get(id);
    const base = { id, kind: "opening" as const, ref: `opening:${openingId}`, fen: first.fen, answerUci: uciOf(first.fen, first.san) };
    let grade: Grade;
    if (list.some((a) => a.taught) && !existing) {
      const fromMemory = list.filter((a) => !a.taught);
      grade = fromMemory.some((a) => a.wrong > 0 || a.hinted) ? HARD : GOOD;
    } else grade = gradeOf(list.find((a) => !a.taught) ?? first, existing);
    if (only && !only.has(id) && grade !== AGAIN) continue;
    const r = review(existing, base, grade, now, first.ms);
    out.push(r.card);
    logs.push(r.log);
  }
  return { cards: out, logs };
}

/** The UCI of a SAN move in a position. */
export function uciOf(fen: string, san: string): string {
  const m = new Chess(fen).move(san);
  return `${m.from}${m.to}${m.promotion ?? ""}`;
}
