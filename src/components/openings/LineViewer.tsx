"use client";

import { Chess, type Square } from "chess.js";
import { ChevronsLeft, ChevronsRight, Dumbbell, Telescope } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Board } from "@/components/board/Board";
import { MoveText, tokenize } from "@/components/chess/MoveText";
import { San } from "@/components/chess/San";
import { ExplorePanel } from "@/components/explore/ExplorePanel";
import { BackArrow, NextArrow } from "@/components/ui/icons";
import { Link } from "@/i18n/navigation";
import type { Bi } from "@/lib/openings/types";

export type ViewerMove = { san: string; side: "user" | "opponent"; freq?: number; eval?: number; note?: Bi };

const pawns = (cp: number) => (Math.abs(cp) > 90000 ? (cp > 0 ? "+M" : "−M") : `${cp > 0 ? "+" : cp < 0 ? "−" : ""}${(Math.abs(cp) / 100).toFixed(1)}`);

/**
 * Line viewer (SPEC §7.7): the board, the moves, start / back / next / end, and under the board what
 * there is to know about the move just played (its explanation, how often the opponent plays it, the
 * evaluation). Two buttons: practise this line, analyse with the engine.
 */
export function LineViewer({ openingId, index, side, moves }: { openingId: string; index: number; side: "white" | "black"; moves: ViewerMove[] }) {
  const t = useTranslations("lines");
  const locale = useLocale() as "ar" | "fr";
  const [at, setAt] = useState(moves.length);
  const [exploring, setExploring] = useState(false);

  const positions = useMemo(() => {
    const game = new Chess();
    const out: { fen: string; last?: [Square, Square] }[] = [{ fen: game.fen() }];
    for (const m of moves) {
      const r = game.move(m.san);
      out.push({ fen: game.fen(), last: [r.from, r.to] });
    }
    return out;
  }, [moves]);

  const pos = positions[at];
  const move = at > 0 ? moves[at - 1] : undefined;

  return (
    <div className="flex flex-col gap-3">
      <Board fen={pos.fen} lastMove={pos.last} orientation={side} interactive={false} sounds={false} />

      <div className="flex items-center justify-center gap-2">
        <button type="button" className="btn btn-secondary size-11 !px-0" aria-label={t("first")} disabled={at === 0} onClick={() => setAt(0)}>
          <ChevronsRight className="size-5 ltr:rotate-180" aria-hidden="true" />
        </button>
        <button type="button" className="btn btn-secondary size-11 !px-0" aria-label={t("prev")} disabled={at === 0} onClick={() => setAt(at - 1)}>
          <BackArrow />
        </button>
        <button type="button" className="btn btn-secondary size-11 !px-0" aria-label={t("next")} disabled={at === moves.length} onClick={() => setAt(at + 1)}>
          <NextArrow />
        </button>
        <button type="button" className="btn btn-secondary size-11 !px-0" aria-label={t("last")} disabled={at === moves.length} onClick={() => setAt(moves.length)}>
          <ChevronsLeft className="size-5 ltr:rotate-180" aria-hidden="true" />
        </button>
      </div>

      {/* The moves; the current one is highlighted, any of them can be opened. */}
      <ol dir="ltr" className="san flex flex-wrap gap-x-1 gap-y-1.5 rounded-md bg-surface-2 p-3 text-[15px]">
        {moves.map((m, i) => (
          <li key={i} className="flex items-center">
            {i % 2 === 0 && <span className="san-num me-1">{i / 2 + 1}.</span>}
            <button
              type="button"
              onClick={() => setAt(i + 1)}
              aria-current={at === i + 1 ? "true" : undefined}
              className={`rounded-sm px-1.5 py-0.5 ${at === i + 1 ? "bg-accent text-on-accent" : m.side === "user" ? "font-bold" : ""}`}
            >
              <San san={m.san} />
            </button>
          </li>
        ))}
      </ol>

      <section className="card flex min-h-24 flex-col gap-2 p-4" aria-live="polite">
        {!move ? (
          <p className="text-fg-muted">{t("viewerStart")}</p>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold">
                <San san={move.san} />
              </span>
              {move.eval !== undefined && (
                <span className="chip tabular text-xs" dir="ltr">
                  {pawns(move.eval)}
                </span>
              )}
            </p>
            {move.side === "opponent" && move.freq !== undefined && <p className="text-sm text-fg-muted">{t("freq", { percent: Math.round(move.freq * 100) })}</p>}
            {move.note && (
              <p className="leading-relaxed">
                <MoveText tokens={tokenize(move.note[locale], locale)} />
              </p>
            )}
          </>
        )}
      </section>

      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        <Link href={`/openings/${openingId}/line-${index}`} className="btn btn-primary">
          <Dumbbell className="size-5" aria-hidden="true" />
          {t("practice")}
        </Link>
        <button type="button" className="btn btn-secondary" onClick={() => setExploring(true)}>
          <Telescope className="size-5" aria-hidden="true" />
          {t("analyse")}
        </button>
      </div>

      {exploring && <ExplorePanel fen={pos.fen} orientation={side} onClose={() => setExploring(false)} />}
    </div>
  );
}
