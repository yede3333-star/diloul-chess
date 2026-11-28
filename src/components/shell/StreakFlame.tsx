"use client";

import { Flame, Snowflake } from "lucide-react";
import { useTranslations } from "next-intl";
import { dueByOpening } from "@/lib/srs/due";
import { dayKey } from "@/lib/storage/merge";
import { useStorage } from "@/lib/storage/StorageProvider";
import { computeStreak } from "@/lib/storage/streak";
import { useNow } from "@/lib/time/useNow";

/**
 * Streak flame (SPEC §12.4): gray until today's activity is done, then gold, with the day count.
 * A small number on it counts the reviews waiting today (SPEC §10).
 */
export function StreakFlame() {
  const t = useTranslations("streak");
  const { data, status } = useStorage();
  // "Today" is the player's day, known only in the browser (0 while prerendering).
  const now = useNow();
  const today = now ? dayKey(new Date(now), data.profile?.timezone) : null;
  const { days, doneToday, frozen } = status === "ready" && today ? computeStreak(data.activity, today) : { days: 0, doneToday: false, frozen: [] as string[] };
  // The weekly freeze kept the streak alive in the last 7 days.
  const savedThisWeek = !!today && frozen.some((d) => Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`) < 7 * 86_400_000);
  const due = status === "ready" ? [...dueByOpening(data.cards, now).values()].reduce((n, list) => n + list.length, 0) : 0;
  return (
    <span className="chip tabular relative" role="img" aria-label={`${t("label", { count: days })}${savedThisWeek ? ` · ${t("frozen")}` : ""}${due ? ` · ${t("due", { count: due })}` : ""}`}>
      <Flame className={`size-[18px] ${doneToday ? "fill-current text-accent-text" : "text-fg-subtle"}`} aria-hidden="true" />
      <span aria-hidden="true">{days}</span>
      {savedThisWeek && <Snowflake className="size-3.5 text-info" aria-hidden="true" />}
      {due > 0 && (
        <span aria-hidden="true" className="absolute -top-1.5 -end-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-extrabold leading-5 text-on-accent">
          {due > 99 ? "99+" : due}
        </span>
      )}
    </span>
  );
}
