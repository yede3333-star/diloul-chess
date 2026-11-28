"use client";

import "@/components/lesson/lesson.css";

import { Chess, type Square } from "chess.js";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Board, type BoardMove } from "@/components/board/Board";
import { CoachBubble } from "@/components/coach/CoachBubble";
import { getEngine, type EngineLine } from "@/lib/engine/stockfish";
import { playSound } from "@/lib/sound/sounds";

/** Player moves in a game against the computer after a spar (SPEC §7.6). */
const MOVES = 10;

/**
 * "Go on against the computer" (SPEC §7.6): from the end of the opening, ten moves against Stockfish
 * at about the player's strength, to practise the middlegame plans. Then a plain verdict of the position.
 */
export function VsComputer({ fen, side, rating, onClose }: { fen: string; side: "white" | "black"; rating: number; onClose: () => void }) {
  const t = useTranslations("spar");
  const te = useTranslations("explore");
  const [pos, setPos] = useState<{ fen: string; last?: [Square, Square] }>({ fen });
  const [played, setPlayed] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [verdict, setVerdict] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      getEngine().stop();
    };
  }, []);

  const toMove = (f: string) => (f.split(" ")[1] === "w" ? "white" : "black");
  const over = new Chess(pos.fen).isGameOver();

  const describe = (l?: EngineLine) => {
    if (!l) return "";
    if (l.mate !== undefined) return te(l.mate > 0 ? "mateWhite" : "mateBlack", { n: Math.abs(l.mate) });
    const a = Math.abs(l.cp);
    if (a < 50) return te("even");
    if (a < 150) return te(l.cp > 0 ? "slightWhite" : "slightBlack");
    if (a < 400) return te(l.cp > 0 ? "clearWhite" : "clearBlack");
    return te(l.cp > 0 ? "bigWhite" : "bigBlack");
  };

  const finish = async (f: string) => {
    const r = await getEngine().analyse(f, { depth: 12, multiPv: 1 });
    if (alive.current) setVerdict(describe(r.lines[0]));
  };

  const computerMove = async (f: string) => {
    setThinking(true);
    const uci = await getEngine().play(f, rating);
    if (!alive.current || !uci || uci === "(none)") return setThinking(false);
    const game = new Chess(f);
    const m = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
    playSound(game.inCheck() ? "check" : m.captured ? "capture" : "move");
    setPos({ fen: game.fen(), last: [m.from, m.to] });
    setThinking(false);
    if (game.isGameOver()) void finish(game.fen());
  };

  // If the computer is to move at the start, it plays first.
  useEffect(() => {
    if (toMove(fen) === side) return;
    const id = window.setTimeout(() => void computerMove(fen), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per game (run)
  }, [run]);

  const onMove = (m: BoardMove) => {
    const n = played + 1;
    setPlayed(n);
    setPos({ fen: m.fenAfter, last: [m.from, m.to] });
    if (n >= MOVES || new Chess(m.fenAfter).isGameOver()) void finish(m.fenAfter);
    else void computerMove(m.fenAfter);
  };

  const again = () => {
    getEngine().stop();
    setPos({ fen });
    setPlayed(0);
    setVerdict(null);
    setThinking(false);
    setRun((r) => r + 1);
  };

  const status = verdict !== null ? (over ? t("vsOver") : t("vsDone", { verdict })) : thinking ? t("vsThinking") : played === 0 ? t("vsIntro", { count: MOVES }) : t("vsYourMove", { count: MOVES - played });

  return (
    <div className="lesson fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg" role="dialog" aria-modal="true" aria-label={t("vsTitle")}>
      <header className="flex h-14 shrink-0 items-center gap-1 px-1.5">
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg" aria-label={t("close")} onClick={onClose}>
          <X className="size-6" strokeWidth={2.5} aria-hidden="true" />
        </button>
        <h1 className="min-w-0 flex-1 truncate font-heading text-lg font-bold">{t("vsTitle")}</h1>
      </header>
      <div className="lesson-stage relative min-h-0">
        <div className="absolute inset-0 grid place-items-center">
          <div className="lesson-board relative">
            <Board fen={pos.fen} lastMove={pos.last} orientation={side} interactive={!thinking && verdict === null && !over && toMove(pos.fen) === side ? side : false} onMove={onMove} animationMs={300} />
          </div>
        </div>
      </div>
      <div className="lesson-coach flex shrink-0 flex-col px-4 pt-3">
        <CoachBubble key={status} text={status} mascotSize={44} />
      </div>
      <footer className="flex shrink-0 gap-3 px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button type="button" className="btn btn-secondary btn-lg flex-1" onClick={again}>
          {t("again")}
        </button>
        <button type="button" className="btn btn-primary btn-lg flex-1" onClick={onClose}>
          {t("close")}
        </button>
      </footer>
      <div className="lesson-spare" />
    </div>
  );
}
