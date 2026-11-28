import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { OpeningHeader } from "@/components/openings/OpeningHeader";
import { SparPath } from "@/components/openings/SparPath";
import { OPENING_BY_ID, OPENINGS } from "@/config/openings";
import { summarize } from "@/lib/openings/course";
import { loadCourse } from "@/lib/openings/server";

export function generateStaticParams() {
  return OPENINGS.filter((o) => o.built).map((o) => ({ id: o.id }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/openings/[id]/spar">): Promise<Metadata> {
  const { id } = await params;
  const locale = (await getLocale()) as "ar" | "fr";
  const t = await getTranslations("opening.tabs");
  return { title: `${OPENING_BY_ID.get(id)?.name[locale] ?? ""} · ${t("spar")}` };
}

export default async function SparPage({ params }: PageProps<"/[locale]/openings/[id]/spar">) {
  const { id } = await params;
  const def = OPENING_BY_ID.get(id);
  if (!def) notFound();
  const locale = (await getLocale()) as "ar" | "fr";
  const loaded = await loadCourse(id);
  return (
    <div className="flex flex-col gap-5">
      <OpeningHeader def={def} tab="spar" />
      {loaded && <SparPath summary={summarize(loaded.course)} name={def.name[locale]} />}
    </div>
  );
}
