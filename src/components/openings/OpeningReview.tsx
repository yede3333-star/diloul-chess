"use client";

import { Chess } from "chess.js";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Mascot } from "@/components/brand/Mascot";
import { LessonPlayer } from "@/components/lesson/LessonPlayer";
import { Link } from "@/i18n/navigation";
import { reviewScript } from "@/lib/openings/review";
import type { Bi, OpeningTree } from "@/lib/openings/types";
import { dueByOpening, dueKeys } from "@/lib/srs/due";
import { openingCardId } from "@/lib/srs/fsrs";
import { useStorage } from "@/lib/storage/StorageProvider";
import type { SrsCard } from "@/lib/storage/types";
import { useSaveSession } from "./OpeningLesson";

/** Review of one opening's due positions (SPEC §10). Waits for the stored cards, then builds the session once. */
export function OpeningReview({ tree, openingId, name }: { tree: OpeningTree; openingId: string; name: Bi }) {
  const { data, status } = useStorage();
  if (status !== "ready") return <div className="lesson fixed inset-0 bg-bg" />;
  return <Ready tree={tree} openingId={openingId} name={name} cards={data.cards} />;
}

function Ready({ tree, openingId, name, cards }: { tree: OpeningTree; openingId: string; name: Bi; cards: SrsCard[] }) {
  const t = useTranslations("lesson");
  const tg = useTranslations("lessonGen");
  const to = useTranslations("opening");
  const [session] = useState(() => {
    const due = dueByOpening(cards, Date.now()).get(openingId) ?? [];
    const hint = (fen: string, san: string): Bi => {
      const m = new Chess(fen).move(san);
      const text = m.isKingsideCastle() || m.isQueensideCastle() ? tg("hintCastle") : tg("hintPiece", { piece: m.piece });
      return { ar: text, fr: text };
    };
    const title = { ar: `${name.ar} · ${to("reviewNode")}`, fr: `${name.fr} · ${to("reviewNode")}` };
    return reviewScript(tree, dueKeys(due), { title, hint });
  });
  const [only] = useState(() => new Set([...(session?.positions ?? [])].map((k) => openingCardId(openingId, `${k} 0 1`))));
  const onComplete = useSaveSession(openingId, undefined, only);

  if (!session)
    return (
      <main className="lesson fixed inset-0 flex flex-col items-center justify-center gap-4 bg-bg px-6 text-center">
        <Mascot size={96} />
        <h1 className="font-heading text-2xl font-extrabold">{t("noReviewsTitle")}</h1>
        <p className="max-w-xs text-fg-muted">{t("noReviewsText")}</p>
        <Link href={`/openings/${openingId}`} className="btn btn-primary btn-lg">
          {t("endBack")}
        </Link>
      </main>
    );
  return <LessonPlayer script={session.script} exitHref={`/openings/${openingId}`} nextLabel={t("endBack")} onComplete={onComplete} />;
}
