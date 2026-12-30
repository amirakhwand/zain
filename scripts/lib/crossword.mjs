// Crossword construction: random symmetric block patterns, and a fast filler
// (bitset domains + constraint propagation + restarts).
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// All across/down answers of a grid, numbered the usual way. `grid` is a
// string of size*size characters with "#" for black squares.
export function slotsOf(grid, size) {
  const out = [];
  let num = 0;
  for (let i = 0; i < size * size; i++) {
    if (grid[i] === "#") continue;
    const r = Math.floor(i / size), c = i % size;
    const a = (c === 0 || grid[i - 1] === "#") && c + 1 < size && grid[i + 1] !== "#";
    const d = (r === 0 || grid[i - size] === "#") && r + 1 < size && grid[i + size] !== "#";
    if (a || d) num++;
    if (a) { const cells = []; for (let k = c; k < size && grid[r * size + k] !== "#"; k++) cells.push(r * size + k); out.push({ n: num, dir: "A", cells }); }
    if (d) { const cells = []; for (let k = r; k < size && grid[k * size + c] !== "#"; k++) cells.push(k * size + c); out.push({ n: num, dir: "D", cells }); }
  }
  return out;
}

export function validPattern(g, size, maxLen) {
  const N = size * size, at = (r, c) => r >= 0 && c >= 0 && r < size && c < size && g[r * size + c] !== "#";
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    if (!at(r, c)) continue;
    if (!at(r, c - 1)) { let k = 0; while (at(r, c + k)) k++; if (k < 3 || k > maxLen) return false; }
    if (!at(r - 1, c)) { let k = 0; while (at(r + k, c)) k++; if (k < 3 || k > maxLen) return false; }
  }
  const start = [...g].findIndex((x) => x !== "#"), seen = new Set([start]), st = [start];
  while (st.length) { const i = st.pop(), r = Math.floor(i / size), c = i % size; for (const [a, b] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) if (at(a, b) && !seen.has(a * size + b)) { seen.add(a * size + b); st.push(a * size + b); } }
  return seen.size === [...g].filter((x) => x !== "#").length;
}

// Random pattern with 180-degree symmetry. Returns null if it runs dry.
export function makePattern(size, blocks, maxLen, r) {
  const N = size * size, g = new Array(N).fill(".");
  const run = (i, step, lim) => { let k = 0, j = i + step; while (lim(j) && g[j] !== "#") { k++; j += step; } return k; };
  const okCell = (i) => {
    const row = Math.floor(i / size), col = i % size;
    const inRow = (j) => j >= 0 && j < N && Math.floor(j / size) === row, inCol = (j) => j >= 0 && j < N && j % size === col;
    return [[-1, inRow], [1, inRow], [-size, inCol], [size, inCol]].every(([s, l]) => { const k = run(i, s, l); return k === 0 || k >= 3; });
  };
  const count = () => g.reduce((s, x) => s + (x === "#"), 0);
  for (let t = 0; t < 4000 && count() < blocks; t++) {
    // aim at the longest run about half of the time, so nothing is too long
    let i = Math.floor(r() * N);
    if (r() < 0.6) {
      let best = null, bl = 0;
      for (let q = 0; q < 12; q++) {
        const j = Math.floor(r() * N); if (g[j] === "#") continue;
        const row = Math.floor(j / size), col = j % size;
        const h = 1 + run(j, 1, (x) => x < N && Math.floor(x / size) === row) + run(j, -1, (x) => x >= 0 && Math.floor(x / size) === row);
        const v = 1 + run(j, size, (x) => x < N) + run(j, -size, (x) => x >= 0);
        if (h * v > bl) { bl = h * v; best = j; }
      }
      if (best !== null) i = best;
    }
    const j = N - 1 - i;
    if (g[i] === "#") continue;
    g[i] = "#"; g[j] = "#";
    if (!okCell(i) || !okCell(j)) { g[i] = "."; g[j] = "."; }
  }
  const s = g.join("");
  return Math.abs(count() - blocks) <= 2 && validPattern(s, size, maxLen) ? s : null;
}

// Word index by length, as bitsets of "words with letter L at position P".
export function buildIndex(words) {
  const byLen = {};
  for (const w of words) (byLen[w.length] ??= []).push(w);
  const idx = {};
  for (const [len, list] of Object.entries(byLen)) {
    const L = +len, nw = Math.ceil(list.length / 32), pos = [];
    for (let p = 0; p < L; p++) { const row = []; for (let c = 0; c < 26; c++) row.push(new Uint32Array(nw)); pos.push(row); }
    list.forEach((w, i) => { for (let p = 0; p < L; p++) pos[p][w.charCodeAt(p) - 65][i >> 5] |= 1 << (i & 31); });
    const full = new Uint32Array(nw); list.forEach((_, i) => (full[i >> 5] |= 1 << (i & 31)));
    idx[L] = { list, nw, pos, full };
  }
  return idx;
}
const popcount = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

