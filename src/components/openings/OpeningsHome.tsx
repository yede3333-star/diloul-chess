"use client";

import { useTranslations } from "next-intl";
import { MiniBoard } from "@/components/board/MiniBoard";
import { RankBadge } from "@/components/rank/RankBadge";
import { RankGoals } from "@/components/rank/RankGoals";
import { RankTrack } from "@/components/rank/RankTrack";
import { PrimaryAction } from "@/components/shell/PrimaryAction";
import { RANK_KEYS } from "@/config/rank-keys";
import { Link } from "@/i18n/navigation";
import { masteryOf, type MasteryPosition } from "@/lib/openings/mastery";
import { rankProgress } from "@/lib/ranks/progress";
import { dueByOpening } from "@/lib/srs/due";
import { useStorage } from "@/lib/storage/StorageProvider";
import { useNow } from "@/lib/time/useNow";

export type OpeningCard = {
  id: string;
  name: string;
  side: "white" | "black";
  group: "white" | "vs-e4" | "vs-d4";
  fen: string;
  /** Path nodes in the course; 0 when the course is not built yet. */
  total: number;
  /** Positions for mastery (SPEC §7.8); empty when not built. */
  positions: MasteryPosition[];
};

const GROUPS = [
  { group: "white", key: "white" },
  { group: "vs-e4", key: "vsE4" },
  { group: "vs-d4", key: "vsD4" },
] as const;

/**
 * Openings home (SPEC §7.1): the openings rank with its goals, my openings (mastery, reviews due
 * today), then one horizontal row per side.
 */
export function OpeningsHome({ cards }: { cards: OpeningCard[] }) {
  const t = useTranslations("openingsHome");
  const tl = useTranslations("learn");
  const tg = useTranslations("rankGoals");
  const tr = useTranslations("ranks");
  const { data, status, update } = useStorage();
  const now = useNow();
  const ready = status === "ready";

  const rank = ready ? (data.ranks.openings ?? 0) : 0;
  const due = ready ? dueByOpening(data.cards, now) : new Map();
  const dueOf = (id: string) => due.get(id)?.length ?? 0;
  const doneOf = (id: string) => (ready ? new Set(data.progress.filter((p) => p.course === `opening:${id}`).map((p) => p.nodeId)).size : 0);
  const percent = (c: OpeningCard) => (c.total ? Math.round((100 * Math.min(doneOf(c.id), c.total)) / c.total) : 0);
  const mastery = (c: OpeningCard) => (ready && c.total ? masteryOf(c.positions, data.cards, c.id, rank) : 0);

  const built = cards.filter((c) => c.total);
  const rp = rankProgress("openings", rank, { openings: built.map((c) => ({ side: c.side, mastery: mastery(c) })), puzzles: data.puzzles });

  // Most recently practised first.
  const lastAt = (id: string) => data.progress.filter((p) => p.course === `opening:${id}`).reduce((m, p) => (p.completedAt > m ? p.completedAt : m), "");
  const mine = built.filter((c) => doneOf(c.id) > 0 || dueOf(c.id) > 0).sort((a, b) => lastAt(b.id).localeCompare(lastAt(a.id)));
  const totalDue = [...due.values()].reduce((n, list) => n + list.length, 0);
  const mostDue = [...built].sort((a, b) => dueOf(b.id) - dueOf(a.id))[0];
  const ctaTarget = mine[0] ?? built[0];

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <RankTrack key={rank} rank={rank} progress={rp.progress} goalsDone={rp.goals.filter((g) => g.done).length} goalsTotal={rp.goals.length} />
        {ready && <RankGoals goals={rp.goals} last={rp.last} help />}
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="mine">
        <h2 id="mine" className="font-heading text-lg font-extrabold">
          {t("mine")}
        </h2>
        {mine.length === 0 ? (
          <p className="text-fg-muted">{t("mineEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {mine.map((c) => (
              <li key={c.id}>
                <Link href={`/openings/${c.id}`} className="card flex items-center gap-3 p-3 transition-colors hover:border-accent">
                  <MiniBoard fen={c.fen} orientation={c.side} label={c.name} className="w-16 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="truncate font-bold">{c.name}</span>
                    <Progress value={Math.round(mastery(c) * 100)} />
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted tabular">
                      <span>{t("mastery", { percent: Math.round(mastery(c) * 100) })}</span>
                      <span>{t("progress", { percent: percent(c) })}</span>
                      {dueOf(c.id) > 0 && <span className="font-bold text-accent-text">{t("due", { count: dueOf(c.id) })}</span>}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {GROUPS.map(({ group, key }) => {
        const row = cards.filter((c) => c.group === group).sort((a, b) => Number(!!b.total) - Number(!!a.total));
        return (
          <section key={group} className="flex min-w-0 flex-col gap-3" aria-labelledby={`row-${group}`}>
            <h2 id={`row-${group}`} className="font-heading text-lg font-extrabold">
              {t(key)}
            </h2>
            <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
              {row.map((c) => (
                <li key={c.id} className="w-36 shrink-0 snap-start">
                  {c.total ? (
                    <Link href={`/openings/${c.id}`} className="card flex h-full flex-col gap-2 p-2.5 transition-colors hover:border-accent">
                      <MiniBoard fen={c.fen} orientation={c.side} label={c.name} />
                      <span className="line-clamp-2 text-sm font-bold leading-snug">{c.name}</span>
                      <span className="mt-auto flex flex-col gap-1">
                        <Progress value={Math.round(mastery(c) * 100)} />
                        <span className="text-xs text-fg-muted tabular">
                          {doneOf(c.id) ? t("mastery", { percent: Math.round(mastery(c) * 100) }) : t("notStarted")}
                        </span>
                      </span>
                    </Link>
                  ) : (
                    <div className="card flex h-full flex-col gap-2 p-2.5 opacity-60" aria-disabled="true">
                      <MiniBoard fen={c.fen} orientation={c.side} label={c.name} />
                      <span className="line-clamp-2 text-sm font-bold leading-snug">{c.name}</span>
                      <span className="chip mt-auto self-start text-xs">{t("soon")}</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {totalDue > 0 && mostDue ? (
        <PrimaryAction label={t("reviewCta", { count: totalDue })} href={`/openings/${mostDue.id}/review`} />
      ) : (
        ctaTarget && <PrimaryAction label={tl("cta")} href={`/openings/${ctaTarget.id}`} />
      )}

      {/* All goals reached: celebrate, then move up a rank (SPEC §5.3). */}
      {ready && rp.done && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-overlay px-6">
          <div role="dialog" aria-modal="true" aria-labelledby="promo-title" className="card flex w-full max-w-sm flex-col items-center gap-4 p-6 text-center">
            <RankBadge rank={RANK_KEYS[rank + 1]} size={96} label={tr(RANK_KEYS[rank + 1])} />
            <h2 id="promo-title" className="font-heading text-2xl font-extrabold">
              {tg("promoTitle")}
            </h2>
            <p className="text-fg-muted">{tg("promoText", { rank: tr(RANK_KEYS[rank + 1]) })}</p>
            <button type="button" className="btn btn-primary btn-lg w-full" autoFocus onClick={() => void update({ ranks: { openings: rank + 1 } })}>
              {tg("promoCta")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Progress({ value }: { value: number }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
      <span className="block h-full rounded-full bg-accent" style={{ width: `${value}%` }} />
    </span>
  );
}
