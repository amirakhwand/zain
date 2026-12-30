// Builds the grids for Midi (9x9), Maxi (15x15) and Mega (21x21).
//   node scripts/crossword-fill.mjs <midi|maxi|mega> <how many in total> [seed]
// Only words with a clue in scripts/content are used. Existing grids are kept
// and new ones are added after them, so the daily schedule never shifts.
// GROW=1 also allows everyday words that have no clue yet (written to
// scripts/content/needs-clues.txt), for when you want to extend the bank.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { rng, buildIndex, fill, slotsOf, validPattern } from "./lib/crossword.mjs";
import { clueBank } from "./lib/clues.mjs";

const SIZES = { midi: 9, maxi: 15, mega: 21 };
const [name, target, seed = "1"] = process.argv.slice(2);
const size = SIZES[name];
if (!size || !(+target > 0)) { console.error("usage: crossword-fill.mjs <midi|maxi|mega> <total> [seed]"); process.exit(1); }
const at = (f) => new URL("./content/" + f, import.meta.url);
const OUT = process.env.OUT || at(`crossword-${name}.json`);

const bank = clueBank();
const vocab = new Map([...bank.keys()].filter((w) => w.length <= 12).map((w) => [w, 0]));
if (process.env.GROW) {
  const wl = createRequire(import.meta.url)("wordlist-english");
  const skip = new Set((readFileSync(new URL("./blocklist.txt", import.meta.url), "utf8") + "\n" + readFileSync(at("crossword-skip.txt"), "utf8")).split(/\s+/).map((w) => w.toUpperCase()));
  const extra = existsSync(process.env.EXTRA || "") ? new Set(readFileSync(process.env.EXTRA, "utf8").split(/\s+/)) : new Set();
  for (const t of [10, 20, 35]) for (const r of ["english", "english/american"]) for (const lower of wl[`${r}/${t}`]) {
    const w = lower.toUpperCase();
    if (!/^[A-Z]{3,12}$/.test(w) || vocab.has(w) || skip.has(w)) continue;
    const plural = /[^S]S$/.test(w) && w.length > 3;
    vocab.set(w, extra.has(w) ? 0.3 : ({ 10: 5, 20: 7, 35: 11 })[t] + (plural ? 3 : 0));
  }
}
const idx = buildIndex([...vocab.keys()]);

// Patterns, in all the orientations that keep them valid.
const patterns = JSON.parse(readFileSync(at("crossword-patterns.json"), "utf8"))[name].flatMap((p) => {
  const flip = [...p].map((_, i) => p[Math.floor(i / size) * size + (size - 1 - (i % size))]).join("");
  const turn = (q) => [...q].map((_, i) => q[(i % size) * size + Math.floor(i / size)]).join("");
  return [...new Set([p, flip, turn(p), turn(flip)])];
}).filter((p) => validPattern(p, size, 12));

const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : [];
const wordsIn = (g) => slotsOf(g, size).map((s) => s.cells.map((c) => g[c]).join(""));
const usedAt = new Map(); // word -> [last grid number, times used]
const note = (g, i) => wordsIn(g).forEach((w) => usedAt.set(w, [i, (usedAt.get(w)?.[1] || 0) + 1]));
out.forEach(note);
// Don't put two forms of the same word in one grid (EAT and EATEN, CAR and CARS).
const stem = (w) => w.replace(/(IES|IED)$/, "Y").replace(/(ING|ERS|EST|ED|ER|ES|S|E|D|R|N)$/, "");
const clash = (a, b) => { const [x, y] = a.length < b.length ? [a, b] : [b, a]; return (x.length >= 3 && y.startsWith(x) && y.length - x.length <= 3 && /^(E?S|E?D|E?R|E?N|ING|LY|Y|EST|ERS|FUL)$/.test(y.slice(x.length))) || (x.length >= 4 && stem(x).length >= 3 && stem(x) === stem(y)); };
const r = rng(+seed * 7919 + out.length);
const cost = (w) => { const [last, times] = usedAt.get(w) || [-99, 0]; const gap = out.length - last; return vocab.get(w) + (gap < 8 ? (8 - gap) * 0.5 : 0) + times * 0.15; };
const weights = new Map(), seen = new Set(out), recent = [];
// BEST=n: make n grids for each one kept, and keep the one needing the fewest new clues.
const best = +(process.env.BEST || 1);
let tray = [];
const t0 = Date.now(), limit = +(process.env.SECS || 600) * 1000;
while (out.length < +target && Date.now() - t0 < limit) {
  const p = patterns[Math.floor(r() * patterns.length)];
  if (recent.includes(p)) continue;
  if (!weights.has(p)) weights.set(p, slotsOf(p, size).map(() => 1));
  const w = weights.get(p); w.forEach((x, i) => (w[i] = 1 + (x - 1) * 0.7));
  const g = fill(p, size, idx, { cost, clash, r, nodes: size === 21 ? 260 : 150, noise: 2.5, weight: w });
  if (!g || seen.has(g)) continue;
  tray.push([g, wordsIn(g).reduce((n, x) => n + vocab.get(x), 0), p]);
  if (tray.length < best) continue;
  const [pick, , pat] = tray.sort((a, b) => a[1] - b[1])[0];
  tray = [];
  out.push(pick); seen.add(pick); note(pick, out.length - 1); recent.push(pat); if (recent.length > Math.min(6, patterns.length - 2)) recent.shift();
}
writeFileSync(OUT, JSON.stringify(out, null, 0).replaceAll('","', '",\n"') + "\n");
const all = new Set(out.flatMap(wordsIn)), missing = [...all].filter((w) => !bank.has(w));
if (process.env.GROW) writeFileSync(process.env.NEEDS || at("needs-clues.txt"), missing.sort().join("\n") + "\n");
console.log(`${name}: ${out.length} grids, ${all.size} different answers, ${missing.length} still need a clue (${Math.round((Date.now() - t0) / 1000)}s)`);
