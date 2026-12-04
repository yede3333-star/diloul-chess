import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { buildCourse } from "@/lib/openings/course";
import { nodeScript, type Tpl } from "@/lib/openings/lesson";
import type { OpeningTree } from "@/lib/openings/types";

const tree = JSON.parse(readFileSync("data/openings/london.json", "utf8")) as OpeningTree;
const course = buildCourse(tree);
const nodes = course.sections.flatMap((s) => s.nodes);
const tpl: Tpl = (key, vars) => ({ ar: `${key} ${JSON.stringify(vars ?? {})}`, fr: key });
const name = { ar: "لندن", fr: "Londres" };
const scripts = nodes.map((n, i) => nodeScript(tree, n, name, tpl, i === 0));

describe("lesson scripts (London)", () => {
  it("every unit is a legal line from the start position", () => {
    for (const s of scripts)
      for (const unit of s.units) {
        const game = new Chess();
        for (const p of unit.plies) {
          if (p.side === "user") for (const soft of p.soft ?? []) expect(() => new Chess(game.fen()).move(soft), `${s.id} ${soft}`).not.toThrow();
          if (p.side === "user") expect(p.soft ?? []).not.toContain(p.san);
          game.move(p.san);
        }
      }
  });

  it("lessons repeat until a clean pass (2 to 4), drills twice from memory", () => {
    for (const s of scripts)
      for (const unit of s.units) expect([unit.learn, unit.minPasses, unit.maxPasses]).toEqual(s.kind === "lesson" ? [true, 2, 4] : [false, 2, 2]);
  });

  it("only new moves carry a prompt; old moves are played from memory", () => {
    for (const s of scripts)
      for (const unit of s.units)
        for (const p of unit.plies) {
          if (p.isNew) expect(p.prompt, s.id).toBeDefined();
          else expect(p.prompt).toBeUndefined();
        }
  });

  it("the first lesson opens with the intro slides; a new branch is announced", () => {
    expect(scripts[0].slides).toHaveLength(3);
    const branch = scripts.flatMap((s) => s.units.flatMap((u) => u.plies)).find((p) => p.title);
    expect(branch?.title?.ar).toContain("branchTitle");
  });
});

describe('"this is easy for me" test', () => {
  it("asks up to 10 distinct positions taught in the section, spread over it", async () => {
    const { testScript, TEST_SIZE } = await import("@/lib/openings/lesson");
    for (const section of course.sections) {
      const s = testScript(tree, section.nodes, name, `test-${section.id}`)!;
      expect(s.kind).toBe("test");
      const q = s.test!.questions;
      expect(q.length).toBeGreaterThan(0);
      expect(q.length).toBeLessThanOrEqual(TEST_SIZE);
      expect(new Set(q.map((x) => x.fen)).size).toBe(q.length);
      for (const x of q) expect(() => new Chess(x.fen).move(x.san)).not.toThrow();
      expect(s.test!.positions.length).toBeGreaterThanOrEqual(q.length);
    }
  });
});

describe("spar and lines", () => {
  it("lists each course line once, in teaching order", async () => {
    const { courseLines } = await import("@/lib/openings/course");
    const lines = courseLines(course);
    const keys = lines.map((l) => l.line.path.map((n) => n.san).join(" "));
    expect(new Set(keys).size).toBe(keys.length);
    expect(lines[0].lessons[0]).toBe(nodes[0].id);
  });

  it("draws different rounds, the common lines more often", async () => {
    const { drawRounds } = await import("@/lib/openings/lesson");
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const counts = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 3000; i++) {
      const [first] = drawRounds(["a", "b", "c"] as const, [0.7, 0.2, 0.1], 1, random);
      counts[first]++;
    }
    expect(counts.a).toBeGreaterThan(counts.b);
    expect(counts.b).toBeGreaterThan(counts.c);
    expect(new Set(drawRounds([1, 2, 3, 4], [1, 1, 1, 1], 3, random)).size).toBe(3);
    expect(drawRounds([1, 2], [1, 1], 4, random)).toHaveLength(2);
  });

  it("a spar pool plays whole lines from memory, once each", async () => {
    const { sparPool } = await import("@/lib/openings/lesson");
    const { courseLines } = await import("@/lib/openings/course");
    const lines = courseLines(course).slice(0, 5);
    const pool = sparPool(tree, lines.map((l) => l.line), tpl);
    expect(pool.units).toHaveLength(5);
    for (const u of pool.units) expect([u.learn, u.minPasses, u.maxPasses]).toEqual([false, 1, 1]);
  });
});
