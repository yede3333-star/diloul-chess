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
