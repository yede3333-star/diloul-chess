"use client";

import { Chess } from "chess.js";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { LessonPlayer } from "@/components/lesson/LessonPlayer";
import type { LessonResult, LessonScript, Mistake } from "@/components/lesson/types";
import { fenKey } from "@/lib/openings/types";
import { AGAIN, cardsAfterSession, lastRating } from "@/lib/srs/fsrs";
import { dayKey } from "@/lib/storage/merge";
import { useStorage } from "@/lib/storage/StorageProvider";
import type { SrsCard } from "@/lib/storage/types";

/** How many earlier mistakes open a lesson. */
const WARMUP = 3;

/** Positions of this opening the player missed last time (last grade "Again"), oldest first. */
export function missedPositions(cards: SrsCard[], course: string, max: number): Mistake[] {
  return cards
    .filter((c) => c.kind === "opening" && c.ref === course && lastRating(c) === AGAIN)
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, max)
    .map((c) => ({ fen: c.fen, san: new Chess(c.fen).move({ from: c.answerUci.slice(0, 2), to: c.answerUci.slice(2, 4), promotion: c.answerUci[4] }).san }));
}

/** Saves a finished session: stars of the node (if any), today's activity, graded cards and review logs. */
export function useSaveSession(openingId: string, nodeId?: string, only?: Set<string>) {
  const { update, data } = useStorage();
  const cardsRef = useRef(data.cards);
  const timezone = data.profile?.timezone;
  useEffect(() => {
    cardsRef.current = data.cards;
  }, [data.cards]);
  return useCallback(
    ({ stars, attempts }: LessonResult) => {
      const now = new Date();
      const { cards, logs } = cardsAfterSession(attempts, cardsRef.current, openingId, now, only);
      void update({
        progress: nodeId ? [{ course: `opening:${openingId}`, nodeId, stars, completedAt: now.toISOString() }] : undefined,
        activity: { [dayKey(now, timezone)]: 1 },
        cards,
        logs,
      });
    },
    [update, openingId, nodeId, timezone, only],
  );
}

/**
 * A lesson or drill of an opening course. Opens with the positions the player missed last time;
 * at the end saves the stars, today's activity, and every answer as a spaced-repetition card (FSRS).
 */
export function OpeningLesson({
  script,
  openingId,
  nodeId,
  next,
  covers,
}: {
  script: LessonScript;
  openingId: string;
  nodeId: string;
  next?: { id: string; type: "lesson" | "drill" };
  /** Test only: the section's nodes, marked done when the test passes. */
  covers?: string[];
}) {
  const t = useTranslations("lesson");
  const { data, status, update } = useStorage();
  // A test or "practise this line" is not a path node: no progress row for it (the test adds its own).
  const saveLesson = useSaveSession(openingId, script.test || nodeId.startsWith("line-") ? undefined : nodeId);
  const cardsRef = useRef(data.cards);
  useEffect(() => {
    cardsRef.current = data.cards;
  }, [data.cards]);

  // "This is easy for me": a pass opens the section (its nodes done, plus a marker that unlocks it above
  // the player's rank) and every position it covers becomes a card (wrong answers as "Again").
  const onComplete = useCallback(
    (result: LessonResult) => {
      if (!script.test || !result.score) return saveLesson(result);
      const now = new Date();
      const activity = { [dayKey(now, data.profile?.timezone)]: 1 };
      if (!result.score.passed) return void update({ activity });
      const tested = new Set(result.attempts.map((a) => fenKey(a.fen)));
      const known = script.test.positions.filter((p) => !tested.has(fenKey(p.fen))).map((p) => ({ fen: p.fen, san: p.san, taught: true, wrong: 0, hinted: false, ms: 0 }));
      const { cards, logs } = cardsAfterSession([...result.attempts, ...known], cardsRef.current, openingId, now);
      const course = `opening:${openingId}`;
      void update({
        activity,
        cards,
        logs,
        progress: [...(covers ?? []), nodeId].map((id) => ({ course, nodeId: id, stars: result.stars, completedAt: now.toISOString() })),
      });
    },
    [script.test, saveLesson, update, data.profile?.timezone, openingId, covers, nodeId],
  );

  // Wait for the stored data, so earlier mistakes can open the lesson.
  if (status !== "ready") return <div className="lesson fixed inset-0 bg-bg" />;

  return (
    <Ready
      cards={data.cards}
      course={`opening:${openingId}`}
      script={script}
      exitHref={`/openings/${openingId}`}
      nextHref={next && !script.test ? `/openings/${openingId}/${next.id}` : `/openings/${openingId}`}
      nextLabel={script.test ? t("endBack") : next?.type === "drill" ? t("endNext") : next ? t("continue") : t("endBack")}
      onComplete={onComplete}
    />
  );
}

/** Mounted once the data is loaded: picks the missed positions once, then plays. */
function Ready({ cards, course, ...props }: { cards: SrsCard[]; course: string } & Omit<Parameters<typeof LessonPlayer>[0], "warmup">) {
  const [warmup] = useState(() => missedPositions(cards, course, WARMUP));
  return <LessonPlayer {...props} warmup={warmup} />;
}
