/**
 * Stockfish 19 (lite, single-threaded WASM) in a Web Worker, loaded only when first needed
 * (public/engine, copied by scripts/copy-engine.mjs). One search at a time: starting a new one stops
 * the previous one first. Browser only.
 */

export type EngineLine = {
  /** Move in UCI ("e2e4") and the principal variation. */
  uci: string;
  pv: string[];
  /** Centipawns from White's point of view; mate in N as ±(100000 − N). */
  cp: number;
  mate?: number;
  depth: number;
};

const ENGINE_URL = "/engine/stockfish-19-lite-single.js";

type Job = { lines: Map<number, EngineLine>; whiteToMove: boolean; onInfo?: (lines: EngineLine[]) => void; resolve: (r: { lines: EngineLine[]; best: string }) => void };

class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private job: Job | null = null;
  /** Chain of searches: each waits for the previous "bestmove". */
  private chain: Promise<unknown> = Promise.resolve();
  private generation = 0;

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      const w = new Worker(ENGINE_URL);
      this.worker = w;
      let stage = 0;
      w.onerror = (e) => reject(e);
      w.onmessage = (e: MessageEvent<string>) => {
        const line = String(e.data);
        if (stage === 0 && line === "uciok") {
          stage = 1;
          w.postMessage("isready");
        } else if (stage === 1 && line === "readyok") {
          stage = 2;
          w.onmessage = (ev: MessageEvent<string>) => this.onLine(String(ev.data));
          resolve();
        }
      };
      w.postMessage("uci");
    });
    return this.ready;
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private onLine(line: string) {
    const job = this.job;
    if (!job) return;
    if (line.startsWith("info ") && line.includes(" pv ")) {
      const get = (key: string) => {
        const m = line.match(new RegExp(`\\b${key} (-?\\d+)`));
        return m ? Number(m[1]) : undefined;
      };
      const depth = get("depth") ?? 0;
      const multipv = get("multipv") ?? 1;
      const mate = get("mate");
      const cpRaw = get("cp");
      const pv = line.split(" pv ")[1].trim().split(/\s+/);
      // Scores come from the side to move: turn them to White's point of view.
      const sign = job.whiteToMove ? 1 : -1;
      const cp = mate !== undefined ? sign * Math.sign(mate) * (100000 - Math.abs(mate)) : sign * (cpRaw ?? 0);
      job.lines.set(multipv, { uci: pv[0], pv, cp, mate: mate !== undefined ? sign * mate : undefined, depth });
      job.onInfo?.(this.sorted(job));
    } else if (line.startsWith("bestmove")) {
      const best = line.split(/\s+/)[1] ?? "";
      this.job = null;
      job.resolve({ lines: this.sorted(job), best });
    }
  }

  private sorted(job: Job) {
    return [...job.lines.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
  }

  /** Runs one search after the previous one ends; a newer request makes older ones return early. */
  private search(fen: string, setup: string[], go: string, onInfo?: (lines: EngineLine[]) => void) {
    const gen = ++this.generation;
    if (this.job) this.send("stop");
    const run = this.chain.then(async () => {
      await this.start();
      if (gen !== this.generation) return { lines: [] as EngineLine[], best: "" };
      return new Promise<{ lines: EngineLine[]; best: string }>((resolve) => {
        this.job = { lines: new Map(), whiteToMove: fen.split(" ")[1] !== "b", onInfo, resolve };
        setup.forEach((c) => this.send(c));
        this.send(`position fen ${fen}`);
        this.send(go);
      });
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Best lines for the side to move (full strength). `onInfo` gets the lines as the search deepens. */
  analyse(fen: string, { depth = 16, multiPv = 3 }: { depth?: number; multiPv?: number } = {}, onInfo?: (lines: EngineLine[]) => void) {
    return this.search(fen, ["setoption name UCI_LimitStrength value false", "setoption name Skill Level value 20", `setoption name MultiPV value ${multiPv}`], `go depth ${depth}`, onInfo);
  }

  /**
   * A move at a human strength. Stockfish's UCI_Elo starts at 1320; below that, Skill Level (0–20) is used.
   */
  async play(fen: string, rating: number, movetime = 500): Promise<string> {
    const setup =
      rating >= 1320
        ? ["setoption name MultiPV value 1", "setoption name UCI_LimitStrength value true", `setoption name UCI_Elo value ${Math.min(3190, Math.round(rating))}`]
        : ["setoption name MultiPV value 1", "setoption name UCI_LimitStrength value false", `setoption name Skill Level value ${Math.max(0, Math.round((rating - 600) / 120))}`];
    const r = await this.search(fen, setup, `go movetime ${movetime}`);
    return r.best;
  }

  stop() {
    this.generation++;
    if (this.job) this.send("stop");
  }
}

let instance: Engine | null = null;
/** The shared engine (created on first use, in the browser). */
export function getEngine(): Engine {
  instance ??= new Engine();
  return instance;
}
