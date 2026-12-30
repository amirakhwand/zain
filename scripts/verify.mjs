// Checks every scheduled puzzle on the site. Run with: npm test
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const ctx = { window: {}, console }; ctx.globalThis = ctx.window; vm.createContext(ctx);
const load = (f) => vm.runInContext(readFileSync(new URL("../public/" + f, import.meta.url), "utf8"), ctx);
let bad = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { bad++; if (bad < 40) console.error("  ✗ " + msg); } return cond; };
const done = (name, note) => console.log(`${name}: ${note}`);

// ---- Zainle: every start word reaches ZAIN in exactly par -----------------
{
  load("words.js"); load("puzzles.js");
  const { ZAIN_WORDS: W, ZAIN_PUZZLES: P } = ctx.window;
  const valid = new Set([...W.common.split(" "), ...W.extra.split(" "), W.target]), dist = new Map([[W.target, 0]]), q = [W.target];
  for (let i = 0; i < q.length; i++) for (let p = 0; p < 4; p++) for (let c = 97; c <= 122; c++) {
    const n = q[i].slice(0, p) + String.fromCharCode(c) + q[i].slice(p + 1);
    if (valid.has(n) && !dist.has(n)) { dist.set(n, dist.get(q[i]) + 1); q.push(n); }
  }
  P.days.forEach(([start, par], i) => ok(valid.has(start) && dist.get(start) === par, `Zainle #${i + 1} ${start}: par ${par}, actual ${dist.get(start)}`));
  P.unlimited.split(" ").forEach((w) => ok(dist.has(w), `Zainle practice word ${w} can't reach ZAIN`));
  done("Zainle", `${P.days.length} days`);
}

for (const f of ["mini", "clues", "midi", "maxi", "mega", "acrostic", "quads", "threads", "comb", "dictionary", "orbit", "duel-words", "sudoku", "domino"]) load(`games/data/${f}.js`);
load("games/duel/engine.js");
const ZG = ctx.window.ZG, letters = (s) => s.replace(/[^A-Z]/g, "");

