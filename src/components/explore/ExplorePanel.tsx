"use client";

import "@/components/lesson/lesson.css";

import { Chess, type Square } from "chess.js";
import { FlipVertical2, RotateCcw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Board, type BoardMove, type BoardShape } from "@/components/board/Board";
import { San } from "@/components/chess/San";
import { BackArrow, NextArrow } from "@/components/ui/icons";
import { getEngine, type EngineLine } from "@/lib/engine/stockfish";
import { fetchExplorer, ratingsFor, type ExplorerResult } from "@/lib/openings/explorer";
import { playSound } from "@/lib/sound/sounds";
import { useStorage } from "@/lib/storage/StorageProvider";

type Step = { fen: string; lastMove?: [Square, Square]; san?: string };

const sanOf = (fen: string, uci: string) => {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }).san;
  } catch {
    return uci;
  }
};

/** A plain-words verdict for an evaluation (White's point of view). */
function useVerdict() {
  const t = useTranslations("explore");
  return (line?: EngineLine) => {
    if (!line) return "";
    if (line.mate !== undefined) return t(line.mate > 0 ? "mateWhite" : "mateBlack", { n: Math.abs(line.mate) });
    const cp = line.cp;
    const a = Math.abs(cp);
    if (a < 50) return t("even");
    if (a < 150) return t(cp > 0 ? "slightWhite" : "slightBlack");
    if (a < 400) return t(cp > 0 ? "clearWhite" : "clearBlack");
    return t(cp > 0 ? "bigWhite" : "bigBlack");
  };
}

const pawns = (l: EngineLine) => (l.mate !== undefined ? `#${Math.abs(l.mate)}` : `${l.cp > 0 ? "+" : l.cp < 0 ? "−" : ""}${(Math.abs(l.cp) / 100).toFixed(1)}`);

/**
 * "Explore this position" (Lotus-style analysis board): free moves for both sides from a position,
 * back and forward, the engine's three best moves (arrows and a plain verdict), how often players of
 * the player's level choose each one (Lichess explorer, through our server), and "play the suggested
 * reply". One screen, no scrolling. The engine loads only when this opens.
 */
