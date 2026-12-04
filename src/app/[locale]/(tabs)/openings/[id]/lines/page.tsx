import type { Metadata } from "next";
import { Chess } from "chess.js";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LinesGrid, type LineCard } from "@/components/openings/LinesGrid";
import { OpeningHeader } from "@/components/openings/OpeningHeader";
import { OPENING_BY_ID, OPENINGS } from "@/config/openings";
import { courseLines } from "@/lib/openings/course";
import { loadCourse } from "@/lib/openings/server";

export function generateStaticParams() {
  return OPENINGS.filter((o) => o.built).map((o) => ({ id: o.id }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/openings/[id]/lines">): Promise<Metadata> {
  const { id } = await params;
  const locale = (await getLocale()) as "ar" | "fr";
  const t = await getTranslations("opening.tabs");
  return { title: `${OPENING_BY_ID.get(id)?.name[locale] ?? ""} · ${t("lines")}` };
}

export default async function LinesPage({ params }: PageProps<"/[locale]/openings/[id]/lines">) {
  const { id } = await params;
  const def = OPENING_BY_ID.get(id);
  if (!def) notFound();
  const loaded = await loadCourse(id);
  const cards: LineCard[] = loaded
    ? courseLines(loaded.course).map(({ index, line, lessons }) => {
        const game = new Chess();
        line.path.forEach((n) => game.move(n.san));
        // The opponent's move where this line leaves the ones taught before it.
        const at = line.from > 0 ? (line.path[line.from].side === "opponent" ? line.from : line.from - 1) : -1;
        return { index, fen: game.fen(), lessons, branch: at >= 0 ? { san: line.path[at].san, n: Math.floor(at / 2) + 1 } : undefined };
      })
    : [];
  return (
    <div className="flex flex-col gap-5">
      <OpeningHeader def={def} tab="lines" />
      <LinesGrid openingId={id} side={def.side} lines={cards} />
    </div>
  );
}
