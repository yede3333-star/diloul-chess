import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { OPENINGS } from "@/config/openings";
import { courseLines } from "@/lib/openings/course";
import { lessonFor, loadCourse, sparFor } from "@/lib/openings/server";
import type { Bi } from "@/lib/openings/types";

/**
 * Every page a player can open in the six phase 1 openings, built with the real text templates:
 * each lesson, drill, section test, spar and line practice. Catches a broken tree, a missing
 * template variable or a text too long for the coach bubble before anyone taps through it.
 */
const BUBBLE_MAX = { ar: 140, fr: 180 };
const built = OPENINGS.filter((o) => o.built).map((o) => o.id);

function checkText(text: Bi | undefined, where: string) {
  if (!text) return;
  for (const lang of ["ar", "fr"] as const) {
    expect(text[lang], `${where} (${lang})`).toBeTruthy();
    expect(text[lang], `${where} (${lang}): unfilled template`).not.toMatch(/[{}]/);
    expect(text[lang].length, `${where} (${lang}): too long for the bubble`).toBeLessThanOrEqual(BUBBLE_MAX[lang]);
  }
}

describe.each(built)("every page of %s", (id) => {
  it("lessons and drills: legal lines, a prompt for each new move, short texts", async () => {
    const loaded = (await loadCourse(id))!;
    const nodes = loaded.course.sections.flatMap((s) => s.nodes);
    expect(nodes.length).toBeGreaterThan(0);
    for (const node of nodes) {
      const { script } = (await lessonFor(id, node.id))!;
      expect(script.orientation).toBe(loaded.tree.color);
      for (const unit of script.units) {
        const game = new Chess();
        let userMoves = 0;
        for (const p of unit.plies) {
          expect(() => game.move(p.san), `${node.id} ${p.san}`).not.toThrow();
          if (p.side !== "user") continue;
          userMoves++;
          if (p.isNew) expect(p.prompt, `${node.id} ${p.san}`).toBeDefined();
          checkText(p.title, `${node.id} title before ${p.san}`);
          checkText(p.prompt, `${node.id} prompt before ${p.san}`);
          checkText(p.after, `${node.id} note after ${p.san}`);
        }
        expect(userMoves, node.id).toBeGreaterThan(0);
        checkText(unit.end, `${node.id} end`);
      }
    }
  });

  it("each section has a test and a spar; each line can be practised", async () => {
    const loaded = (await loadCourse(id))!;
    for (const section of loaded.course.sections) {
      const test = await lessonFor(id, `test-${section.id}`);
      expect(test?.script.test?.questions.length, section.id).toBeGreaterThan(0);
      const spar = await sparFor(id, section.id);
      expect(spar?.pool.units.length, section.id).toBeGreaterThan(0);
    }
    const lines = courseLines(loaded.course);
    for (let n = 0; n < lines.length; n++) expect((await lessonFor(id, `line-${n}`))?.script.units, `line-${n}`).toHaveLength(1);
  });
});