// Fill a pattern. cost(word) -> lower is better; clash(a, b) -> true when two
// answers are too alike to share a grid. Returns the filled grid or null.
export function fill(pattern, size, idx, { cost, clash, r, nodes = 3000, noise = 1, weight = null }) {
  const S = slotsOf(pattern, size);
  if (S.some((s) => !idx[s.cells.length])) return null;
  const at = new Map(); // cell -> [[slot, pos], [slot, pos]]
  S.forEach((s, i) => s.cells.forEach((c, p) => { if (!at.has(c)) at.set(c, []); at.get(c).push([i, p]); }));
  const cross = S.map((s, i) => s.cells.map((c) => at.get(c).find(([j]) => j !== i)));
  if (cross.some((x) => x.some((y) => !y))) return null;
  let budget = nodes;
  // Slots that keep causing dead ends are filled first (kept across restarts).
  const W = weight && weight.length === S.length ? weight : new Array(S.length).fill(1);
  const lettersOf = (dom, ix, p) => { let m = 0; for (let c = 0; c < 26; c++) { const b = ix.pos[p][c]; for (let k = 0; k < ix.nw; k++) if (dom[k] & b[k]) { m |= 1 << c; break; } } return m; };
  const count = (d) => { let n = 0; for (let k = 0; k < d.length; k++) n += popcount(d[k]); return n; };
  function propagate(doms, masks, queue) {
    while (queue.length) {
      const i = queue.pop(), ix = idx[S[i].cells.length];
      for (let p = 0; p < S[i].cells.length; p++) {
        const m = lettersOf(doms[i], ix, p);
        const [j, q] = cross[i][p];
        const jm = masks[j][q];
        if ((jm & m) === jm) continue;
        const nm = jm & m; if (!nm) { W[j]++; W[i]++; return false; }
        const jx = idx[S[j].cells.length], nd = new Uint32Array(jx.nw);
        for (let c = 0; c < 26; c++) if (nm & (1 << c)) { const b = jx.pos[q][c]; for (let k = 0; k < jx.nw; k++) nd[k] |= b[k]; }
        let any = 0; for (let k = 0; k < jx.nw; k++) { nd[k] &= doms[j][k]; any |= nd[k]; }
        if (!any) { W[j]++; return false; }
        doms[j] = nd;
        masks[j] = S[j].cells.map((_, x) => lettersOf(nd, jx, x));
        if (!queue.includes(j)) queue.push(j);
      }
    }
    return true;
  }
  const doms = S.map((s) => idx[s.cells.length].full), masks = S.map((s, i) => s.cells.map((_, p) => lettersOf(doms[i], idx[s.cells.length], p)));
  if (!propagate(doms, masks, S.map((_, i) => i))) return null;
  const chosen = new Array(S.length).fill(null);
  function solve(doms, masks, left) {
    if (!left) return true;
    if (--budget < 0) return false;
    let best = -1, bs = Infinity;
    for (let i = 0; i < S.length; i++) if (chosen[i] === null) { const n = count(doms[i]) / W[i]; if (n < bs) { bs = n; best = i; } }
    const ix = idx[S[best].cells.length], d = doms[best], cands = [];
    for (let k = 0; k < ix.nw; k++) { let v = d[k]; while (v) { const b = 31 - Math.clz32(v & -v); v &= v - 1; const w = ix.list[k * 32 + b]; cands.push([w, k * 32 + b, cost(w) + r() * noise]); } }
    cands.sort((a, b) => a[2] - b[2]);
    let tries = 0;
    for (const [w, id] of cands) {
      if (tries >= 10) break;
      if (chosen.some((x) => x !== null && (x === w || clash(x, w)))) continue;
      tries++;
      const nd = [...doms], nm = [...masks], one = new Uint32Array(ix.nw);
      one[id >> 5] = 1 << (id & 31); nd[best] = one; nm[best] = [...w].map((ch) => 1 << (ch.charCodeAt(0) - 65));
      chosen[best] = w;
      if (propagate(nd, nm, [best]) && solve(nd, nm, left - 1)) return true;
      chosen[best] = null;
      if (budget < 0) return false;
    }
    return false;
  }
  if (!solve(doms, masks, S.length)) return null;
  const g = [...pattern];
  S.forEach((s, i) => s.cells.forEach((c, p) => (g[c] = chosen[i][p])));
  return g.join("");
}
