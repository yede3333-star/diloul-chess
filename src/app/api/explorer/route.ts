import { Chess } from "chess.js";
import { cacheLife } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import type { ExplorerResult } from "@/lib/openings/explorer";

/**
 * Lichess opening explorer, through our server (SPEC §7.7, "Explore this position"):
 * - the Lichess token stays on the server (env LICHESS_TOKEN), never in the browser;
 * - answers are cached for days per position and rating band;
 * - a small per-address limit protects the token from abuse.
 */
const RATINGS = new Set([400, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]);
const LIMIT = 40; // requests per minute per address (one per move while exploring is plenty)
const hits = new Map<string, { n: number; reset: number }>();

function limited(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + 60_000 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  h.n++;
  return h.n > LIMIT;
}

class ExplorerError extends Error {
  constructor(public status: number) {
    super(`explorer ${status}`);
  }
}

async function explore(fen: string, ratings: string): Promise<ExplorerResult> {
  "use cache";
  cacheLife("weeks");
  const url = `https://explorer.lichess.ovh/lichess?variant=standard&speeds=blitz,rapid,classical&ratings=${ratings}&moves=12&topGames=0&recentGames=0&fen=${encodeURIComponent(fen)}`;
  const token = process.env.LICHESS_TOKEN;
  const res = await fetch(url, {
    headers: { "User-Agent": "diloul-chess (open source; github.com/yede3333-star/diloul-chess)", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  // Thrown errors are not cached: the next request tries again.
  if (!res.ok) throw new ExplorerError(res.status);
  const j = (await res.json()) as { white: number; draws: number; black: number; moves: { san: string; uci: string; white: number; draws: number; black: number }[] };
  return {
    total: j.white + j.draws + j.black,
    moves: j.moves.map((m) => ({ san: m.san, uci: m.uci, games: m.white + m.draws + m.black, white: m.white, draws: m.draws, black: m.black })),
  };
}

export async function GET(req: NextRequest) {
  const fen = req.nextUrl.searchParams.get("fen") ?? "";
  const ratings = (req.nextUrl.searchParams.get("ratings") ?? "1200,1400,1600")
    .split(",")
    .map(Number)
    .filter((r) => RATINGS.has(r));
  try {
    if (fen.length > 100) throw new Error("bad fen");
    new Chess(fen);
  } catch {
    return NextResponse.json({ error: "bad fen" }, { status: 400 });
  }
  if (!ratings.length) return NextResponse.json({ error: "bad ratings" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "slow down" }, { status: 429, headers: { "Retry-After": "60" } });

  try {
    const data = await explore(fen, ratings.join(","));
    return NextResponse.json(data, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch (e) {
    // Without a token (or when Lichess refuses), the page simply shows no frequencies.
    const status = e instanceof ExplorerError ? e.status : 500;
    return NextResponse.json({ error: "unavailable", status }, { status: 503 });
  }
}