export function ExplorePanel({ fen, orientation, onClose }: { fen: string; orientation: "white" | "black"; onClose: () => void }) {
  const t = useTranslations("explore");
  const verdict = useVerdict();
  const { data } = useStorage();
  const ratings = ratingsFor(data.profile?.onboardingLevel);
  const [steps, setSteps] = useState<Step[]>([{ fen }]);
  const [at, setAt] = useState(0);
  const [flip, setFlip] = useState(false);
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [explorer, setExplorer] = useState<ExplorerResult | null | undefined>(undefined);
  const current = steps[at];
  const over = useMemo(() => new Chess(current.fen).isGameOver(), [current.fen]);

  // Engine: the best three moves of the position, deepening as it thinks.
  useEffect(() => {
    const engine = getEngine();
    let alive = true;
    if (!over) void engine.analyse(current.fen, { depth: 16, multiPv: 3 }, (l) => alive && setLines(l));
    return () => {
      alive = false;
      setLines([]);
      engine.stop();
    };
  }, [current.fen, over]);

  // Explorer: how often each move is played around the player's rating.
  useEffect(() => {
    const ctrl = new AbortController();
    void fetchExplorer(current.fen, ratings, ctrl.signal).then((r) => !ctrl.signal.aborted && setExplorer(r));
    return () => {
      ctrl.abort();
      setExplorer(undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ratings is derived from the level, stable
  }, [current.fen]);

  const go = (step: Step) => {
    setSteps([...steps.slice(0, at + 1), step]);
    setAt(at + 1);
  };
  const onMove = (m: BoardMove) => go({ fen: m.fenAfter, lastMove: [m.from, m.to], san: m.san });
  const playUci = (uci: string) => {
    const game = new Chess(current.fen);
    const m = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
    playSound(game.inCheck() ? "check" : m.captured ? "capture" : "move");
    go({ fen: game.fen(), lastMove: [m.from, m.to], san: m.san });
  };

  const share = (uci: string) => {
    if (!explorer || !explorer.total) return null;
    const m = explorer.moves.find((x) => x.uci === uci);
    return m ? Math.round((100 * m.games) / explorer.total) : 0;
  };

  const shapes: BoardShape[] = lines.slice(0, 3).map((l, i) => ({ from: l.uci.slice(0, 2) as Square, to: l.uci.slice(2, 4) as Square, tone: i === 0 ? "best" : "alt" }));
  const side = flip ? (orientation === "white" ? "black" : "white") : orientation;
  const depth = lines[0]?.depth ?? 0;

  return (
    <div className="lesson fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg" role="dialog" aria-modal="true" aria-label={t("title")}>
      <header className="flex h-14 shrink-0 items-center gap-1 px-1.5">
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg" aria-label={t("close")} onClick={onClose}>
          <X className="size-6" strokeWidth={2.5} aria-hidden="true" />
        </button>
        <h1 className="min-w-0 flex-1 truncate font-heading text-lg font-bold">{t("title")}</h1>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg" aria-label={t("flip")} aria-pressed={flip} onClick={() => setFlip(!flip)}>
          <FlipVertical2 className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div className="lesson-stage relative min-h-0">
        <div className="absolute inset-0 grid place-items-center">
          <div className="lesson-board relative">
            <Board fen={current.fen} lastMove={current.lastMove} orientation={side} interactive={!over} onMove={onMove} shapes={shapes} animationMs={260} />
          </div>
        </div>
      </div>

      {/* Engine lines: fixed height, so the board never moves. */}
      <section className="explore-lines flex shrink-0 flex-col gap-1.5 px-4 pt-3" aria-label={t("engineLabel")} aria-live="polite">
        <p className="flex items-center justify-between gap-2 text-sm">
          <span className="font-bold">{over ? t("gameOver") : verdict(lines[0]) || t("thinking")}</span>
          {depth > 0 && <span className="text-xs text-fg-subtle tabular">{t("depth", { depth })}</span>}
        </p>
        {!over &&
          [0, 1, 2].map((i) => {
            const l = lines[i];
            const pct = l ? share(l.uci) : null;
            return (
              <button
                key={i}
                type="button"
                disabled={!l}
                onClick={() => l && playUci(l.uci)}
                className="flex min-h-9 items-center gap-2 rounded-sm bg-surface-2 px-3 text-start text-[15px] disabled:opacity-40"
              >
                <span className={`size-2.5 shrink-0 rounded-full ${i === 0 ? "bg-success" : "bg-info"}`} aria-hidden="true" />
                <span className="font-bold">{l ? <San san={sanOf(current.fen, l.uci)} /> : "…"}</span>
                {l && (
                  <span className="chip tabular text-xs" dir="ltr">
                    {pawns(l)}
                  </span>
                )}
                <span className="ms-auto truncate text-xs text-fg-muted">{l ? (pct === null ? (explorer === null ? t("noExplorer") : "") : pct > 0 ? t("played", { percent: pct }) : t("notPlayed")) : ""}</span>
              </button>
            );
          })}
      </section>

      <footer className="flex shrink-0 items-center gap-1.5 px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button type="button" className="btn btn-secondary size-11 shrink-0 !px-0" aria-label={t("reset")} disabled={at === 0} onClick={() => setAt(0)}>
          <RotateCcw className="size-5" aria-hidden="true" />
        </button>
        <button type="button" className="btn btn-secondary size-11 shrink-0 !px-0" aria-label={t("back")} disabled={at === 0} onClick={() => setAt(at - 1)}>
          <BackArrow />
        </button>
        <button type="button" className="btn btn-secondary size-11 shrink-0 !px-0" aria-label={t("forward")} disabled={at >= steps.length - 1} onClick={() => setAt(at + 1)}>
          <NextArrow />
        </button>
        <button type="button" className="btn btn-primary btn-lg min-w-0 flex-1 !px-2" disabled={!lines[0] || over} onClick={() => lines[0] && playUci(lines[0].uci)}>
          <span className="truncate">{t("playBest")}</span>
        </button>
      </footer>
      <div className="lesson-spare" />
    </div>
  );
}
