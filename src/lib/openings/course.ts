/**
 * An opening course built from its tree (SPEC §7.3), taught the way a player memorises a line:
 *
 * - A "line" is a path from the first move to a leaf of the tree pruned to a rank. Its new part starts
 *   at its first move not taught yet (in this rank or an earlier one).
 * - One line at a time, in tree order (the most played reply first).
 * - A long line is cut into segments of 3–4 new player moves. Each segment is a lesson: the line is
 *   played from the first move up to the end of the segment, again and again until it is played
 *   without a mistake. The next lesson adds the next segment to the same line.
 * - Lines with few new moves (1–2) share a lesson, one after the other, never mixed.
 * - When a lesson finishes one or more lines, a drill follows: the whole lines, from memory.
 *
 * Pure functions: the server builds the course and the scripts, the client gets the result.
 */
import { RANK_KEYS, type RankKey } from "@/config/rank-keys";
import type { OpeningNode, OpeningTree } from "./types";

/** New player moves per segment: 3–4. */
export const SEGMENT_MOVES = 4;
/** Short lines (this many new moves or fewer) can share a lesson. */
const SHORT_LINE = 2;
/** At most this many short lines in one lesson. */
const GROUP_LINES = 3;
export const SECTION_LESSONS = 5;

export type CourseLine = {
  path: OpeningNode[];
  /** Index in `path` of the first move new at this rank. */
  from: number;
  reach: number;
};

/** A line played from the first move up to `end` (exclusive); moves from `newFrom` on are taught. */
export type CourseUnit = { line: CourseLine; end: number; newFrom: number };

export type CourseNode = {
  /** e.g. "novice-2-l3" (rank, section, lesson number, l = lesson / d = drill). */
  id: string;
  type: "lesson" | "drill";
  rank: RankKey;
  units: CourseUnit[];
  /** New player moves taught (lesson), or player moves played from memory (drill). */
  moves: number;
};

export type CourseSection = { id: string; rank: RankKey; index: number; nodes: CourseNode[] };

export type Course = { id: string; color: "white" | "black"; sections: CourseSection[] };

/** What the client needs to draw the path: no tree data. */
export type CourseSummary = {
  id: string;
  sections: { id: string; rank: RankKey; index: number; moves: number; nodes: { id: string; type: "lesson" | "drill" }[] }[];
};

const rankIndex = (r: RankKey) => RANK_KEYS.indexOf(r);

/** Leaf paths in tree order, the most played reply first, so related lines stay next to each other. */
function leafPaths(nodes: OpeningNode[], max: number, prefix: OpeningNode[] = []): OpeningNode[][] {
  const out: OpeningNode[][] = [];
  const sorted = [...nodes].sort((a, b) => (b.freq ?? 0) - (a.freq ?? 0));
  for (const n of sorted) {
    if (rankIndex(n.tier) > max) continue;
    const path = [...prefix, n];
    const kids = n.children.filter((c) => rankIndex(c.tier) <= max);
    if (!kids.length) out.push(path);
    else out.push(...leafPaths(kids, max, path));
  }
  return out;
}

const reachOf = (path: OpeningNode[]) => path.reduce((p, n) => (n.side === "opponent" && n.freq !== undefined ? p * n.freq : p), 1);

/** Identity of a node inside the tree: its move path. */
export const pathKey = (path: OpeningNode[], end = path.length) =>
  path
    .slice(0, end)
    .map((n) => n.san)
    .join(" ");

const userIndices = (path: OpeningNode[], from: number, end = path.length) => path.map((n, i) => (i >= from && i < end && n.side === "user" ? i : -1)).filter((i) => i >= 0);

/** Cut a line's new part into segments of 3–4 player moves (balanced: 5 → 3+2, 6 → 3+3, 9 → 3+3+3). */
export function segments(line: CourseLine): CourseUnit[] {
  const users = userIndices(line.path, line.from);
  const count = Math.max(1, Math.ceil(users.length / SEGMENT_MOVES));
  const units: CourseUnit[] = [];
  let start = 0;
  for (let k = 0; k < count; k++) {
    const size = Math.ceil((users.length - start) / (count - k));
    const last = users[start + size - 1];
    const isLast = k === count - 1;
    // A segment ends after the opponent's reply to its last move, so the next one starts on a player move.
    const end = isLast || last === undefined ? line.path.length : Math.min(line.path.length, last + 2);
    units.push({ line, end, newFrom: k === 0 ? line.from : users[start] });
    start += size;
  }
  return units;
}

