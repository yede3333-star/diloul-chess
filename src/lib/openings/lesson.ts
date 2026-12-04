/**
 * Builds the lesson and drill scripts of an opening course node (SPEC §6.4, §7.3).
 * Runs on the server; every position is replayed with chess.js, so a bad tree fails the build.
 */
import { Chess, type Square } from "chess.js";
import type { BoardShape } from "@/components/board/Board";
import type { LessonScript, LessonUnit, Ply, Question, Slide } from "@/components/lesson/types";
import type { CourseNode, CourseUnit } from "./course";
import { fenKey, type Bi, type OpeningNode, type OpeningTree } from "./types";

export type GenKey =
  | "firstMove"
  | "replyMain"
  | "replyOther"
  | "replyRare"
  | "trap"
  | "continue"
  | "branchTitle"
  | "branchMove"
  | "transposition"
  | "hintPiece"
  | "hintCastle"
  | "lessonTitle"
  | "drillTitle"
  | "testTitle"
  | "practiceTitle"
  | "sparTitle";

/** Message lookup in both languages (lessonGen namespace). A Bi value is used in its own language. */
export type Tpl = (key: GenKey, vars?: Record<string, string | number | Bi>) => Bi;

/** "d4", "f3e5:best" → a board shape. */
export function parseShape(s: string): BoardShape {
  const [sq, tone] = s.split(":");
  return { from: sq.slice(0, 2) as Square, to: sq.length > 2 ? (sq.slice(2, 4) as Square) : undefined, tone: (tone as BoardShape["tone"]) ?? "best" };
}

function hintFor(fen: string, san: string, tpl: Tpl): Bi {
  const m = new Chess(fen).move(san);
  if (m.isKingsideCastle() || m.isQueensideCastle()) return tpl("hintCastle");
  return tpl("hintPiece", { piece: m.piece });
}

/** Positions reached right after one of the player's moves anywhere in the tree (move orders). */
export function repertoirePositions(tree: OpeningTree): Set<string> {
  const set = new Set<string>();
  const walk = (nodes: OpeningNode[]) =>
    nodes.forEach((n) => {
      if (n.side === "user") set.add(fenKey(n.fen));
      walk(n.children);
    });
  walk(tree.children);
  return set;
}

/** Other moves accepted kindly here: the engine's near-best moves, and moves that reach a repertoire position. */
export function softMoves(fen: string, node: OpeningNode, repertoire: Set<string>): string[] {
  const soft = new Set(node.alts ?? []);
  const game = new Chess(fen);
  for (const m of game.moves({ verbose: true })) if (m.san !== node.san && repertoire.has(fenKey(m.after))) soft.add(m.san);
  soft.delete(node.san);
  return [...soft];
}

/** The coach's words before a new player move, in the learning pass. */
function promptFor(path: OpeningNode[], i: number, unit: CourseUnit, opp: string, tpl: Tpl): { prompt: Bi; title?: Bi } {
  const node = path[i];
  const prev = i > 0 ? path[i - 1] : undefined;
  if (!prev) return { prompt: tpl("firstMove", { san: node.san }) };
  // The opponent's first new move of a line that leaves a known line: say it is another reply.
  const branching = i - 1 === unit.line.from && unit.line.from > 0 && prev.side === "opponent";
  if (branching) return { title: tpl("branchTitle", { opp, reply: prev.san }), prompt: prev.note ?? tpl("branchMove", { san: node.san }) };
  if (prev.note) return { prompt: prev.note };
  const vars = { reply: prev.san, san: node.san, opp };
  if (prev.tags?.includes("trap")) return { prompt: tpl("trap", vars) };
  if (prev.freq === undefined) return { prompt: tpl("continue", vars) };
  if (prev.freq >= 0.35) return { prompt: tpl("replyMain", vars) };
  if (prev.freq < 0.12) return { prompt: tpl("replyRare", vars) };
  return { prompt: tpl("replyOther", vars) };
}

function unitScript(unit: CourseUnit, learn: boolean, opp: string, repertoire: Set<string>, tpl: Tpl): LessonUnit {
  const path = unit.line.path.slice(0, unit.end);
  const game = new Chess();
  const plies: Ply[] = path.map((node, i) => {
    const fen = game.fen();
    game.move(node.san);
    if (node.side === "opponent") return { san: node.san, side: "opponent" };
    const isNew = learn && i >= unit.newFrom;
    return {
      san: node.san,
      side: "user",
      isNew: isNew || undefined,
      ...(isNew ? promptFor(path, i, unit, opp, tpl) : {}),
      after: isNew ? node.note : undefined,
      hint: hintFor(fen, node.san, tpl),
      soft: softMoves(fen, node, repertoire),
    };
  });

  // In the learning pass, something to say once the line is played.
  const last = path[path.length - 1];
  let end: Bi | undefined;
  if (learn && unit.end === unit.line.path.length && path.length - 1 >= unit.newFrom) {
    if (last.tags?.includes("transposition")) end = tpl("transposition");
    else if (last.side === "opponent" && last.note) end = last.note;
  }
  return learn ? { plies, learn, minPasses: 2, maxPasses: 4, end } : { plies, learn, minPasses: 2, maxPasses: 2 };
}

