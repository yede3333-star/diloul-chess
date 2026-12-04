"use client";

import "./lesson.css";

import { Chess, type Square } from "chess.js";
import { Telescope, Volume2, VolumeX, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Board, type BoardMove, type BoardShape, type SquareMark } from "@/components/board/Board";
import { CoachBubble, type CoachTone } from "@/components/coach/CoachBubble";
import { ExplorePanel } from "@/components/explore/ExplorePanel";
import { BackArrow } from "@/components/ui/icons";
import { useRouter } from "@/i18n/navigation";
import { fenKey } from "@/lib/openings/types";
import { playSound } from "@/lib/sound/sounds";
import { useSoundOn } from "@/lib/sound/useSoundOn";
import { LessonEnd } from "./LessonEnd";
import type { Attempt } from "@/lib/srs/fsrs";
import type { LessonResult, LessonScript, Mistake, Question } from "./types";

type View = { fen: string; lastMove?: [Square, Square] };
type Bubble = { title?: string; eyebrow?: string; text: string; tone: CoachTone };
type Badge = { square: Square; ok: boolean; key: number };
/** A pause between two parts, with one button. */
type Gate = Bubble & { label: string; go: () => void };

/** The opponent answers after this pause, then its piece slides. */
const OPPONENT_DELAY = 500;
/** Short pause after a correct move before the next one. */
const AFTER_MOVE = 250;
const START = new Chess().fen();
const MAX_FIXES = 5;

/** The position before ply `k` of a line. */
function fenBefore(plies: { san: string }[], k: number) {
  const game = new Chess();
  plies.slice(0, k).forEach((p) => game.move(p.san));
  return game.fen();
}

/** The move, or null if it is not legal there (never throws while drawing). */
function moveOf(fen: string, san: string) {
  try {
    return new Chess(fen).move(san);
  } catch {
    return null;
  }
}

function soundFor(game: Chess, captured: boolean) {
  playSound(game.inCheck() ? "check" : captured ? "capture" : "move");
}

/**
 * The lesson player (SPEC §6.4): one screen, never scrolls.
 * Intro slides, then earlier mistakes to fix, then each line (unit) played from the first move until
 * a pass without mistakes; the player makes every one of their moves, the opponent's moves play by
 * themselves. Mistakes stay on the same move (hint, then arrow) and are played again at the end.
 */
