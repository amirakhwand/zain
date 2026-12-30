// Builds public/games/data/acrostic.js. For each saying, finds clued words
// whose letters, all together, are exactly the letters of the saying and whose
// first letters spell a hidden word.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { rng } from "./lib/crossword.mjs";
import { clueBank } from "./lib/clues.mjs";
const LAUNCH = "2026-12-29";
const bank = clueBank(), r = rng(20270101);
const sig = (w) => [...w].sort().join("");
const words = [...bank.keys()].filter((w) => w.length >= 3).map((w) => { const v = new Int8Array(26); for (const c of w) v[c.charCodeAt(0) - 65]++; return { w, v, s: sig(w) }; });
const byInitial = {}; words.forEach((x) => (byInitial[x.w[0]] ??= []).push(x));
const bySig = new Map(); words.forEach((x) => { if (!bySig.has(x.s)) bySig.set(x.s, []); bySig.get(x.s).push(x.w); });
const timesUsed = new Map();
const freq = new Float64Array(26); { let t = 0; for (const x of words) for (const c of x.w) { freq[c.charCodeAt(0) - 65]++; t++; } for (let i = 0; i < 26; i++) freq[i] /= t; }

function solve(saying, hidden, ms) {
  const text = saying.replace(/[^A-Z]/g, ""), own = new Set(saying.replace(/'/g, "").split(/\s+/));
  const need = new Int8Array(26); for (const c of text) need[c.charCodeAt(0) - 65]++;
  for (const c of hidden) if (--need[c.charCodeAt(0) - 65] < 0) return null;
  for (const c of hidden) need[c.charCodeAt(0) - 65]++;
  const t0 = Date.now(), picks = new Array(hidden.length).fill(null);
  const fits = (x, n, reserve) => { for (let i = 0; i < 26; i++) if (x.v[i] > n[i] - reserve[i]) return false; return true; };
  let nodes = 0;
  function go(open, n, left) {
    if (++nodes % 256 === 0 && Date.now() - t0 > ms) return false;
    const reserve = new Int8Array(26);
    if (open.length === 1) {
      let s = ""; for (let i = 0; i < 26; i++) s += String.fromCharCode(65 + i).repeat(n[i]);
      const w = (bySig.get(s) || []).find((x) => x[0] === hidden[open[0]] && !own.has(x) && !picks.includes(x));
      if (!w) return false; picks[open[0]] = w; return true;
    }
    for (const o of open) reserve[hidden.charCodeAt(o) - 65]++;
    let slot = -1, list = null;
    const avg = left / open.length;
    for (const o of open) {
      const c = hidden.charCodeAt(o) - 65; reserve[c]--;
      const l = byInitial[hidden[o]].filter((x) => x.w.length <= left - 3 * (open.length - 1) && !own.has(x.w) && !picks.includes(x.w) && fits(x, n, reserve));
      reserve[c]++;
      if (!l.length) return false;
      if (!list || l.length < list.length) { list = l; slot = o; }
    }
    // Prefer words that use up letters there are too many of, so the letters
    // left over still look like ordinary English.
    const over = [...freq].map((f, i) => Math.log((n[i] + 0.3) / (left * f + 0.3)));
    const width = open.length === 2 ? 400 : open.length === 3 ? 40 : 7;
    const ranked = list.map((x) => [x, Math.abs(x.w.length - avg) * 0.5 - [...x.w].reduce((q, c) => q + over[c.charCodeAt(0) - 65], 0) + (timesUsed.get(x.w) || 0) * 1.5 + r() * 2]).sort((a, b) => a[1] - b[1]).slice(0, width);
    for (const [x] of ranked) {
      const m = n.slice(); for (let i = 0; i < 26; i++) m[i] -= x.v[i];
      picks[slot] = x.w;
      if (go(open.filter((o) => o !== slot), m, left - x.w.length)) return true;
      picks[slot] = null;
      if (Date.now() - t0 > ms) return false;
    }
    return false;
  }
  return go([...hidden].map((_, i) => i), need, text.length) ? [...picks] : null;
}

// Solutions are kept in a file, so a rebuild gives the same puzzles.
const SOLVED = new URL("./content/acrostic-solved.json", import.meta.url);
const solved = existsSync(SOLVED) ? JSON.parse(readFileSync(SOLVED, "utf8")) : {};
const puzzles = [], failed = [];
for (const line of readFileSync(new URL("./content/acrostic.txt", import.meta.url), "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("//")) continue;
  const [saying, opts] = line.split(" = ");
  let [hidden, best] = solved[saying] || [null, null];
  if (best && best.some((w) => !bank.has(w))) best = null;
  if (!best) for (const h of opts.split(" ")) {
    const n = saying.replace(/[^A-Z]/g, "").length / h.length;
    if (n < 3.6 || n > 7.2) continue;
    for (let t = 0; t < 12 && !best; t++) best = solve(saying, h, 350);
    if (best) { hidden = h; break; }
  }
  // Otherwise any everyday word will do as the hidden one.
  const size = saying.replace(/[^A-Z]/g, "").length, have = {}; for (const c of saying) have[c] = (have[c] || 0) + 1;
  const spells = (w) => { const h = { ...have }; return [...w].every((c) => h[c]-- > 0); };
  const options = best ? [] : words.map((x) => x.w).filter((w) => w.length >= 4 && w.length <= 10 && size / w.length >= 4 && size / w.length <= 6.2 && !/[^S]S$|ED$|ING$|LY$|[EIOU]$/.test(w) && spells(w));
  for (let t = 0; t < 90 && !best && options.length; t++) { const w = options[Math.floor(r() * options.length)]; best = solve(saying, w, 300); if (best) hidden = w; }
  if (!best) { failed.push(saying); continue; }
  solved[saying] = [hidden, best];
  best.forEach((w) => timesUsed.set(w, (timesUsed.get(w) || 0) + 1));
  // Give every clue letter its own square of the saying, spread about.
  const letters = saying.replace(/[^A-Z]/g, ""), wordAt = []; let k = 0;
  for (const c of saying) { if (c === " ") k++; else if (/[A-Z]/.test(c)) wordAt.push(k); }
  const mix = rng([...saying].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)); // same layout on every rebuild
  let map = null, bestScore = Infinity;
  for (let t = 0; t < 200; t++) {
    const pool = {}; [...letters].forEach((c, i) => (pool[c] ??= []).push(i)); Object.values(pool).forEach((p) => { for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(mix() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } });
    const m = best.map((w) => [...w].map((c) => pool[c].pop()));
    const score = m.reduce((s, cells) => s + cells.length - new Set(cells.map((i) => wordAt[i])).size, 0);
    if (score < bestScore) { bestScore = score; map = m; }
  }
  puzzles.push({ saying, hidden, clues: best.map((w, i) => [w, bank.get(w)[0], map[i]]) });
}
writeFileSync(SOLVED, JSON.stringify(solved, null, 0).replaceAll(']],', ']],\n') + "\n");
// Daily order = order in the solved file; new sayings go on the end.
const rank = Object.keys(solved), order = [...puzzles].sort((a, b) => rank.indexOf(a.saying) - rank.indexOf(b.saying));
writeFileSync(new URL("../public/games/data/acrostic.js", import.meta.url), `// AUTO-GENERATED by scripts/build-acrostic.mjs. Do not edit by hand.\nwindow.ZG = window.ZG || {};\nwindow.ZG.acrostic = ${JSON.stringify({ launch: LAUNCH, puzzles: order })};\n`);
console.log(`Acrostic: ${puzzles.length} puzzles` + (failed.length ? `; no solution for: ${failed.join(" / ")}` : ""));
if (process.env.SHOW) for (const p of puzzles) console.log(p.saying, "=", p.hidden, p.clues.map((c) => c[0]).join(" "));