export function nodeScript(tree: OpeningTree, node: CourseNode, name: Bi, tpl: Tpl, withIntro: boolean, courseId = tree.id): LessonScript {
  const drill = node.type === "drill";
  const opp = tree.color === "white" ? "black" : "white";
  const number = Number(node.id.split("-").pop()!.slice(1));
  const repertoire = repertoirePositions(tree);

  const slides: Slide[] =
    withIntro && !drill && tree.intro
      ? tree.intro.map((slide) => {
          const game = new Chess();
          slide.moves
            .split(" ")
            .filter(Boolean)
            .forEach((san) => game.move(san));
          return { fen: game.fen(), title: slide.title, text: slide.text, label: slide.label, shapes: (slide.shapes ?? []).map(parseShape) };
        })
      : [];

  return {
    id: `${courseId}:${node.id}`,
    kind: drill ? "drill" : "lesson",
    title: tpl(drill ? "drillTitle" : "lessonTitle", { name, n: number }),
    orientation: tree.color,
    slides,
    units: node.units.map((u) => unitScript(u, !drill, opp, repertoire, tpl)),
    count: node.moves,
  };
}

/** Questions in a "this is easy for me" test. */
export const TEST_SIZE = 10;
/** Share of right answers to pass. */
export const TEST_PASS = 0.8;

/**
 * "This is easy for me" (SPEC §5.4): a short test on the positions taught in some course nodes (a
 * section). Up to TEST_SIZE of them, spread over the section, shown directly, from memory.
 */
export function testScript(tree: OpeningTree, nodes: CourseNode[], title: Bi, id: string): LessonScript | null {
  const seen = new Set<string>();
  const all: Question[] = [];
  for (const node of nodes.filter((n) => n.type === "lesson"))
    for (const unit of node.units) {
      const game = new Chess();
      let last: [Square, Square] | undefined;
      let reply: string | undefined;
      unit.line.path.slice(0, unit.end).forEach((n, i) => {
        const fen = game.fen();
        if (n.side === "user" && i >= unit.newFrom && !seen.has(fenKey(fen))) {
          seen.add(fenKey(fen));
          all.push({ fen, san: n.san, lastMove: last, reply });
        }
        const m = game.move(n.san);
        last = [m.from, m.to];
        reply = n.side === "opponent" ? n.san : undefined;
      });
    }
  if (!all.length) return null;
  // Spread the questions over the section (first, last and evenly in between).
  const count = Math.min(TEST_SIZE, all.length);
  const picks = count === 1 ? [0] : [...new Set(Array.from({ length: count }, (_, k) => Math.round((k * (all.length - 1)) / (count - 1))))];
  return {
    id: `${tree.id}:${id}`,
    kind: "test",
    title,
    orientation: tree.color,
    slides: [],
    units: [],
    count: picks.length,
    test: { questions: picks.map((i) => all[i]), pass: TEST_PASS, positions: all.map(({ fen, san }) => ({ fen, san })) },
  };
}

/** "Practise this line" (Lines tab): the whole line from memory, twice, like a drill. */
export function lineScript(tree: OpeningTree, line: CourseNode["units"][number]["line"], title: Bi, tpl: Tpl, id: string): LessonScript {
  const opp = tree.color === "white" ? "black" : "white";
  const unit = unitScript({ line, end: line.path.length, newFrom: line.path.length }, false, opp, repertoirePositions(tree), tpl);
  const moves = line.path.filter((n) => n.side === "user").length;
  return { id: `${tree.id}:${id}`, kind: "drill", title, orientation: tree.color, slides: [], units: [unit], count: moves };
}

/** Rounds in a spar node. */
export const SPAR_ROUNDS = 4;

/**
 * Spar (SPEC §7.6): every line taught up to a section, ready to be played from memory, with its weight
 * (how often the opponent's replies lead there). The browser draws the rounds from this pool, so the
 * opponent answers like real players, at random but by frequency.
 */
export function sparPool(tree: OpeningTree, lines: CourseNode["units"][number]["line"][], tpl: Tpl): { units: LessonUnit[]; weights: number[] } {
  const opp = tree.color === "white" ? "black" : "white";
  const repertoire = repertoirePositions(tree);
  return {
    units: lines.map((line) => ({ ...unitScript({ line, end: line.path.length, newFrom: line.path.length }, false, opp, repertoire, tpl), minPasses: 1, maxPasses: 1 })),
    weights: lines.map((l) => l.reach),
  };
}

/** Draws `count` different lines, each with a chance proportional to its weight. `random` is injectable for tests. */
export function drawRounds<T>(items: T[], weights: number[], count: number, random = Math.random): T[] {
  const pool = items.map((item, i) => ({ item, w: Math.max(weights[i], 1e-6) }));
  const out: T[] = [];
  while (out.length < count && pool.length) {
    let r = random() * pool.reduce((s, p) => s + p.w, 0);
    const k = pool.findIndex((p) => (r -= p.w) <= 0);
    out.push(pool.splice(k < 0 ? pool.length - 1 : k, 1)[0].item);
  }
  return out;
}
