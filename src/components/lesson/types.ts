import type { Square } from "chess.js";
import type { BoardShape } from "@/components/board/Board";
import type { Bi } from "@/lib/openings/types";
import type { Attempt } from "@/lib/srs/fsrs";

/**
 * A lesson (SPEC §6.4, adapted to how a line is memorised):
 * intro slides, then one unit at a time. A unit is a line played from the first move; the player
 * makes every one of their own moves, the opponent's moves play by themselves. A unit is replayed
 * from the start until a pass without mistakes (between `minPasses` and `maxPasses`).
 * Everything is plain data, built on the server.
 */

/** Intro slide: a title and one or two sentences over an illustrative position. */
export type Slide = { fen: string; title: Bi; text: Bi; shapes?: BoardShape[]; /** Small caption above the title. */ label?: Bi };

/** One half-move of a unit's line. */
export type Ply = {
  san: string;
  side: "user" | "opponent";
  /** Player move taught in this lesson: shown with the arrow in the learning pass. */
  isNew?: boolean;
  /** Learning pass, before a new player move (why / what the opponent did). */
  prompt?: Bi;
  /** Bold first line before the move, e.g. at a branching point. */
  title?: Bi;
  /** Learning pass, once a new move is played: why it is played. The lesson waits for "Continue". */
  after?: Bi;
  /** Said after a first mistake on this move (e.g. "Move a bishop."). */
  hint?: Bi;
  /** Other good moves here: answered kindly ("good move, but in this line…"), never a mistake. */
  soft?: string[];
};

export type LessonUnit = {
  plies: Ply[];
  /** The first pass shows the new moves with the arrow (lesson); otherwise all from memory (drill). */
  learn: boolean;
  minPasses: number;
  maxPasses: number;
  /** Shown once the line is played in the learning pass (a transposition, the last reply's idea). */
  end?: Bi;
};

/** A position where the player went wrong, to be played again correctly. */
export type Mistake = { fen: string; san: string; lastMove?: [Square, Square] };

/** A test question ("this is easy for me"): a position shown directly, answered once, without arrow. */
export type Question = Mistake & { /** The opponent's last move, for the prompt. */ reply?: string };

export type LessonScript = {
  id: string;
  /**
   * "lesson": new moves; "drill": whole lines from memory; "review": due positions (spaced repetition);
   * "test": "this is easy for me", a few positions of a section, one try each.
   */
  kind: "lesson" | "drill" | "review" | "test" | "spar";
  /** Test only: the questions, the share of right answers needed (0–1), and every position the test covers. */
  test?: { questions: Question[]; pass: number; positions: Mistake[] };
  title: Bi;
  orientation: "white" | "black";
  slides: Slide[];
  units: LessonUnit[];
  /** New moves taught (lesson), moves played from memory (drill) or positions reviewed, for the end screen. */
  count: number;
};

/** What the lesson reports when it ends. */
export type LessonResult = {
  stars: number;
  mistakes: number;
  /** Every answer, in order (graded into spaced-repetition cards by the page). */
  attempts: Attempt[];
  /** The position on the board at the end (spar: to go on against the computer). */
  lastFen?: string;
  /** Test only: right answers out of the questions, and whether it passed. */
  score?: { right: number; total: number; passed: boolean };
};