export function buildCourse(tree: OpeningTree): Course {
  const sections: CourseSection[] = [];
  const top = rankIndex(tree.source.upTo);
  // Moves already taught (by path): a line's new part starts at its first move not taught yet, so
  // sibling lines share their common start and branch exactly where they leave the known line.
  const taught = new Set<string>();
  for (let r = 0; r <= top; r++) {
    const rank = RANK_KEYS[r];
    const lines: CourseLine[] = [];
    for (const path of leafPaths(tree.children, r)) {
      const from = path.findIndex((_, i) => !taught.has(pathKey(path, i + 1)));
      if (from < 0) continue;
      lines.push({ path, from, reach: reachOf(path) });
      path.forEach((_, i) => taught.add(pathKey(path, i + 1)));
    }

    // Lessons: segments of long lines alone; short lines grouped (up to SEGMENT_MOVES new moves).
    const lessons: { units: CourseUnit[]; completes: CourseLine[]; moves: number }[] = [];
    let group: { units: CourseUnit[]; completes: CourseLine[]; moves: number } | null = null;
    const flush = () => {
      if (group) lessons.push(group);
      group = null;
    };
    for (const line of lines) {
      const fresh = userIndices(line.path, line.from).length;
      // Only another opponent reply at the end, nothing new to play: nothing to memorise.
      if (fresh === 0) continue;
      if (fresh <= SHORT_LINE) {
        if (group && (group.moves + fresh > SEGMENT_MOVES || group.units.length >= GROUP_LINES)) flush();
        group ??= { units: [], completes: [], moves: 0 };
        group.units.push({ line, end: line.path.length, newFrom: line.from });
        group.completes.push(line);
        group.moves += fresh;
        continue;
      }
      flush();
      const segs = segments(line);
      segs.forEach((unit, k) =>
        lessons.push({ units: [unit], completes: k === segs.length - 1 ? [line] : [], moves: userIndices(line.path, unit.newFrom, unit.end).length }),
      );
    }
    flush();

    let n = 0;
    for (let s = 0; s * SECTION_LESSONS < lessons.length; s++) {
      const index = s + 1;
      const nodes: CourseNode[] = [];
      for (const lesson of lessons.slice(s * SECTION_LESSONS, (s + 1) * SECTION_LESSONS)) {
        n++;
        nodes.push({ id: `${rank}-${index}-l${n}`, type: "lesson", rank, units: lesson.units, moves: lesson.moves });
        if (lesson.completes.length) {
          const units = lesson.completes.map((line) => ({ line, end: line.path.length, newFrom: line.path.length }));
          const moves = lesson.completes.reduce((sum, l) => sum + userIndices(l.path, 0).length, 0);
          nodes.push({ id: `${rank}-${index}-d${n}`, type: "drill", rank, units, moves });
        }
      }
      sections.push({ id: `${rank}-${index}`, rank, index, nodes });
    }
  }
  return { id: tree.id, color: tree.color, sections };
}

export function summarize(course: Course): CourseSummary {
  return {
    id: course.id,
    sections: course.sections.map((s) => ({
      id: s.id,
      rank: s.rank,
      index: s.index,
      moves: s.nodes.filter((n) => n.type === "lesson").reduce((sum, n) => sum + n.moves, 0),
      nodes: s.nodes.map((n) => ({ id: n.id, type: n.type })),
    })),
  };
}

export function findNode(course: Course, nodeId: string): { node: CourseNode; next?: CourseNode; first: boolean } | null {
  const all = course.sections.flatMap((s) => s.nodes);
  const i = all.findIndex((n) => n.id === nodeId);
  if (i < 0) return null;
  return { node: all[i], next: all[i + 1], first: i === 0 };
}

/** A line of the course for the "Lines" tab: its moves and the lessons that teach it. */
export type CourseLineInfo = {
  /** Position of the line in the course order (stable for a given tree). */
  index: number;
  line: CourseLine;
  /** Lesson nodes teaching it, in order; the line is learned when the last one is done. */
  lessons: string[];
  rank: CourseNode["rank"];
};

/** Every line of the course, in teaching order, without duplicates. */
export function courseLines(course: Course): CourseLineInfo[] {
  const byKey = new Map<string, CourseLineInfo>();
  for (const section of course.sections)
    for (const node of section.nodes) {
      if (node.type !== "lesson") continue;
      for (const unit of node.units) {
        const key = pathKey(unit.line.path);
        const info = byKey.get(key) ?? { index: byKey.size, line: unit.line, lessons: [], rank: node.rank };
        if (!info.lessons.includes(node.id)) info.lessons.push(node.id);
        byKey.set(key, info);
      }
    }
  return [...byKey.values()];
}
