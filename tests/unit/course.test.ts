import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OPENINGS } from "@/config/openings";
import { buildCourse, pathKey, SEGMENT_MOVES } from "@/lib/openings/course";
import type { OpeningTree } from "@/lib/openings/types";

const built = OPENINGS.filter((o) => o.built).map((o) => o.id);

it("every opening marked built has its tree", () => {
  for (const id of built) expect(existsSync(`data/openings/${id}.json`), id).toBe(true);
});

describe.each(built.filter((id) => existsSync(`data/openings/${id}.json`)))("opening course (%s)", (id) => {
  const tree = JSON.parse(readFileSync(`data/openings/${id}.json`, "utf8")) as OpeningTree;
  const course = buildCourse(tree);
  const nodes = course.sections.flatMap((s) => s.nodes);
  const newMoves = (n: (typeof nodes)[number]) =>
    n.units.flatMap((u) => u.line.path.map((m, i) => (i >= u.newFrom && i < u.end && m.side === "user" ? `${m.tier}|${pathKey(u.line.path, i + 1)}` : "")).filter(Boolean));

  it("prints the course", () => {
    if (!process.env.SHOW) return;
    for (const n of nodes) console.log(n.id, n.moves, n.units.map((u) => `${pathKey(u.line.path, u.end)} [new from ${u.newFrom}]`).join(" | "));
  });

  it("has unique ids, and every drill follows a lesson", () => {
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
    nodes.forEach((n, i) => n.type === "drill" && expect(nodes[i - 1].type).toBe("lesson"));
    expect(nodes[0]).toMatchObject({ type: "lesson", rank: "start" });
  });

  it("teaches every player move of the tree exactly once, in its rank", () => {
    const taught = nodes.filter((n) => n.type === "lesson").flatMap(newMoves);
    expect(new Set(taught).size).toBe(taught.length);
    const all = new Set<string>();
    const walk = (ns: OpeningTree["children"], prefix: string[]) =>
      ns.forEach((m) => {
        const p = [...prefix, m.san];
        if (m.side === "user") all.add(`${m.tier}|${p.join(" ")}`);
        walk(m.children, p);
      });
    walk(tree.children, []);
    expect(new Set(taught)).toEqual(all);
  });

  it("keeps lessons short: at most 4 new player moves", () => {
    for (const n of nodes.filter((x) => x.type === "lesson")) expect(newMoves(n).length, n.id).toBeLessThanOrEqual(SEGMENT_MOVES);
  });

  it("a long line grows segment by segment, then gets its drill", () => {
    const longLesson = nodes.find((n) => n.type === "lesson" && n.units.length === 1 && n.units[0].end < n.units[0].line.path.length);
    expect(longLesson).toBeDefined();
    const line = longLesson!.units[0].line;
    const parts = nodes.filter((n) => n.units.some((u) => u.line === line && n.type === "lesson"));
    for (let k = 1; k < parts.length; k++) expect(parts[k].units[0].newFrom).toBeGreaterThan(parts[k - 1].units[0].newFrom);
    const drill = nodes.find((n) => n.type === "drill" && n.units.some((u) => u.line === line));
    expect(drill!.units.find((u) => u.line === line)!.end).toBe(line.path.length);
  });
});
