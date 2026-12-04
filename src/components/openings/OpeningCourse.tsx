"use client";

import { useTranslations } from "next-intl";
import { PathMap, type PathSection } from "@/components/path/PathMap";
import { PrimaryAction } from "@/components/shell/PrimaryAction";
import { RANK_KEYS } from "@/config/rank-keys";
import type { CourseSummary } from "@/lib/openings/course";
import { dueByOpening } from "@/lib/srs/due";
import { useStorage } from "@/lib/storage/StorageProvider";
import { useNow } from "@/lib/time/useNow";

/**
 * The "Course" tab of an opening (SPEC §7.3): one section per rank part, lesson → drill pairs.
 * Nodes open one after the other; the first one not done is the current one. Sections above the
 * player's openings rank stay locked until the rank is reached (SPEC §5.3).
 */
export function OpeningCourse({ summary, name }: { summary: CourseSummary; name: string }) {
  const t = useTranslations("opening");
  const tr = useTranslations("ranks");
  const { data, status } = useStorage();

  const now = useNow();
  const due = status === "ready" ? (dueByOpening(data.cards, now).get(summary.id)?.length ?? 0) : 0;
  const done = new Set(status === "ready" ? data.progress.filter((p) => p.course === `opening:${summary.id}`).map((p) => p.nodeId) : []);
  const rank = status === "ready" ? (data.ranks.openings ?? 0) : 0;
  const open = (r: (typeof summary.sections)[number]["rank"]) => RANK_KEYS.indexOf(r) <= rank;
  const all = summary.sections.flatMap((s) => s.nodes);
  // A section opens at its rank, or earlier once its "this is easy for me" test is passed.
  const passed = (id: string) => done.has(`test-${id}`);
  const allowed = new Set(summary.sections.filter((s) => open(s.rank) || passed(s.id)).flatMap((s) => s.nodes.map((n) => n.id)));
  const current = status === "ready" ? all.find((n) => !done.has(n.id) && allowed.has(n.id)) : undefined;
  const currentIndex = current ? all.indexOf(current) : all.length;

  const sections: PathSection[] = summary.sections.map((s, k) => ({
    id: s.id,
    eyebrow: name,
    title: t("sectionTitle", { rank: tr(s.rank), n: s.index }),
    subtitle: open(s.rank) || passed(s.id) ? t("sectionMoves", { count: s.moves }) : t("lockedUntil", { rank: tr(s.rank) }),
    // Not finished yet: offer the test (SPEC §5.4), whether the section is locked or open.
    action: status === "ready" && s.nodes.some((n) => !done.has(n.id)) ? { label: t("easy"), href: `/openings/${summary.id}/test-${s.id}` } : undefined,
    color: ((k % 6) + 1) as PathSection["color"],
    nodes: s.nodes.map((n) => {
      const index = all.indexOf(n as (typeof all)[number]);
      const state = done.has(n.id) ? "done" : !allowed.has(n.id) ? "locked" : n === current ? "current" : index < currentIndex ? "open" : "locked";
      return { id: n.id, type: n.type, state, href: `/openings/${summary.id}/${n.id}` };
    }),
  }));

  // Due reviews (SPEC §7.3): a star node appears on the path, just before the current node.
  const reviewHref = `/openings/${summary.id}/review`;
  if (due > 0) {
    const section = sections.find((s) => s.nodes.some((n) => n.state === "current")) ?? sections[sections.length - 1];
    const at = section.nodes.findIndex((n) => n.state === "current");
    const node = { id: "review", type: "review" as const, state: "current" as const, href: reviewHref };
    section.nodes = at < 0 ? [...section.nodes, node] : [...section.nodes.slice(0, at), node, ...section.nodes.slice(at).map((n) => (n.state === "current" ? { ...n, state: "open" as const } : n))];
  }

  return (
    <>
      {status === "ready" && !current && !due && <p className="card p-4 text-center font-semibold">{t("finished")}</p>}
      <PathMap sections={sections} />
      {due > 0 ? (
        <PrimaryAction label={t("reviewCta", { count: due })} href={reviewHref} />
      ) : (
        current && <PrimaryAction label={currentIndex === 0 ? t("ctaStart") : t("ctaContinue")} href={`/openings/${summary.id}/${current.id}`} />
      )}
    </>
  );
}