// ---- Crosswords: numbering, crossings, one clue per answer ----------------
{
  const { slotsOf, validPattern } = await import("./lib/crossword.mjs");
  const leaks = (w, clue) => clue.toUpperCase().split(/[^A-Z]+/).includes(w);
  ZG.mini.order.forEach((p) => {
    const z = ZG.mini.puzzles[p], S = slotsOf(z.grid, 5).filter((s) => s.cells.length >= 3);
    ok(z.entries.length === S.length, `Mini ${p}: ${z.entries.length} entries, ${S.length} slots`);
    z.entries.forEach((e) => ok(e.clue && e.cells.map((c) => z.grid[c]).join("") === e.answer && S.some((s) => s.n === e.n && s.dir === e.dir && s.cells.join() === e.cells.join()), `Mini ${p}: ${e.n}${e.dir}`));
  });
  ok(new Set(ZG.mini.order).size === ZG.mini.puzzles.length, "Mini order repeats a puzzle");
  for (const g of ["midi", "maxi", "mega"]) {
    const D = ZG[g]; ok(new Set(D.grids).size === D.grids.length, `${g}: repeated grid`);
    D.grids.forEach((grid, i) => {
      ok(grid.length === D.size ** 2 && /^[A-Z#]+$/.test(grid) && validPattern(grid, D.size, D.size), `${g} #${i + 1}: bad grid`);
      ok([...grid].every((c, k) => (c === "#") === (grid[grid.length - 1 - k] === "#")), `${g} #${i + 1}: not symmetrical`);
      const words = slotsOf(grid, D.size).map((s) => s.cells.map((c) => grid[c]).join(""));
      ok(new Set(words).size === words.length, `${g} #${i + 1}: repeated answer`);
      words.forEach((w) => ok(ZG.clues[w], `${g} #${i + 1}: no clue for ${w}`));
    });
  }
  for (const [w, c] of Object.entries(ZG.clues)) [c].flat().forEach((x) => ok(x.length > 1 && !leaks(w, x), `Clue gives away ${w}: ${x}`));
  ok(new Date(ZG.mega.launch + "T12:00:00Z").getUTCDay() === 0, "Mega must start on a Sunday");
  done("Crosswords", `Mini ${ZG.mini.order.length}, Midi ${ZG.midi.grids.length}, Maxi ${ZG.maxi.grids.length}, Mega ${ZG.mega.grids.length}; ${Object.keys(ZG.clues).length} clued answers`);
}

// ---- Acrostic: clue letters map one-to-one onto the saying ----------------
ZG.acrostic.puzzles.forEach((p) => {
  const L = letters(p.saying), used = p.clues.flatMap((c) => c[2]);
  ok(used.length === L.length && new Set(used).size === L.length, `Acrostic "${p.saying}": squares don't match up`);
  p.clues.forEach(([w, clue, cells]) => ok(clue && cells.length === w.length && cells.every((c, i) => L[c] === w[i]), `Acrostic "${p.saying}": ${w}`));
  ok(p.clues.map((c) => c[0][0]).join("") === p.hidden, `Acrostic "${p.saying}": bonus word`);
});
done("Acrostic", `${ZG.acrostic.puzzles.length} sayings`);

// ---- Quads ----------------------------------------------------------------
ZG.quads.order.forEach((k) => { const p = ZG.quads.puzzles[k], all = p.flatMap((g) => g[1]); ok(p.length === 4 && all.length === 16 && new Set(all).size === 16 && p.every((g) => g[1].length === 4), `Quads ${k}: ${p[0][0]}`); });
done("Quads", `${ZG.quads.order.length} puzzles`);

// ---- Threads: words tile the board along touching squares -----------------
{
  const { rows: R, cols: C, days } = ZG.threads, touch = (a, b) => a !== b && Math.abs(Math.floor(a / C) - Math.floor(b / C)) <= 1 && Math.abs((a % C) - (b % C)) <= 1;
  days.forEach((d, i) => { const used = d.words.flatMap((w) => w[1]); ok(used.length === R * C && new Set(used).size === R * C && d.words.every(([w, p]) => p.length === w.length && p.every((c, k) => d.grid[c] === w[k] && (!k || touch(p[k - 1], c)))), `Threads #${i + 1}`); });
  done("Threads", `${days.length} boards`);
}

// ---- Comb -----------------------------------------------------------------
ZG.comb.days.forEach(([c, outer, list], i) => { const set = new Set(c + outer), ws = list.split(" "); ok(set.size === 7 && ws.every((w) => w.length >= 4 && w.includes(c) && [...w].every((x) => set.has(x))) && ws.some((w) => new Set(w).size === 7) && new Set(ws).size === ws.length, `Comb #${i + 1}`); });
done("Comb", `${ZG.comb.days.length} days`);

// ---- Dictionary, Orbit ----------------------------------------------------
let prev = ""; const dict = new Set(ZG.dictionary.split(" ").map((x) => (prev = prev.slice(0, parseInt(x[0], 36)) + x.slice(1))));
ok(dict.size > 70000 && dict.has("zigzag") && dict.has("at") && !dict.has("qzx"), "Dictionary didn't unpack");
ZG.orbit.days.forEach(([r, a, b], i) => {
  const rings = r.split(" "), at = {}; rings.forEach((s, k) => [...s].forEach((c) => (at[c] = k)));
  const can = (w) => dict.has(w) && [...w].every((c, k) => c in at && (!k || at[c] !== at[w[k - 1]]));
  ok(rings.length === 3 && rings.every((s) => s.length === 4) && Object.keys(at).length === 12 && can(a) && can(b) && a.slice(-1) === b[0] && new Set(a + b).size === 12, `Orbit #${i + 1}: ${a} ${b}`);
});
done("Orbit", `${ZG.orbit.days.length} days, all possible in two words`);

// ---- Sudoku: one answer each, solvable without guessing -------------------
{
  const { countSolutions, grade } = await import("./build-sudoku.mjs");
  ZG.sudoku.days.forEach((d, i) => d.forEach((p, k) => { const g = [...p].map(Number); ok(g.length === 81 && countSolutions(g) === 1, `Sudoku #${i + 1} level ${k}: not one solution`); ok(grade(g) === (k === 2 ? "hard" : "easy"), `Sudoku #${i + 1} level ${k}: graded ${grade(g)}`); }));
  done("Sudoku", `${ZG.sudoku.days.length} days x 3`);
}

// ---- Domino: the stored solution follows every rule -----------------------
ZG.domino.days.forEach((d, i) => ["easy", "medium", "hard"].forEach((l) => {
  const p = d[l], v = {}, tray = p.tray.map((t) => [...t].sort().join()).sort().join("|");
  p.solution.forEach(([a, b, x, y]) => { v[a] = x; v[b] = y; });
  const fine = p.regions.every((g) => { const x = g.cells.map((c) => v[c]), sum = x.reduce((a, b) => a + b, 0); return { sum: sum === g.v, lt: sum < g.v, gt: sum > g.v, eq: new Set(x).size === 1, ne: new Set(x).size === x.length, none: true }[g.t]; });
  ok(fine && Object.keys(v).length === p.cells.length && p.solution.map((s) => [s[2], s[3]].sort().join()).sort().join("|") === tray, `Domino #${i + 1} ${l}`);
}));
done("Domino", `${ZG.domino.days.length} days x 3`);

// ---- Duel: rules, scoring, and full computer-vs-computer games ------------
{
  const E = ZG.duel, valid = (w) => dict.has(w.toLowerCase()), bot = ZG.duelWords.toUpperCase().split(" "), empty = Array(81).fill("");
  const put = (word, at, step = 1) => [...word].map((ch, k) => ({ i: at + k * step, ch }));
  ok(E.BAG.length === 50 && [...E.BAG].every((c) => E.VALUE[c]), "Duel bag");
  ok(bot.every(valid), "Duel: the computer knows a word that isn't in the dictionary");
  ok(E.judge(empty, put("CAT", 0), valid).error, "Duel: first word must cover the center");
  ok(E.judge(empty, put("CAT", 39), valid).score === 18, "Duel: CAT through the center scores (3x2 + 1 + 1x2) x 2");
  const b = [...empty]; put("CAT", 39).forEach((t) => (b[t.i] = t.ch));
  ok(E.judge(b, put("DOG", 0), valid).error, "Duel: words must connect");
  ok(E.judge(b, [{ i: 42, ch: "S" }], valid).score === 6, "Duel: CATS scores 6");
  ok(E.judge(b, [{ i: 42, ch: "X" }], valid).error, "Duel: CATX isn't a word");
  ok(E.judge(b, [{ i: 38, ch: "S" }, { i: 43, ch: "S" }], valid).error, "Duel: gaps aren't allowed");
  ok(E.judge(b, [{ i: 0, ch: "A" }, { i: 10, ch: "S" }], valid).error, "Duel: tiles must be in one line");
  const { rng } = await import("./lib/crossword.mjs"); const totals = [];
  for (let g = 0; g < 6; g++) {
    const r = rng(g + 5), bag = [...E.BAG].map((c) => [c, r()]).sort((x, y) => x[1] - y[1]).map((x) => x[0]), racks = [bag.splice(0, 6), bag.splice(0, 6)], score = [0, 0]; let board = [...empty], turn = 0, passes = 0;
    while (racks.every((x) => x.length) && passes < 4) {
      const m = E.choose(E.moves(board, racks[turn], bot, valid), r);
      if (m) {
        const j = E.judge(board, m.tiles, valid); ok(!j.error && j.score === m.score, "Duel: the computer made an illegal move");
        m.tiles.forEach((t) => { board[t.i] = t.ch; const k = racks[turn].indexOf(t.ch); ok(k >= 0, "Duel: played a tile it didn't have"); racks[turn].splice(k, 1); });
        racks[turn].push(...bag.splice(0, m.tiles.length)); score[turn] += m.score; passes = 0;
      } else passes++;
      turn = 1 - turn;
    }
    for (const step of [1, 9]) for (let l = 0; l < 9; l++) Array.from({ length: 9 }, (_, k) => board[step === 1 ? l * 9 + k : k * 9 + l] || " ").join("").split(" ").filter((w) => w.length > 1).forEach((w) => ok(valid(w), `Duel: ${w} ended up on the board`));
    totals.push(score.join("-"));
  }
  done("Duel", `6 full test games (${totals.join(", ")})`);
}

// ---- "No more new puzzles" starts on the right day ------------------------
{
  const src = readFileSync(new URL("../public/games/common.js", import.meta.url), "utf8");
  const real = { zainle: ctx.window.ZAIN_PUZZLES.days, mini: ZG.mini.order, quads: ZG.quads.order, midi: ZG.midi.grids, maxi: ZG.maxi.grids, mega: ZG.mega.grids, acrostic: ZG.acrostic.puzzles, threads: ZG.threads.days, comb: ZG.comb.days, orbit: ZG.orbit.days, sudoku: ZG.sudoku.days, domino: ZG.domino.days };
  for (const [g, list] of Object.entries(real)) { const m = src.match(new RegExp(`id: "${g}", name: "\\w+", total: (\\d+)`)); ok(m && +m[1] === list.length, `${g}: total in ZG.GAMES is ${m && m[1]}, but there are ${list.length} puzzles`); }
}

// ---- Pages: every file a page asks for exists -----------------------------
for (const g of ["", "zainle/", ...["mini", "midi", "maxi", "mega", "acrostic", "quads", "threads", "comb", "orbit", "duel", "sudoku", "domino", "facets"].map((x) => `games/${x}/`)]) {
  const html = readFileSync(new URL(`../public/${g}index.html`, import.meta.url), "utf8");
  for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]*)/g)) { const f = m[1].endsWith("/") ? m[1] + "index.html" : m[1]; ok(existsSync(new URL("../public" + f, import.meta.url)), `/${g} links to missing ${f}`); }
}

console.log(bad ? `\n${bad} problems` : `\nOK: ${checks.toLocaleString()} checks passed.`);
process.exit(bad ? 1 : 0);
