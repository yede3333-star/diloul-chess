"use client";

import { Check, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { MiniBoard } from "@/components/board/MiniBoard";
import { MoveText, tokenize } from "@/components/chess/MoveText";
import { Link } from "@/i18n/navigation";
import { useStorage } from "@/lib/storage/StorageProvider";

export type LineCard = {
  index: number;
  fen: string;
  /** Where the line leaves the known ones: the opponent's move and its move number; none for the main line. */
  branch?: { san: string; n: number };
  lessons: string[];
};

/** "Lines" tab (SPEC §7.3): a mini board per line; a check when learned, a lock until its first lesson. */
export function LinesGrid({ openingId, side, lines }: { openingId: string; side: "white" | "black"; lines: LineCard[] }) {
  const t = useTranslations("lines");
  const locale = useLocale() as "ar" | "fr";
  const { data, status } = useStorage();
  const done = new Set(status === "ready" ? data.progress.filter((p) => p.course === `opening:${openingId}`).map((p) => p.nodeId) : []);
  const visible = lines.filter((l) => done.has(l.lessons[0]));
  if (status === "ready" && !visible.length) return <p className="card p-4 text-center text-fg-muted">{t("empty")}</p>;

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {lines.map((l) => {
        const open = done.has(l.lessons[0]);
        const learned = l.lessons.every((id) => done.has(id));
        const title = l.branch ? t("against", { san: l.branch.san, n: l.branch.n }) : t("mainLine");
        const body = (
          <>
            <MiniBoard fen={l.fen} orientation={side} label={title.replace(/\[\[|\]\]/g, "")} />
            <span className="text-sm font-bold leading-snug">
              <MoveText tokens={tokenize(title, locale)} />
            </span>
            <span className={`chip mt-auto self-start text-xs ${learned ? "!bg-success-soft" : ""}`}>
              {learned ? <Check className="size-3.5" aria-hidden="true" /> : !open && <Lock className="size-3.5" aria-hidden="true" />}
              {learned ? t("learned") : t("notYet")}
            </span>
          </>
        );
        return (
          <li key={l.index}>
            {open ? (
              <Link href={`/openings/${openingId}/lines/${l.index}`} className="card flex h-full flex-col gap-2 p-2.5 transition-colors hover:border-accent">
                {body}
              </Link>
            ) : (
              <div className="card flex h-full flex-col gap-2 p-2.5 opacity-55" aria-disabled="true">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
