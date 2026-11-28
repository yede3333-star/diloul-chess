import { Fragment } from "react";
import { San } from "./San";

/**
 * Text with chess moves drawn as moves (piece drawing + square), e.g. "Play [[Bf4]]" or "Après Tb1".
 * - `[[...]]` marks a move in English notation (generated texts).
 * - Moves written straight in a note are found too: English letters in Arabic text, French letters
 *   (R D T F C) in French text, plus pawn moves and castling.
 */
export type Token = { move: boolean; text: string; /** Punctuation glued to a move (". ، :"), kept on its line. */ trail?: string };

const SQ = "[a-h][1-8]";
const EN = new RegExp(`(?<![\\p{L}\\d])(?:\\.\\.\\.)?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?${SQ}(?:=[QRBN])?[+#]?|[a-h]x${SQ}(?:=[QRBN])?[+#]?|${SQ}(?:=[QRBN])?[+#]?)(?![\\p{L}\\d])`, "gu");
const FR = new RegExp(`(?<![\\p{L}\\d])(?:\\.\\.\\.)?(O-O-O|O-O|[RDTFC][a-h]?[1-8]?x?${SQ}(?:=[DTFC])?[+#]?|[a-h]x${SQ}(?:=[DTFC])?[+#]?|${SQ}(?:=[DTFC])?[+#]?)(?![\\p{L}\\d])`, "gu");
const FR_TO_EN: Record<string, string> = { R: "K", D: "Q", T: "R", F: "B", C: "N" };

const toEnglish = (fr: string) => fr.replace(/^[RDTFC]/, (p) => FR_TO_EN[p]).replace(/=([DTFC])/, (_, p) => `=${FR_TO_EN[p]}`);

export function tokenize(text: string, locale: "ar" | "fr"): Token[] {
  const out: Token[] = [];
  text.split(/(\[\[[^\]]+\]\])/).forEach((part) => {
    if (!part) return;
    const marked = part.match(/^\[\[(.+)\]\]$/);
    if (marked) return out.push({ move: true, text: marked[1] });
    const re = locale === "fr" ? FR : EN;
    let last = 0;
    for (const m of part.matchAll(re)) {
      if (m.index! > last) out.push({ move: false, text: part.slice(last, m.index) });
      out.push({ move: true, text: locale === "fr" ? toEnglish(m[1]) : m[1] });
      last = m.index! + m[0].length;
    }
    if (last < part.length) out.push({ move: false, text: part.slice(last) });
  });
  // Glue punctuation right after a move to it, so a line never starts with ". " after the move.
  for (let i = 0; i < out.length - 1; i++) {
    const next = out[i + 1];
    const punct = out[i].move && !next.move ? next.text.match(/^[.,،:؛!?؟)]+/) : null;
    if (punct) {
      out[i].trail = punct[0];
      next.text = next.text.slice(punct[0].length);
    }
  }
  return out.filter((t) => t.move || t.text);
}

/** Plain text for screen readers and length checks (markers removed). */
export const plainText = (text: string) => text.replace(/\[\[|\]\]/g, "");

/** Renders the tokens; with `shown`, only the first `shown` characters (a move appears once whole). */
export function MoveText({ tokens, shown = Infinity }: { tokens: Token[]; shown?: number }) {
  // Where each token starts in the plain text.
  const size = (t: Token) => t.text.length + (t.trail?.length ?? 0);
  const starts = tokens.reduce<number[]>((acc, _, i) => [...acc, i === 0 ? 0 : acc[i - 1] + size(tokens[i - 1])], []);
  return (
    <>
      {tokens.map((t, i) => {
        const visible = Math.max(0, Math.min(size(t), shown - starts[i]));
        if (!visible) return null;
        if (t.move)
          return visible === size(t) ? (
            <span key={i} className="whitespace-nowrap">
              <San san={t.text} />
              {t.trail}
            </span>
          ) : null;
        return <Fragment key={i}>{t.text.slice(0, visible)}</Fragment>;
      })}
    </>
  );
}
