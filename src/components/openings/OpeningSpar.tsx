"use client";

import { Swords } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { VsComputer } from "@/components/explore/VsComputer";
import { LessonPlayer } from "@/components/lesson/LessonPlayer";
import type { LessonScript, LessonUnit } from "@/components/lesson/types";
import { drawRounds, SPAR_ROUNDS } from "@/lib/openings/lesson";
import { strengthFor } from "@/lib/openings/explorer";
import type { Bi } from "@/lib/openings/types";
import { useStorage } from "@/lib/storage/StorageProvider";
import { useSaveSession } from "./OpeningLesson";

const NOTHING = new Set<string>();

/**
 * A spar (SPEC §7.6): rounds drawn from the lines taught so far, the more common ones more often, so
 * the opponent answers like real players. Mistakes lower the cards ("Again"); then the player may go
 * on against the computer from the last position.
 */
export function OpeningSpar({ openingId, nodeId, title, color, pool }: { openingId: string; nodeId: string; title: Bi; color: "white" | "black"; pool: { units: LessonUnit[]; weights: number[] } }) {
  const { status, data } = useStorage();
  // Drawn in the browser only (random), once the stored data is there.
  if (status !== "ready") return <div className="lesson fixed inset-0 bg-bg" />;
  return <Ready openingId={openingId} nodeId={nodeId} title={title} color={color} pool={pool} rating={strengthFor(data.profile?.onboardingLevel)} />;
}

function Ready({ openingId, nodeId, title, color, pool, rating }: { openingId: string; nodeId: string; title: Bi; color: "white" | "black"; pool: { units: LessonUnit[]; weights: number[] }; rating: number }) {
  const t = useTranslations("spar");
  const tl = useTranslations("lesson");
  const [script] = useState<LessonScript>(() => {
    const units = drawRounds(pool.units, pool.weights, SPAR_ROUNDS);
    // Few lines learned yet: the same lines come back, so a spar always has at least three rounds.
    while (units.length < 3) units.push(drawRounds(pool.units, pool.weights, 1)[0]);
    return { id: `${openingId}:${nodeId}`, kind: "spar", title, orientation: color, slides: [], units, count: units.length };
  });
  const onComplete = useSaveSession(openingId, nodeId, NOTHING);
  const [vs, setVs] = useState<string | null>(null);
  return (
    <>
      <LessonPlayer
        script={script}
        exitHref={`/openings/${openingId}/spar`}
        nextLabel={tl("endBack")}
        nextHref={`/openings/${openingId}/spar`}
        onComplete={onComplete}
        endExtra={(r) =>
          r.lastFen && (
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => setVs(r.lastFen!)}>
              <Swords className="size-5" aria-hidden="true" />
              {t("vsComputer")}
            </button>
          )
        }
      />
      {vs && <VsComputer fen={vs} side={color} rating={rating} onClose={() => setVs(null)} />}
    </>
  );
}
