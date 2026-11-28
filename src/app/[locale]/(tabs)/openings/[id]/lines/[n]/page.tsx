import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LineViewer } from "@/components/openings/LineViewer";
import { OpeningHeader } from "@/components/openings/OpeningHeader";
import { BackArrow } from "@/components/ui/icons";
import { OPENING_BY_ID, OPENINGS } from "@/config/openings";
import { Link } from "@/i18n/navigation";
import { courseLines } from "@/lib/openings/course";
import { loadCourse } from "@/lib/openings/server";

export async function generateStaticParams() {
  const params: { id: string; n: string }[] = [];
  for (const def of OPENINGS.filter((o) => o.built)) {
    const loaded = await loadCourse(def.id);
    if (loaded) courseLines(loaded.course).forEach((l) => params.push({ id: def.id, n: String(l.index) }));
  }
  return params;
}

export async function generateMetadata({ params }: PageProps<"/[locale]/openings/[id]/lines/[n]">): Promise<Metadata> {
  const { id } = await params;
  const locale = (await getLocale()) as "ar" | "fr";
  const t = await getTranslations("opening.tabs");
  return { title: `${OPENING_BY_ID.get(id)?.name[locale] ?? ""} · ${t("lines")}` };
}

export default async function LinePage({ params }: PageProps<"/[locale]/openings/[id]/lines/[n]">) {
  const { id, n } = await params;
  const def = OPENING_BY_ID.get(id);
  const loaded = def ? await loadCourse(id) : null;
  const info = loaded ? courseLines(loaded.course)[Number(n)] : undefined;
  if (!def || !info) notFound();
  const t = await getTranslations("lines");
  const moves = info.line.path.map((m) => ({ san: m.san, side: m.side, freq: m.freq, eval: m.eval, note: m.note }));
  return (
    <div className="flex flex-col gap-5">
      <OpeningHeader def={def} tab="lines" />
      <Link href={`/openings/${id}/lines`} className="flex items-center gap-1.5 self-start text-sm font-semibold text-fg-muted hover:text-fg">
        <BackArrow className="size-4" />
        {t("back")}
      </Link>
      <LineViewer openingId={id} index={info.index} side={def.side} moves={moves} />
    </div>
  );
}
