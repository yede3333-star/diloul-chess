"use client";

import { Chess } from "chess.js";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { LessonPlayer } from "@/components/lesson/LessonPlayer";
import type { LessonResult, LessonScript, Mistake } from "@/components/lesson/types";
import { fenKey } from "@/lib/openings/types";
import { dayKey } from "@/lib/storage/merge";
import { useStorage } from "@/lib/storage/StorageProvider";
import type { SrsCard } from "@/lib/storage/types";

const DAY = 86_400_000;
/** How many earlier mistakes open a lesson. */
const WARMUP = 3;

const cardId = (course: string, fen: string) => `mistake:${course}:${fenKey(fen)}`;

function card(course: string, m: Mistake, due: Date, reviewed?: Date): SrsCard {
  const move = new Chess(m.fen).move(m.san);
  return {
    id: cardId(course, m.fen),
    kind: "mistake",
    ref: course,
    fen: m.fen,
    answerUci: `${move.from}${move.to}${move.promotion ?? ""}`,
    fsrs: {},
    due: due.toISOString(),
    lastReview: reviewed?.toISOString(),
  };
}

/**
 * A lesson or drill of an opening course. Opens with the player's earlier mistakes in this opening
 * that are due; at the end saves the stars, today's activity and the mistakes (they come back later;
 * phase 1.3 schedules them with FSRS).
 */
export function OpeningLesson({ script, openingId, nodeId, next }: { script: LessonScript; openingId: string; nodeId: string; next?: { id: string; type: "lesson" | "drill" } }) {
  const t = useTranslations("lesson");
  const { update, data, status } = useStorage();
  const course = `opening:${openingId}`;
  const timezone = data.profile?.timezone;

  const onComplete = useCallback(
    ({ stars, missed, fixed }: LessonResult) => {
      const now = new Date();
      const missedKeys = new Set(missed.map((m) => fenKey(m.fen)));
      void update({
        progress: [{ course, nodeId, stars, completedAt: now.toISOString() }],
        activity: { [dayKey(now, timezone)]: 1 },
        cards: [
          // Missed now: back at the next lesson of this opening.
          ...missed.map((m) => card(course, m, now)),
          // Earlier mistakes played right first time: rest for a few days.
          ...fixed.filter((m) => !missedKeys.has(fenKey(m.fen))).map((m) => card(course, m, new Date(now.getTime() + 3 * DAY), now)),
        ],
      });
    },
    [update, course, nodeId, timezone],
  );

  // Wait for the stored data, so earlier mistakes can open the lesson.
  if (status !== "ready") return <div className="lesson fixed inset-0 bg-bg" />;

  return (
    <Ready
      cards={data.cards}
      course={course}
      script={script}
      exitHref={`/openings/${openingId}`}
      nextHref={next ? `/openings/${openingId}/${next.id}` : `/openings/${openingId}`}
      nextLabel={next?.type === "drill" ? t("endNext") : next ? t("continue") : t("endBack")}
      onComplete={onComplete}
    />
  );
}

/** Mounted once the data is loaded (on the device only): picks the due mistakes once, then plays. */
function Ready({ cards, course, ...props }: { cards: SrsCard[]; course: string } & Omit<Parameters<typeof LessonPlayer>[0], "warmup">) {
  const [warmup] = useState<Mistake[]>(() => {
    const now = Date.now();
    return cards
      .filter((c) => c.kind === "mistake" && c.ref === course && Date.parse(c.due) <= now)
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, WARMUP)
      .map((c) => ({ fen: c.fen, san: new Chess(c.fen).move({ from: c.answerUci.slice(0, 2), to: c.answerUci.slice(2, 4), promotion: c.answerUci[4] }).san }));
  });
  return <LessonPlayer {...props} warmup={warmup} />;
}
