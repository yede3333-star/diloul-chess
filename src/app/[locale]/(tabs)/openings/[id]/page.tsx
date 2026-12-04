import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { OpeningCourse } from "@/components/openings/OpeningCourse";
import { OpeningHeader } from "@/components/openings/OpeningHeader";
import { OPENING_BY_ID, OPENINGS } from "@/config/openings";
import { summarize } from "@/lib/openings/course";
import { loadCourse } from "@/lib/openings/server";

export function generateStaticParams() {
  return OPENINGS.filter((o) => o.built).map((o) => ({ id: o.id }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/openings/[id]">): Promise<Metadata> {
  const { id } = await params;
  const locale = (await getLocale()) as "ar" | "fr";
  const def = OPENING_BY_ID.get(id);
  return { title: def?.name[locale] };
}

export default async function OpeningPage({ params }: PageProps<"/[locale]/openings/[id]">) {
  const { id } = await params;
  const loaded = await loadCourse(id);
  if (!OPENING_BY_ID.get(id)) notFound();
  const t = await getTranslations("opening");
  const locale = (await getLocale()) as "ar" | "fr";
  const def = OPENING_BY_ID.get(id)!;
  const tree = loaded?.tree;

  return (
    <div className="flex flex-col gap-5">
      <OpeningHeader def={def} tab="course" />

      {!loaded ? (
        <p className="card p-4 text-center text-fg-muted">{t("notBuilt")}</p>
      ) : (
        <>
          {tree?.idea && (
            <details className="card group p-4">
              <summary className="cursor-pointer list-none font-heading text-lg font-bold marker:hidden">{t("idea")}</summary>
              <div className="mt-3 flex flex-col gap-3 leading-relaxed">
                <p>{tree.idea[locale]}</p>
                {tree.plans && (
                  <>
                    <h3 className="font-bold">{t("plans")}</h3>
                    <ul className="list-disc ps-5">
                      {tree.plans.map((p, i) => (
                        <li key={i}>{p[locale]}</li>
                      ))}
                    </ul>
                  </>
                )}
                {tree.mistakes && (
                  <>
                    <h3 className="font-bold">{t("mistakes")}</h3>
                    <ul className="list-disc ps-5">
                      {tree.mistakes.map((p, i) => (
                        <li key={i}>{p[locale]}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </details>
          )}
          <OpeningCourse summary={summarize(loaded.course)} name={def.name[locale]} />
        </>
      )}
    </div>
  );
}
