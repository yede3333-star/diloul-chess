// Copies the in-browser chess engine (Stockfish 19 "lite, single-threaded", WASM) from node_modules to
// public/engine/, so the browser can load it as a Web Worker on demand. Runs before every build.
// Stockfish is GPL-3.0: its licence travels with the files, and the source is linked in the README.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const pkg = dirname(require.resolve("stockfish/package.json"));
const out = join(process.cwd(), "public", "engine");
mkdirSync(out, { recursive: true });
for (const f of ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"]) copyFileSync(join(pkg, "bin", f), join(out, f));
copyFileSync(join(pkg, "Copying.txt"), join(out, "COPYING.txt"));
writeFileSync(
  join(out, "README.txt"),
  "Stockfish 19 (lite, single-threaded WASM), by the Stockfish developers, packaged by Nathan Rugg (stockfish.js).\n" +
    "Licence: GNU GPL v3 (COPYING.txt). Source: https://github.com/official-stockfish/Stockfish and https://github.com/nmrugg/stockfish.js\n",
);
console.log(`engine copied to ${out}`);
