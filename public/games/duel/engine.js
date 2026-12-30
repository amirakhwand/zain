// Duel rules: board, scoring, legal moves and the computer's play. No page
// code in here, so scripts/verify.mjs can test it.
(() => {
  "use strict";
  const ZG = (globalThis.ZG = globalThis.ZG || {});
  const SIZE = 9, RACK = 6, MID = 40, ALL_BONUS = 20;
  const BAG = "EEEEEEAAAAAIIIIOOOOUUNNNRRRTTTSSSLLDDGGBCMPFHWYVKZ";
  const VALUE = { E: 1, A: 1, I: 1, O: 1, N: 1, R: 1, T: 1, S: 1, L: 1, U: 2, D: 2, G: 2, B: 3, C: 3, M: 3, P: 3, H: 3, Y: 3, F: 4, W: 4, V: 5, K: 5, Z: 9 };
  const BONUS = {};
  [[0, 0], [0, 8], [8, 0], [8, 8]].forEach(([r, c]) => (BONUS[r * 9 + c] = "3W"));
  [[4, 4], [0, 4], [4, 0], [4, 8], [8, 4]].forEach(([r, c]) => (BONUS[r * 9 + c] = "2W"));
  [[2, 2], [2, 6], [6, 2], [6, 6]].forEach(([r, c]) => (BONUS[r * 9 + c] = "3L"));
  [[1, 1], [1, 7], [7, 1], [7, 7], [3, 4], [4, 3], [4, 5], [5, 4], [0, 2], [0, 6], [8, 2], [8, 6], [2, 0], [6, 0], [2, 8], [6, 8]].forEach(([r, c]) => (BONUS[r * 9 + c] = "2L"));
  const inRow = (i, j) => j >= 0 && j < SIZE * SIZE && Math.floor(i / SIZE) === Math.floor(j / SIZE);
  const inCol = (i, j) => j >= 0 && j < SIZE * SIZE && i % SIZE === j % SIZE;

  // The full run of letters through cell i in one direction.
  function run(board, i, step) {
    const ok = step === 1 ? inRow : inCol; let s = i;
    while (ok(i, s - step) && board[s - step]) s -= step;
    const cells = []; for (let k = s; ok(i, k) && board[k]; k += step) cells.push(k);
    return cells;
  }

  // Check and score a move: tiles = [{ i, ch }]. Returns { error } or
  // { score, words }.
  function judge(board, tiles, valid) {
    if (!tiles.length) return { error: "Place some tiles first" };
    const b = [...board]; for (const t of tiles) { if (b[t.i]) return { error: "That square is taken" }; b[t.i] = t.ch; }
    const at = tiles.map((t) => t.i), fresh = new Set(at), row = at.every((i) => inRow(at[0], i)), col = at.every((i) => inCol(at[0], i));
    if (!row && !col) return { error: "Keep your tiles in one line" };
    const first = board.every((x) => !x);
    if (first && !fresh.has(MID)) return { error: "The first word must cover the center" };
    if (first && tiles.length < 2) return { error: "Words need at least 2 letters" };
    const main = tiles.length > 1 ? (row ? 1 : SIZE) : run(b, at[0], 1).length > 1 ? 1 : SIZE, cells = run(b, at[0], main);
    if (!at.every((i) => cells.includes(i))) return { error: "Don't leave gaps" };
    const runs = [cells, ...at.map((i) => run(b, i, main === 1 ? SIZE : 1))].filter((r) => r.length > 1);
    if (!runs.length) return { error: "Words need at least 2 letters" };
    if (!first && !runs.some((r) => r.some((i) => board[i]))) return { error: "Connect to a word on the board" };
    let score = 0; const words = [];
    for (const r of runs) {
      let s = 0, m = 1;
      for (const i of r) { const v = VALUE[b[i]], x = fresh.has(i) ? BONUS[i] : ""; s += v * (x === "2L" ? 2 : x === "3L" ? 3 : 1); if (x === "2W") m *= 2; if (x === "3W") m *= 3; }
      score += s * m; words.push(r.map((i) => b[i]).join(""));
    }
    if (tiles.length === RACK) score += ALL_BONUS;
    const bad = valid ? words.filter((w) => !valid(w)) : [];
    return bad.length ? { error: `${bad[0]} isn't in the word list`, bad, score, words } : { score, words };
  }

  // Every legal move for a rack, using only words from `vocab`.
  function moves(board, rack, vocab, valid) {
    const out = [], have = {}; for (const c of rack) have[c] = (have[c] || 0) + 1;
    const first = board.every((x) => !x);
    for (const step of [1, SIZE]) for (let l = 0; l < SIZE; l++) {
      const cells = Array.from({ length: SIZE }, (_, k) => (step === 1 ? l * SIZE + k : k * SIZE + l)), line = cells.map((i) => board[i]);
      if (first ? !cells.includes(MID) : false) continue;
      const pool = { ...have }; line.forEach((c) => { if (c) pool[c] = (pool[c] || 0) + 1; });
      // Is this line next to anything already on the board?
      if (!first && !cells.some((i) => board[i] || (step === 1 ? [i - SIZE, i + SIZE] : [inRow(i, i - 1) ? i - 1 : -1, inRow(i, i + 1) ? i + 1 : -1]).some((j) => board[j]))) continue;
      word: for (const w of vocab) {
        const cnt = {}; for (const c of w) { cnt[c] = (cnt[c] || 0) + 1; if (cnt[c] > (pool[c] || 0)) continue word; }
        for (let s = 0; s + w.length <= SIZE; s++) {
          if ((s && line[s - 1]) || line[s + w.length]) continue;
          const left = { ...have }, tiles = []; let ok = true;
          for (let k = 0; k < w.length; k++) { const c = line[s + k]; if (c) { if (c !== w[k]) { ok = false; break; } } else if (left[w[k]] > 0) { left[w[k]]--; tiles.push({ i: cells[s + k], ch: w[k] }); } else { ok = false; break; } }
          if (!ok || !tiles.length) continue;
          const j = judge(board, tiles, valid);
          if (!j.error) out.push({ tiles, score: j.score, words: j.words });
        }
      }
    }
    return out.sort((a, b) => b.score - a.score);
  }

  // The computer usually plays its best everyday word, and sometimes a lesser
  // one, so it's beatable.
  function choose(list, r) { if (!list.length) return null; return r() < 0.25 ? list[0] : list[Math.floor(r() * Math.min(30, list.length))]; }

  ZG.duel = { launch: "2026-12-29", SIZE, RACK, MID, BAG, VALUE, BONUS, ALL_BONUS, judge, moves, choose };
})();