export function LessonPlayer({
  script,
  warmup = [],
  exitHref = "/learn/openings",
  nextHref,
  nextLabel,
  onComplete,
  endExtra,
}: {
  script: LessonScript;
  /** Earlier mistakes of this opening to play again first. */
  warmup?: Mistake[];
  exitHref?: string;
  nextHref?: string;
  nextLabel?: string;
  onComplete?: (result: LessonResult) => void;
  /** Something more on the end screen (spar: "go on against the computer"). */
  endExtra?: (result: LessonResult) => ReactNode;
}) {
  const t = useTranslations("lesson");
  const te = useTranslations("explore");
  const ts = useTranslations("spar");
  const locale = useLocale() as "ar" | "fr";
  const router = useRouter();
  const { slides, units } = script;
  const opp = script.orientation === "white" ? "black" : "white";

  type Stage = "slide" | "warm" | "play" | "gate" | "fix" | "quiz" | "end";
  const [stage, setStage] = useState<Stage>(slides.length ? "slide" : "play");
  const [slide, setSlide] = useState(0);
  const [u, setU] = useState(0);
  const [pass, setPass] = useState(1);
  const [ply, setPly] = useState(0);
  const [fixes, setFixes] = useState<Mistake[]>([]);
  const [fixI, setFixI] = useState(0);
  const [gate, setGate] = useState<Gate | null>(null);

  const [view, setView] = useState<View>({ fen: slides.length ? START : START });
  // The latest board position, for the result (finish() may run from a timer).
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const [busy, setBusy] = useState(false);
  const [waitNext, setWaitNext] = useState(false);
  const [wrongHere, setWrongHere] = useState(0);
  const [softShown, setSoftShown] = useState(false);
  const [feedback, setFeedback] = useState<Bubble | null>(null);
  const [badge, setBadge] = useState<Badge | null>(null);
  const [sound, setSound] = useSoundOn();
  const [quit, setQuit] = useState(false);
  const [result, setResult] = useState<LessonResult | null>(null);
  const [exploring, setExploring] = useState<string | null>(null);

  // Bookkeeping that the handlers read synchronously.
  const passMistakes = useRef(0);
  const quizRight = useRef(0);
  const unitMastered = useRef<boolean[]>([]);
  const missed = useRef(new Map<string, Mistake>());
  // Every answer (position, wrong moves, hint, time), for spaced repetition.
  const attempts = useRef<Attempt[]>([]);
  const turn = useRef({ start: 0, wrong: 0, hinted: false });
  const beginTurn = () => {
    turn.current = { start: Date.now(), wrong: 0, hinted: false };
  };
  const timers = useRef<number[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Read by the flow functions below, which may run later from timers.
  const mistakesRef = useRef(0);
  const passRef = useRef(1);

  const unit = units[u];
  const current = stage === "play" ? unit?.plies[ply] : undefined;
  const learnMove = !!current?.isNew && pass === 1;

  // The lesson flow. Plain functions: they only read props, refs and state setters, so calling an
  // older copy from a timer is safe.
  function resetMoveState() {
    setWrongHere(0);
    setSoftShown(false);
    setFeedback(null);
    setWaitNext(false);
  }

  /** Plays the line from ply `k`: the opponent's moves by themselves, then waits for the player. */
  function runFrom(unitIndex: number, k: number, fen: string) {
    const plies = units[unitIndex].plies;
    if (k >= plies.length) {
      setBusy(false);
      finishPass(unitIndex);
      return;
    }
    setPly(k);
    if (plies[k].side === "user") {
      setBusy(false);
      beginTurn();
      return;
    }
    setBusy(true);
    later(() => {
      const game = new Chess(fen);
      const m = game.move(plies[k].san);
      setView({ fen: game.fen(), lastMove: [m.from, m.to] });
      setBadge(null);
      soundFor(game, !!m.captured);
      runFrom(unitIndex, k + 1, game.fen());
    }, OPPONENT_DELAY);
  }

  function startPass(unitIndex: number, n: number) {
    clearTimers();
    setStage("play");
    setGate(null);
    setU(unitIndex);
    setPass(n);
    passRef.current = n;
    setPly(0);
    resetMoveState();
    setBadge(null);
    passMistakes.current = 0;
    setView({ fen: START });
    runFrom(unitIndex, 0, START);
  }

  function finish() {
    const allMastered = units.every((_, k) => unitMastered.current[k]);
    const total = mistakesRef.current;
    let stars = script.kind !== "lesson" ? (total === 0 ? 3 : total <= 2 ? 2 : 1) : allMastered ? (total <= 2 ? 3 : 2) : 1;
    let score: LessonResult["score"];
    if (script.test) {
      const right = quizRight.current;
      const count = script.test.questions.length;
      const passed = right >= Math.ceil(count * script.test.pass);
      score = { right, total: count, passed };
      stars = !passed ? 0 : right === count ? 3 : 2;
    }
    const res: LessonResult = { stars, mistakes: total, attempts: attempts.current, score, lastFen: viewRef.current.fen };
    setResult(res);
    setStage("end");
    onComplete?.(res);
  }

  function startFixes(list: Mistake[], mode: "warm" | "fix" | "quiz") {
    clearTimers();
    setFixes(list);
    setFixI(0);
    setGate(null);
    resetMoveState();
    setStage(mode);
    setView({ fen: list[0].fen, lastMove: list[0].lastMove });
    beginTurn();
  }

  function afterUnits() {
    const list = [...missed.current.values()].slice(0, MAX_FIXES);
    if (list.length) startFixes(list, "fix");
    else finish();
  }

  function openDrillGate(unitIndex: number, n: number) {
    setStage("gate");
    const review = script.kind === "review";
    const spar = script.kind === "spar";
    setGate({
      title: spar ? ts("title") : t(review ? "reviewTitle" : "drillTitle"),
      text: spar
        ? ts("roundText", { n: unitIndex + 1, total: units.length })
        : review
          ? t("reviewText", { n: unitIndex + 1, total: units.length })
          : t("drillText", { n, max: units[unitIndex].maxPasses }),
      tone: "default",
      label: t("start"),
      go: () => startPass(unitIndex, n),
    });
  }

  function startUnit(unitIndex: number) {
    if (units[unitIndex].learn) startPass(unitIndex, 1);
    else openDrillGate(unitIndex, 1);
  }

  function nextUnit(unitIndex: number) {
    if (unitIndex + 1 < units.length) startUnit(unitIndex + 1);
    else afterUnits();
  }

  /** End of a pass: say what happens next. */
  function finishPass(unitIndex: number) {
    const un = units[unitIndex];
    const n = passRef.current;
    const clean = passMistakes.current === 0;
    const decide = () => {
      if (!un.learn) {
        unitMastered.current[unitIndex] = clean && unitMastered.current[unitIndex] !== false;
        if (n < un.maxPasses) return openDrillGate(unitIndex, n + 1);
        return nextUnit(unitIndex);
      }
      setStage("gate");
      if (clean && n >= un.minPasses) {
        unitMastered.current[unitIndex] = true;
        playSound("success");
        setGate({ title: t("cleanTitle"), text: t("cleanText"), tone: "success", label: t("continue"), go: () => nextUnit(unitIndex) });
      } else if (n < un.maxPasses) {
        setGate({ title: t("againTitle"), text: t("againText", { n: n + 1, max: un.maxPasses }), tone: "default", label: t("start"), go: () => startPass(unitIndex, n + 1) });
      } else {
        setGate({ title: t("limitTitle"), text: t("limitText"), tone: "default", label: t("continue"), go: () => nextUnit(unitIndex) });
      }
    };
    // Something to say about the line itself, once, after the learning pass.
    if (un.learn && n === 1 && un.end) {
      setStage("gate");
      setGate({ text: un.end[locale], tone: "default", label: t("continue"), go: decide });
    } else decide();
  }

  /** After the slides (or at once): earlier mistakes, then the first unit. */
  function begin() {
    if (script.test) {
      // "This is easy for me": say what the test is, then the questions.
      const questions = script.test.questions;
      setStage("gate");
      setGate({
        title: t("testTitle"),
        text: t("testText", { total: questions.length, need: Math.ceil(questions.length * script.test.pass) }),
        tone: "default",
        label: t("start"),
        go: () => startFixes(questions, "quiz"),
      });
    } else if (warmup.length) startFixes(warmup.slice(0, MAX_FIXES), "warm");
    else startUnit(0);
  }

  // Start: the first slide's pieces slide in from the start position; otherwise begin at once.
  // Cancelled as soon as the player moves on (a fast tap on "Next" must not be undone).
  const started = useRef(false);
  const startTimer = useRef<number | undefined>(undefined);
  const beginRef = useRef(begin);
  useEffect(() => {
    beginRef.current = begin;
  });
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startTimer.current = window.setTimeout(() => (slides.length ? setView({ fen: slides[0].fen }) : beginRef.current()), slides.length ? 450 : 30);
    return () => {
      window.clearTimeout(startTimer.current);
      started.current = false;
    };
  }, [slides]);

  const goSlide = (n: number) => {
    window.clearTimeout(startTimer.current);
    if (n >= slides.length) return begin();
    setSlide(n);
    setView({ fen: slides[n].fen });
  };

  const countMistake = (m: Mistake) => {
    passMistakes.current++;
    mistakesRef.current++;
    if (!missed.current.has(fenKey(m.fen))) missed.current.set(fenKey(m.fen), m);
  };

  const nextQuestion = () => {
    setBusy(false);
    resetMoveState();
    setBadge(null);
    if (fixI + 1 < fixes.length) {
      setFixI(fixI + 1);
      setView({ fen: fixes[fixI + 1].fen, lastMove: fixes[fixI + 1].lastMove });
      beginTurn();
    } else finish();
  };

  const onMove = (move: BoardMove): boolean | "quiet" | void => {
    // A test: one try per position, no arrow before; a wrong answer shows the right move, then goes on.
    if (stage === "quiz") {
      const q = fixes[fixI];
      if (!q || busy) return false;
      const right = move.san === q.san;
      attempts.current.push({ fen: q.fen, san: q.san, taught: false, wrong: right ? 0 : 1, hinted: false, ms: Date.now() - turn.current.start });
      setBusy(true);
      if (right) {
        quizRight.current++;
        setView({ fen: move.fenAfter, lastMove: [move.from, move.to] });
        setBadge({ square: move.to, ok: true, key: Date.now() });
        playSound("success");
        later(nextQuestion, 700);
        return;
      }
      mistakesRef.current++;
      setBadge({ square: move.to, ok: false, key: Date.now() });
      setSoftShown(true); // shows the right move's arrow
      setFeedback({ tone: "danger", title: t("wrongTitle"), text: t("testAnswer", { san: q.san }) });
      later(nextQuestion, 1600);
      return false;
    }
    // Fixing earlier mistakes: one position each.
    if (stage === "warm" || stage === "fix") {
      const m = fixes[fixI];
      if (!m || busy) return false;
      if (move.san === m.san) {
        setView({ fen: move.fenAfter, lastMove: [move.from, move.to] });
        setBadge({ square: move.to, ok: true, key: Date.now() });
        playSound("success");
        if (stage === "warm") attempts.current.push({ fen: m.fen, san: m.san, taught: false, wrong: turn.current.wrong, hinted: turn.current.hinted, ms: Date.now() - turn.current.start });
        setBusy(true);
        later(() => {
          setBusy(false);
          resetMoveState();
          setBadge(null);
          if (fixI + 1 < fixes.length) {
            setFixI(fixI + 1);
            setView({ fen: fixes[fixI + 1].fen, lastMove: fixes[fixI + 1].lastMove });
            beginTurn();
          } else if (stage === "warm") startUnit(0);
          else finish();
        }, 700);
        return;
      }
      setWrongHere((n) => n + 1);
      turn.current.wrong++;
      setBadge({ square: move.to, ok: false, key: Date.now() });
      setFeedback({ tone: "danger", title: t("wrongTitle"), text: wrongHere + 1 >= 2 ? t("followArrow") : "" });
      return false;
    }

    if (stage !== "play" || !current || current.side !== "user" || busy || waitNext) return false;
    const expected = current.san;
    if (move.san === expected) {
      attempts.current.push({
        fen: move.fenBefore,
        san: expected,
        taught: learnMove,
        wrong: turn.current.wrong,
        hinted: turn.current.hinted,
        ms: Date.now() - turn.current.start,
      });
      setView({ fen: move.fenAfter, lastMove: [move.from, move.to] });
      setBadge({ square: move.to, ok: true, key: Date.now() });
      if (learnMove) {
        later(() => playSound("success"), 160);
        const praise = t(`praise${(1 + Math.floor(Math.random() * 3)) as 1 | 2 | 3}`);
        if (current.after) {
          // An important move: say why, and wait for the player to read it.
          setFeedback({ tone: "success", title: praise, text: current.after[locale] });
          setWaitNext(true);
          return;
        }
        setFeedback({ tone: "success", title: praise, text: "" });
      }
      setBusy(true);
      later(() => {
        resetMoveState();
        runFrom(u, ply + 1, move.fenAfter);
      }, AFTER_MOVE);
      return;
    }
    // A good move, just not the one of this line: say so kindly, put the piece back, no mistake.
    if (current.soft?.includes(move.san)) {
      setSoftShown(true);
      setFeedback({ tone: "hint", title: t("softTitle"), text: t("softText", { san: expected }) });
      return "quiet";
    }
    // Wrong: the piece goes back on the same move; hint first, then the arrow.
    const n = wrongHere + 1;
    setWrongHere(n);
    turn.current.wrong++;
    const before = new Chess(move.fenBefore);
    const history = view.lastMove;
    countMistake({ fen: before.fen(), san: expected, lastMove: history });
    const key = Date.now();
    setBadge({ square: move.to, ok: false, key });
    later(() => setBadge((b) => (b?.key === key ? null : b)), 900);
    setFeedback({ tone: "danger", title: t("wrongTitle"), text: learnMove || n >= 2 ? t("followArrow") : (current.hint?.[locale] ?? "") });
    return false;
  };

  const showHint = () => {
    if (wrongHere >= 2) return;
    setWrongHere(2);
    turn.current.hinted = true;
    if (stage === "play" && current) countMistake({ fen: view.fen, san: current.san, lastMove: view.lastMove });
    setFeedback({ tone: "hint", title: t("hintTitle"), text: t("followArrow") });
  };

  const continueAfterNote = () => {
    setWaitNext(false);
    setBusy(true);
    later(() => {
      resetMoveState();
      runFrom(u, ply + 1, view.fen);
    }, AFTER_MOVE);
  };

  // Arrow and highlighted squares for the move to play.
  let shapes: BoardShape[] = [];
  let marks: Partial<Record<Square, SquareMark>> | undefined;
  const fixMove = stage === "warm" || stage === "fix" || stage === "quiz" ? fixes[fixI] : undefined;
  if (stage === "slide") shapes = slides[slide]?.shapes ?? [];
  const target =
    stage === "play" && current?.side === "user" && !busy && !waitNext
      ? { fen: fenBefore(unit.plies, ply), san: current.san }
      : fixMove && (!busy || (stage === "quiz" && softShown))
        ? { fen: fixMove.fen, san: fixMove.san }
        : null;
  if (target && (learnMove || wrongHere >= 2 || softShown)) {
    const m = moveOf(target.fen, target.san);
    if (m) {
      shapes = [{ from: m.from, to: m.to, tone: "best" }];
      if (learnMove) marks = { [m.from]: "marked-soft", [m.to]: "marked-soft" };
    }
  }

  // Slides can be flipped with a swipe (mirrored in RTL).
  const swipe = useRef<number | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    swipe.current = stage === "slide" ? e.clientX : null;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (swipe.current === null) return;
    const dx = (e.clientX - swipe.current) * (locale === "ar" ? 1 : -1);
    swipe.current = null;
    if (Math.abs(dx) < 50) return;
    if (dx > 0) goSlide(slide + 1);
    else if (slide > 0) goSlide(slide - 1);
  };

  // Progress: slides, then units (each about two passes), then the fixes.
  const parts = slides.length + units.length + 1;
  const unitFrac = unit ? Math.min(0.95, (pass - 1 + ply / Math.max(1, unit.plies.length)) / unit.minPasses) : 0;
  const progress =
    stage === "end" ? 1 : stage === "slide" ? slide / parts : stage === "warm" ? slides.length / parts : stage === "fix" ? (parts - 1 + fixI / Math.max(1, fixes.length)) / parts : (slides.length + u + unitFrac) / parts;

  // The coach's words.
  let bubble: Bubble | null = null;
  if (stage === "slide") bubble = { title: slides[slide].title[locale], eyebrow: slides[slide].label?.[locale], text: slides[slide].text[locale], tone: "default" };
  else if (stage === "gate" && gate) bubble = gate;
  else if (feedback) bubble = feedback;
  else if (stage === "quiz" && fixMove) {
    const reply = (fixMove as Question).reply;
    bubble = { title: t("testTitle"), text: reply ? t("memMove", { opp, reply }) : t("memFirst"), tone: "default" };
  } else if (stage === "warm" || stage === "fix") bubble = { title: t(stage === "warm" ? "warmTitle" : "fixTitle"), text: t(stage === "warm" ? "warmText" : "fixText"), tone: "default" };
  else if (stage === "play" && current?.side === "user") {
    if (learnMove && current.prompt) bubble = { title: current.title?.[locale], text: current.prompt[locale], tone: "default" };
    else {
      const prev = ply > 0 ? unit.plies[ply - 1] : undefined;
      bubble = { text: prev ? t("memMove", { opp, reply: prev.san }) : t("memFirst"), tone: "default" };
    }
  }

  // One footer slot, always the same height, so nothing moves.
  const quiet = (text = "") => <p className="flex min-h-14 flex-1 items-center justify-center text-center text-[15px] font-semibold text-fg-muted">{text}</p>;
  let footer: ReactNode;
  if (stage === "slide") {
    footer = (
      <button type="button" className="btn btn-primary btn-lg flex-1" onClick={() => goSlide(slide + 1)}>
        {slide === slides.length - 1 ? t("start") : t("next")}
      </button>
    );
  } else if (stage === "gate" && gate) {
    footer = (
      <button type="button" className="btn btn-primary btn-lg flex-1" onClick={gate.go}>
        {gate.label}
      </button>
    );
  } else if (waitNext) {
    footer = (
      <button type="button" className="btn btn-primary btn-lg flex-1" onClick={continueAfterNote}>
        {t("continue")}
      </button>
    );
  } else if (learnMove) {
    // The arrow says it all; this slot offers "Explore this position" (an analysis board).
    footer = (
      <button type="button" className="btn btn-secondary btn-lg flex-1" onClick={() => setExploring(view.fen)}>
        <Telescope className="size-5" aria-hidden="true" />
        {te("open")}
      </button>
    );
  } else if ((stage === "play" && current?.side === "user") || stage === "warm" || stage === "fix") {
    footer = (
      <button type="button" className="btn btn-secondary btn-lg flex-1" disabled={busy || wrongHere >= 2} onClick={showHint}>
        {t("hint")}
      </button>
    );
  } else footer = quiet();

  const exit = () => router.push(exitHref);
  const phase = stage === "end" ? "end" : stage === "gate" ? "gate" : stage === "slide" ? "slide" : busy ? "busy" : waitNext ? "read" : "move";

  return (
    <div className="lesson fixed inset-0 flex flex-col overflow-hidden bg-bg" data-phase={phase} data-pass={pass} data-unit={u}>
      <header className="flex h-14 shrink-0 items-center gap-1 px-1.5">
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          aria-label={t("close")}
          onClick={() => (stage !== "slide" && stage !== "end" ? setQuit(true) : exit())}
        >
          <X className="size-6" strokeWidth={2.5} aria-hidden="true" />
        </button>
        <div
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3"
        >
          <div className="lesson-progress h-full rounded-full bg-accent" style={{ width: `${Math.max(4, progress * 100)}%` }} />
        </div>
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          aria-label={sound ? t("soundOn") : t("soundOff")}
          aria-pressed={sound}
          onClick={() => setSound(!sound)}
        >
          {sound ? <Volume2 className="size-6" aria-hidden="true" /> : <VolumeX className="size-6" aria-hidden="true" />}
        </button>
      </header>

      {stage === "end" && result ? (
        <LessonEnd
          title={script.title[locale]}
          kind={script.kind}
          count={script.count}
          mistakes={result.mistakes}
          stars={result.stars}
          score={result.score}
          extra={endExtra?.(result)}
          nextLabel={nextLabel ?? t("continue")}
          onRetry={() => window.location.reload()}
          onNext={() => router.push(nextHref ?? exitHref)}
        />
      ) : (
        <>
          {/* Board right under the bar, the bubble right under the board, then the button.
              Spare height on tall screens goes below the button; on short screens the board shrinks. */}
          <div className="lesson-stage relative min-h-0" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
            <div className="absolute inset-0 grid place-items-center">
              <div className="lesson-board relative">
                <Board
                  fen={view.fen}
                  lastMove={view.lastMove}
                  orientation={script.orientation}
                  interactive={phase === "move" && stage !== "slide" ? script.orientation : false}
                  onMove={onMove}
                  shapes={shapes}
                  marks={marks}
                  sounds={sound}
                  animationMs={320}
                />
                {badge && <SquareBadge key={badge.key} square={badge.square} ok={badge.ok} orientation={script.orientation} />}
              </div>
            </div>
          </div>

          <div className="lesson-coach flex shrink-0 flex-col px-4 pt-3">
            {bubble && (
              <CoachBubble
                key={`${stage}-${slide}-${u}-${pass}-${ply}-${fixI}-${bubble.title ?? ""}-${bubble.text}`}
                title={bubble.title}
                eyebrow={bubble.eyebrow}
                text={bubble.text}
                tone={bubble.tone}
                mascotSize={44}
                compact={bubble.text.length + (bubble.title?.length ?? 0) > (locale === "ar" ? 120 : 150)}
              />
            )}
          </div>

          <footer className="flex shrink-0 gap-3 px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))]">
            {stage === "slide" && slide > 0 && (
              <button type="button" className="btn btn-secondary btn-lg w-14 shrink-0 !px-0" aria-label={t("back")} onClick={() => goSlide(slide - 1)}>
                <BackArrow />
              </button>
            )}
            {footer}
          </footer>
          <div className="lesson-spare" />
        </>
      )}

      {exploring && <ExplorePanel fen={exploring} orientation={script.orientation} onClose={() => setExploring(null)} />}

      {quit && (
        <div className="absolute inset-0 z-30 flex flex-col justify-end bg-overlay" onClick={(e) => e.target === e.currentTarget && setQuit(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quit-title"
            className="lesson-sheet flex flex-col gap-3 rounded-t-card bg-surface px-4 pt-5 pb-[max(16px,env(safe-area-inset-bottom))]"
          >
            <p id="quit-title" className="font-heading text-xl font-extrabold">
              {t("quitTitle")}
            </p>
            <p className="text-fg-muted">{t("quitText")}</p>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setQuit(false)} autoFocus>
              {t("quitStay")}
            </button>
            <button type="button" className="btn btn-ghost" onClick={exit}>
              {t("quitLeave")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** A ✓ / ✗ disc in the corner of a square, above the piece. */
function SquareBadge({ square, ok, orientation }: { square: Square; ok: boolean; orientation: "white" | "black" }) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = orientation === "white" ? file : 7 - file;
  const row = orientation === "white" ? 7 - rank : rank;
  return (
    <span aria-hidden="true" className={`lesson-badge ${ok ? "bg-success" : "bg-danger"}`} style={{ left: `${(col + 1) * 12.5}%`, top: `${row * 12.5}%` }}>
      {ok ? "✓" : "✗"}
    </span>
  );
}
