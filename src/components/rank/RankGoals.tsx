"use client";

import { Info, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import type { GoalState } from "@/lib/ranks/progress";

/** "Progress to your next rank: reach every goal" (SPEC §5.3): one line per goal with its bar. */
export function RankGoals({ goals, last, help }: { goals: GoalState[]; last: boolean; help?: boolean }) {
  const t = useTranslations("rankGoals");
  if (last) return <p className="card p-4 text-center font-semibold">{t("last")}</p>;
  const label = (g: GoalState) => {
    switch (g.goal.kind) {
      case "mastery":
        return t(g.goal.side === "white" ? "masteryWhite" : "masteryBlack", { count: g.goal.count, pct: g.goal.pct });
      case "puzzlesSolved":
        return t("puzzlesSolved", { count: g.goal.count });
      case "puzzleRating":
        return t("puzzleRating", { rating: g.goal.rating });
      case "endgameSections":
        return t("endgameSections");
    }
  };
  return (
    <section className="card flex flex-col gap-3 p-4" aria-labelledby="rank-goals">
      <h2 id="rank-goals" className="font-heading text-base font-extrabold">
        {t("title")}
      </h2>
      <ul className="flex flex-col gap-3">
        {goals.map((g, i) => (
          <li key={i} className="flex items-center gap-3">
            <span className={`grid size-9 shrink-0 place-items-center rounded-full ${g.done ? "bg-success text-on-semantic" : "bg-surface-3 text-fg-muted"}`}>
              <Target className="size-5" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-[15px] leading-snug">{label(g)}</span>
              <span className="flex items-center gap-2">
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(g.value * 100)}%` }} />
                </span>
                <span className="text-xs text-fg-muted tabular" dir="ltr">
                  {g.goal.kind === "mastery" ? `${g.count}/${g.target}` : `${g.count}/${g.target}`}
                </span>
              </span>
            </span>
          </li>
        ))}
      </ul>
      {help && (
        <p className="flex gap-2 text-sm leading-relaxed text-fg-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("masteryHelp")}
        </p>
      )}
    </section>
  );
}
