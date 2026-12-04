"use client";

import { useTranslations } from "next-intl";
import { PathMap, type PathSection } from "@/components/path/PathMap";
import { PrimaryAction } from "@/components/shell/PrimaryAction";
import type { CourseSummary } from "@/lib/openings/course";
import { useStorage } from "@/lib/storage/StorageProvider";

/**
 * "Spar" tab (SPEC §7.6): one glove node per course section, open once the section's lessons are done
 * (or its "this is easy for me" test passed). Later nodes mix in more and deeper lines.
 */
export function SparPath({ summary, name }: { summary: CourseSummary; name: string }) {
  const t = useTranslations("spar");
  const to = useTranslations("opening");
  const tr = useTranslations("ranks");
  const { data, status } = useStorage();
  const done = new Set(status === "ready" ? data.progress.filter((p) => p.course === `opening:${summary.id}`).map((p) => p.nodeId) : []);
  const learned = (s: CourseSummary["sections"][number]) => done.has(`test-${s.id}`) || s.nodes.filter((n) => n.type === "lesson").every((n) => done.has(n.id));
  const current = status === "ready" ? summary.sections.find((s) => learned(s) && !done.has(`spar-${s.id}`)) : undefined;

  const sections: PathSection[] = summary.sections.map((s, k) => {
    const id = `spar-${s.id}`;
    const state = done.has(id) ? "done" : s === current ? "current" : learned(s) ? "open" : "locked";
    return {
      id: s.id,
      eyebrow: name,
      title: to("sectionTitle", { rank: tr(s.rank), n: s.index }),
      subtitle: learned(s) ? t("node", { n: k + 1 }) : t("locked"),
      color: ((k % 6) + 1) as PathSection["color"],
      nodes: [{ id, type: "spar", state, href: `/openings/${summary.id}/${id}` }],
    };
  });

  return (
    <>
      <p className="text-fg-muted">{t("intro")}</p>
      {status === "ready" && !summary.sections.some(learned) && <p className="card p-4 text-center text-fg-muted">{t("empty")}</p>}
      <PathMap sections={sections} />
      {current && <PrimaryAction label={t("title")} href={`/openings/${summary.id}/spar-${current.id}`} />}
    </>
  );
}
