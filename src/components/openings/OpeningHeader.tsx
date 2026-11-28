import { getLocale, getTranslations } from "next-intl/server";
import { BackArrow } from "@/components/ui/icons";
import type { OpeningDef } from "@/config/openings";
import { Link } from "@/i18n/navigation";

const TABS = [
  { tab: "course", path: "" },
  { tab: "spar", path: "/spar" },
  { tab: "lines", path: "/lines" },
] as const;

/** Opening page header (SPEC §7.3): back link, name, side, then the three tabs (Course, Spar, Lines). */
export async function OpeningHeader({ def, tab }: { def: OpeningDef; tab: (typeof TABS)[number]["tab"] }) {
  const t = await getTranslations("opening");
  const locale = (await getLocale()) as "ar" | "fr";
  return (
    <>
      <header className="flex flex-col gap-2">
        <Link href="/learn/openings" className="flex items-center gap-1.5 self-start text-sm font-semibold text-fg-muted hover:text-fg">
          <BackArrow className="size-4" />
          {t("back")}
        </Link>
        <h1 className="font-heading text-2xl font-extrabold">{def.name[locale]}</h1>
        <p className="text-fg-muted">{def.description[locale]}</p>
        <span className="chip self-start text-sm">{t(def.side === "white" ? "asWhite" : "asBlack")}</span>
      </header>

      <nav aria-label={t("tabs.label")} className="rounded-full bg-surface p-1">
        <ul className="flex gap-1">
          {TABS.map((x) => (
            <li key={x.tab} className="flex-1">
              <Link
                href={`/openings/${def.id}${x.path}`}
                aria-current={x.tab === tab ? "page" : undefined}
                className={`flex min-h-10 items-center justify-center rounded-full px-2 text-sm font-semibold transition-colors ${
                  x.tab === tab ? "bg-surface-3 text-fg" : "text-fg-muted hover:text-fg"
                }`}
              >
                {t(`tabs.${x.tab}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
