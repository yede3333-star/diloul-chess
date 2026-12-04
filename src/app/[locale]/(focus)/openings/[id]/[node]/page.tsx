import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { OpeningLesson } from "@/components/openings/OpeningLesson";
import { OpeningReview } from "@/components/openings/OpeningReview";
import { OpeningSpar } from "@/components/openings/OpeningSpar";
import { OPENINGS } from "@/config/openings";
import { courseLines, findNode } from "@/lib/openings/course";
import { lessonFor, loadCourse, sparFor } from "@/lib/openings/server";

export async function generateStaticParams() {
  const params: { id: string; node: string }[] = [];
  for (const def of OPENINGS.filter((o) => o.built)) {
    const loaded = await loadCourse(def.id);
    loaded?.course.sections.forEach((s) => s.nodes.forEach((n) => params.push({ id: def.id, node: n.id })));
    if (loaded) params.push({ id: def.id, node: "review" });
    loaded?.course.sections.forEach((s) => params.push({ id: def.id, node: `test-${s.id}` }, { id: def.id, node: `spar-${s.id}` }));
    if (loaded) courseLines(loaded.course).forEach((l) => params.push({ id: def.id, node: `line-${l.index}` }));
  }
  return params;
}

export async function generateMetadata({ params }: PageProps<"/[locale]/openings/[id]/[node]">): Promise<Metadata> {
  const { id, node } = await params;
  const locale = (await getLocale()) as "ar" | "fr";
  if (node === "review" || node.startsWith("spar-")) return { robots: { index: false } };
  const lesson = await lessonFor(id, node);
  return { title: lesson?.script.title[locale], robots: { index: false } };
}

export default async function LessonPage({ params }: PageProps<"/[locale]/openings/[id]/[node]">) {
  const { id, node } = await params;
  // A spar of a section: the rounds are drawn in the browser from the pool of taught lines.
  if (node.startsWith("spar-")) {
    const spar = await sparFor(id, node.slice("spar-".length));
    if (!spar) notFound();
    return <OpeningSpar openingId={id} nodeId={node} title={spar.title} color={spar.color} pool={spar.pool} />;
  }
  // The opening's review session (due positions are on the device, so it is built there).
  if (node === "review") {
    const loaded = await loadCourse(id);
    if (!loaded) notFound();
    return <OpeningReview tree={loaded.tree} openingId={id} name={loaded.def.name} />;
  }
  const lesson = await lessonFor(id, node);
  const loaded = await loadCourse(id);
  if (!lesson || !loaded) notFound();
  const next = lesson.nextId ? findNode(loaded.course, lesson.nextId)?.node : undefined;
  return <OpeningLesson script={lesson.script} openingId={id} nodeId={node} next={next ? { id: next.id, type: next.type } : undefined} covers={lesson.covers} />;
}
