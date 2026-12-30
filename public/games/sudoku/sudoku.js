(() => {
  "use strict";
  const D = ZG.sudoku, $ = (id) => document.getElementById(id), KEY = "zg-sudoku", LEVELS = ["easy", "medium", "hard"];
  const rowOf = (i) => Math.floor(i / 9), colOf = (i) => i % 9, boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
  const sees = (a, b) => a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b));
  const PEERS = Array.from({ length: 81 }, (_, i) => Array.from({ length: 81 }, (_, j) => j).filter((j) => sees(i, j)));
  let n, level = ZG.store.get("zg-sudoku-level", "easy"), givens, answer, state, cur = 0, notes = false, clock;
  if (!LEVELS.includes(level)) level = "easy";

  function solve(g) { // fewest-options-first search
    g = [...g];
    const go = () => {
      let best = -1, opts = null;
      for (let i = 0; i < 81; i++) if (!g[i]) { const o = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => !PEERS[i].some((p) => g[p] === v)); if (!opts || o.length < opts.length) { best = i; opts = o; if (o.length < 2) break; } }
      if (best < 0) return true;
      for (const v of opts) { g[best] = v; if (go()) return true; }
      g[best] = 0; return false;
    };
    go(); return g;
  }

  function load() {
    n = ZG.puzzleNo(D);
    const all = ZG.store.get(KEY, null), saved = all && all.n === n ? all : { n };
    givens = [...D.days[(n - 1) % D.days.length][LEVELS.indexOf(level)]].map(Number);
    answer = solve(givens);
    state = saved[level] || { grid: [...givens], notes: Array(81).fill(0), secs: 0, done: false, begun: false, helped: false, wrong: [], hist: [] };
    cur = givens.indexOf(0);
    document.querySelector(".zg-title span").textContent = ZG.puzzleTitle(n);
    document.querySelectorAll("#levels button").forEach((b) => { const s = b.dataset.l === level ? state : saved[b.dataset.l]; b.classList.toggle("on", b.dataset.l === level); b.setAttribute("aria-pressed", b.dataset.l === level); b.classList.toggle("solved", !!(s && s.done && !s.gaveUp)); });
    render(); if (clock) clock.reset();
  }
  function save() { const all = ZG.store.get(KEY, null), out = all && all.n === n ? all : { n }; out[level] = state; ZG.store.set(KEY, out); }

  const cells = Array.from({ length: 81 }, (_, i) => {
    const b = document.createElement("button"); b.className = "s-cell" + (colOf(i) % 3 === 2 && colOf(i) < 8 ? " r" : "") + (rowOf(i) % 3 === 2 && rowOf(i) < 8 ? " b" : ""); b.tabIndex = -1;
    b.onclick = () => { cur = i; render(); }; $("grid").append(b); return b;
  });
  const pad = Array.from({ length: 9 }, (_, k) => { const b = document.createElement("button"); b.className = "s-num"; b.innerHTML = `<b>${k + 1}</b><small></small>`; b.onclick = () => enter(k + 1); $("pad").append(b); return b; });

  function render() {
    const v = state.grid[cur];
    cells.forEach((c, i) => {
      const x = state.grid[i], clash = x && PEERS[i].some((p) => state.grid[p] === x);
      c.className = c.className.split(" ").filter((k) => ["s-cell", "r", "b"].includes(k)).join(" ") + (givens[i] ? " given" : "") + (!state.done ? (i === cur ? " cur" : v && x === v ? " same" : sees(i, cur) ? " peer" : "") : "") + (clash || state.wrong.includes(i) ? " bad" : "");
      if (x) c.textContent = x;
      else { c.innerHTML = ""; if (state.notes[i]) { const s = document.createElement("span"); s.className = "s-notes"; for (let k = 0; k < 9; k++) { const t = document.createElement("i"); t.textContent = state.notes[i] & (1 << k) ? k + 1 : ""; if (v === k + 1) t.className = "hot"; s.append(t); } c.append(s); } }
      c.setAttribute("aria-label", `Row ${rowOf(i) + 1}, column ${colOf(i) + 1}, ${x || "empty"}${givens[i] ? ", given" : ""}`);
    });
    pad.forEach((b, k) => { const left = 9 - state.grid.filter((x) => x === k + 1).length; b.lastChild.textContent = left > 0 ? left : ""; b.disabled = state.done || (left <= 0 && !notes); });
    $("notes").setAttribute("aria-pressed", notes); $("notes").classList.toggle("primary", notes); $("notes").textContent = notes ? "Notes on" : "Notes";
    ["notes", "auto", "erase", "check", "hint"].forEach((id) => ($(id).disabled = state.done));
    $("undo").disabled = state.done || !state.hist.length;
  }

  const remember = () => { state.hist.push([state.grid.map((v) => v).join(""), [...state.notes]]); if (state.hist.length > 60) state.hist.shift(); state.begun = true; };
  function set(i, v) {
    state.grid[i] = v; state.notes[i] = 0; state.wrong = state.wrong.filter((x) => x !== i);
    if (v) PEERS[i].forEach((p) => (state.notes[p] &= ~(1 << (v - 1))));
  }
  function enter(v) {
    if (state.done || givens[cur]) return;
    if (notes) { if (state.grid[cur]) return; remember(); state.notes[cur] ^= 1 << (v - 1); }
    else { if (state.grid[cur] !== v && state.grid.filter((x) => x === v).length >= 9) return ZG.toast(`All nine ${v}s are placed`); remember(); set(cur, state.grid[cur] === v ? 0 : v); }
    save(); render(); check();
  }
  function erase() { if (state.done || givens[cur] || (!state.grid[cur] && !state.notes[cur])) return; remember(); state.grid[cur] = 0; state.notes[cur] = 0; state.wrong = state.wrong.filter((x) => x !== cur); save(); render(); }
  function undo() { const h = state.hist.pop(); if (!h || state.done) return; state.grid = [...h[0]].map(Number); state.notes = h[1]; state.wrong = []; save(); render(); }

  function check() {
    if (state.grid.some((v) => !v)) return;
    if (state.grid.some((v, i) => v !== answer[i])) return ZG.toast("The grid is full, but something's not right");
    state.done = true; state.hist = [];
    const s = ZG.stats.record("sudoku-" + level, n, true, ZG.timing(state, state.helped));
    state.best = !!s.newBest; save(); render(); clock.paint();
    document.querySelector(`#levels [data-l="${level}"]`).classList.add("solved");
    ZG.confetti(); ZG.toast(`Solved${ZG.inTime(state)}!`, 2200); setTimeout(showStats, 1600);
  }

  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  function showStats() {
    $("result").innerHTML = state.done ? `<h2>Solved!</h2><div class="big">${ZG.fmt(state.secs)}</div>${state.best ? '<span class="zg-best">New best time!</span>' : ""}<p class="zg-small">${cap(level)} · ${state.helped ? "with help, so this time doesn't count toward your best" : "no help needed"}</p><div class="zg-btns"><button class="zg-btn primary" id="share">Share result</button></div>` : "";
    if (state.done) $("share").onclick = () => ZG.share(`Sudoku #${n} · ${cap(level)} solved${ZG.inTime(state)}${state.helped ? " with some help" : ""}\n${location.origin}/games/sudoku/`);
    $("stats-title").textContent = `${cap(level)} statistics`;
    $("stats").innerHTML = ZG.statsHTML(ZG.stats.load("sudoku-" + level, n), state);
    ZG.open("dlg-stats");
  }

  ZG.setup({ id: "sudoku", name: "Sudoku", helpKey: "zg-sudoku-help", stats: showStats });
  document.querySelectorAll("#levels button").forEach((b) => (b.onclick = () => { if (b.dataset.l === level) return; save(); level = b.dataset.l; ZG.store.set("zg-sudoku-level", level); load(); }));
  $("notes").onclick = () => { notes = !notes; render(); };
  $("erase").onclick = erase; $("undo").onclick = undo;
  $("auto").onclick = () => { remember(); state.grid.forEach((v, i) => { if (!v) { let m = 511; PEERS[i].forEach((p) => { if (state.grid[p]) m &= ~(1 << (state.grid[p] - 1)); }); state.notes[i] = m; } }); save(); render(); };
  $("check").onclick = () => { state.helped = true; state.wrong = state.grid.map((v, i) => i).filter((i) => state.grid[i] && state.grid[i] !== answer[i]); save(); render(); ZG.toast(state.wrong.length ? `${state.wrong.length} to fix` : "All correct so far"); };
  $("hint").onclick = () => {
    let i = state.grid[cur] === answer[cur] ? -1 : cur;
    if (i < 0) i = state.grid.findIndex((v, k) => v !== answer[k]);
    if (i < 0) return;
    remember(); state.helped = true; cur = i; set(i, answer[i]); save(); render(); check();
  };
  document.addEventListener("keydown", (e) => {
    if (ZG.keyTaken(e) || state.done) return;
    const mv = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (mv) { e.preventDefault(); cur = ((rowOf(cur) + mv[0] + 9) % 9) * 9 + ((colOf(cur) + mv[1] + 9) % 9); render(); }
    else if (/^[1-9]$/.test(e.key)) enter(+e.key);
    else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") erase();
    else if (e.key.toLowerCase() === "n" || e.key === " ") { e.preventDefault(); notes = !notes; render(); }
    else if (e.key.toLowerCase() === "u") undo();
  });
  clock = ZG.clock({ state: () => state, save });
  load(); ZG.onNewDay(D, () => n, load); ZG.tickCountdown(D);
  window.__sudoku = { get answer() { return answer; }, get state() { return state; }, get givens() { return givens; } };
})();
