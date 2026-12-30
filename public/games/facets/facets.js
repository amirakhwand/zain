(() => {
  "use strict";
  // The board is made from the puzzle number, so there's no data file. Every
  // pattern appears an even number of times and each match removes two, so
  // there is always a next match: a perfect, unbroken chain is always possible.
  const D = { launch: "2026-12-29" }, $ = (id) => document.getElementById(id), KEY = "zg-facets", COLS = 5, N = 30;
  const PALETTES = [
    ["#264653", "#2a9d8f", "#e9c46a", "#f4a261", "#e76f51", "#8ab17d"], ["#5f0f40", "#9a031e", "#fb8b24", "#e36414", "#0f7c8a", "#f2c14e"],
    ["#355070", "#6d597a", "#b56576", "#e56b6f", "#eaac8b", "#58a4b0"], ["#1b4965", "#5fa8d3", "#8d5a97", "#ffb703", "#fb5607", "#62b6cb"],
    ["#3d348b", "#7678ed", "#f7b801", "#f18701", "#f35b04", "#43aa8b"],
  ];
  // Three layers: a backdrop, a band and a gem in the middle, six of each.
  const BACK = [
    (c) => `<path d="M0 0H60L0 60z" fill="${c}"/>`, (c) => `<path d="M0 0h60v18H0zM0 42h60v18H0z" fill="${c}"/>`,
    (c) => `<path d="M0 0h22L0 22zM60 0v22L38 0zM60 60H38l22-22zM0 60V38l22 22z" fill="${c}"/>`, (c) => `<path d="M0 0h12v60H0zM24 0h12v60H24zM48 0h12v60H48z" fill="${c}"/>`,
    (c) => `<path d="M0 0h30v30H0zM30 30h30v30H30z" fill="${c}"/>`, (c) => `<g fill="${c}"><circle cx="8" cy="8" r="6"/><circle cx="52" cy="8" r="6"/><circle cx="8" cy="52" r="6"/><circle cx="52" cy="52" r="6"/><circle cx="30" cy="6" r="4"/><circle cx="30" cy="54" r="4"/><circle cx="6" cy="30" r="4"/><circle cx="54" cy="30" r="4"/></g>`,
  ];
  const BAND = [
    (c) => `<circle cx="30" cy="30" r="19" fill="none" stroke="${c}" stroke-width="6"/>`, (c) => `<rect x="13" y="13" width="34" height="34" fill="none" stroke="${c}" stroke-width="6"/>`,
    (c) => `<path d="M30 7L53 30 30 53 7 30z" fill="none" stroke="${c}" stroke-width="6"/>`, (c) => `<path d="M30 8l19 11v22L30 52 11 41V19z" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="9 5"/>`,
    (c) => `<path d="M10 23a21 21 0 0 1 40 0M10 37a21 21 0 0 0 40 0" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`, (c) => `<path d="M30 6v11M30 43v11M6 30h11M43 30h11M13 13l8 8M39 39l8 8M47 13l-8 8M21 39l-8 8" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`,
  ];
  const GEM = [
    (c) => `<circle cx="30" cy="30" r="9" fill="${c}"/>`, (c) => `<path d="M30 19l10 18H20z" fill="${c}"/>`, (c) => `<rect x="22" y="22" width="16" height="16" rx="2" fill="${c}"/>`,
    (c) => `<path d="M26 20h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="${c}"/>`, (c) => `<path d="M30 19l3.2 7.3 7.8.7-6 5.2 1.8 7.8-6.8-4.200-6.800 4.200 1.800-7.800-6-5.200 7.800-.7z" fill="${c}"/>`, (c) => `<path d="M30 40c-13-8-10-19-4-19 2 0 3.300 1 4 3 .7-2 2-3 4-3 6 0 9 11-4 19z" fill="${c}"/>`,
  ];
  const NAMES = [["slope", "stripes", "corners", "pillars", "checks", "dots"], ["ring", "frame", "diamond", "hexagon", "arcs", "rays"], ["circle", "triangle", "square", "cross", "star", "heart"]];
  let n, state, colors, clock, tilesEl = [];
  const save = () => ZG.store.set(KEY, state);
  const empty = (t) => t.every((x) => x < 0);

  function make() {
    const r = ZG.rng(n * 7919 + 17);
    for (;;) { // three shuffled layers, avoiding identical twins
      const layers = [0, 1, 2].map(() => { const l = []; for (let k = 0; l.length < N; k = (k + 1) % 6) l.push(k, k); return ZG.shuffle(l.slice(0, N), r); });
      const tiles = Array.from({ length: N }, (_, i) => layers.map((l) => l[i]));
      if (new Set(tiles.map(String)).size === N) return tiles;
    }
  }
  function load() {
    n = ZG.puzzleNo(D);
    const r = ZG.rng(n * 104729); colors = [0, 1, 2].map((k) => { const p = PALETTES[(n + k) % PALETTES.length]; return ZG.shuffle(p, r); });
    const saved = ZG.store.get(KEY, null);
    state = saved && saved.n === n ? saved : { n, tiles: make(), cur: -1, chain: 0, best: 0, breaks: 0, moves: 0, secs: 0, done: false };
    document.querySelector(".zg-title span").textContent = ZG.puzzleTitle(n);
    const g = $("grid"); g.innerHTML = "";
    tilesEl = state.tiles.map((_, i) => { const b = document.createElement("button"); b.className = "f-tile"; b.addEventListener("click", () => tap(i)); g.append(b); return b; });
    render(); if (clock) clock.reset();
  }
  function render() {
    tilesEl.forEach((b, i) => {
      const t = state.tiles[i], gone = empty(t);
      const art = [BACK, BAND, GEM].map((set, k) => (t[k] < 0 ? "" : set[t[k]](colors[k][t[k]]))).join("");
      if (b.dataset.t !== String(t)) { b.innerHTML = gone ? "" : `<svg viewBox="0 0 60 60" aria-hidden="true">${art}</svg>`; b.dataset.t = String(t); }
      b.className = "f-tile" + (gone ? " gone" : "") + (i === state.cur && !gone ? " cur" : "");
      b.disabled = state.done || (gone && i !== state.cur);
      b.setAttribute("aria-label", `Row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}: ${gone ? "cleared" : t.map((x, k) => (x < 0 ? null : NAMES[k][x])).filter(Boolean).join(", ")}`);
    });
    $("chain").textContent = state.chain; $("best").textContent = state.best;
    $("left").textContent = state.tiles.filter((t) => !empty(t)).length;
    const free = state.cur < 0 || empty(state.tiles[state.cur]);
    $("say").textContent = state.done ? "Board cleared!" : state.cur < 0 ? "Tap any tile to begin." : free ? "Tile cleared! Jump to any tile." : "Find a tile that shares a pattern.";
  }
  function tap(i) {
    if (state.done || empty(state.tiles[i])) return;
    const c = state.cur;
    if (i === c) return;
    if (c < 0 || empty(state.tiles[c])) { state.cur = i; save(); return render(); }
    const a = state.tiles[c], b = state.tiles[i], same = [0, 1, 2].filter((k) => a[k] >= 0 && a[k] === b[k]);
    state.moves++;
    if (!same.length) {
      if (state.chain) { state.breaks++; ZG.toast(`No match. Chain ended at ${state.chain}`); } else ZG.toast("Those don't share a pattern");
      state.clean = false; state.chain = 0; state.cur = i; ZG.shake(tilesEl[i]); save(); return render();
    }
    same.forEach((k) => { a[k] = -1; b[k] = -1; });
    state.chain++; state.best = Math.max(state.best, state.chain); state.cur = i;
    [c, i].forEach((x) => { tilesEl[x].classList.remove("hit"); void tilesEl[x].offsetWidth; });
    if (state.tiles.every(empty)) return finish();
    save(); render(); [c, i].forEach((x) => tilesEl[x].classList.add("hit"));
    if (same.length > 1) ZG.toast(same.length === 3 ? "Triple match!" : "Double match!", 800);
  }
  const perfect = () => state.clean !== false;
  function finish() {
    state.done = true; state.cur = -1;
    const s = ZG.stats.record("facets", n, true, ZG.timing(state));
    state.record = !!s.newBest;
    const top = ZG.store.get("zg-stats-facets", {}); top.chain = Math.max(top.chain || 0, state.best); if (perfect()) top.perfect = (top.perfect || 0) + 1; ZG.store.set("zg-stats-facets", top);
    save(); render(); clock.paint(); ZG.confetti(); ZG.toast(perfect() ? "Perfect! One unbroken chain" : "Board cleared!", 2200); setTimeout(showStats, 1700);
  }
  function showStats() {
    const s = ZG.stats.load("facets", n), r = $("result"); r.innerHTML = "";
    if (state.done) {
      r.innerHTML = `<h2>${perfect() ? "Perfect chain!" : "Board cleared!"}</h2><div class="big">${ZG.fmt(state.secs)}</div>${state.record ? '<span class="zg-best">New best time!</span>' : ""}<p>Longest chain: <b>${state.best}</b></p><div class="zg-btns"><button class="zg-btn primary" id="share">Share result</button></div>`;
      $("share").onclick = () => ZG.share(`Facets #${n}\n${perfect() ? "💎 Perfect" : "🔗 Longest"} chain: ${state.best}${ZG.inTime(state)}\n${location.origin}/games/facets/`);
    }
    $("stats").innerHTML = ZG.statsHTML(s, state) + `<h3>Chains</h3><div class="zg-stats three"><div><b>${s.chain || "–"}</b><span>Longest ever</span></div><div><b>${s.perfect || 0}</b><span>Perfect boards</span></div><div><b>${state.best || "–"}</b><span>Today</span></div></div>`;
    ZG.open("dlg-stats");
  }
  ZG.setup({ id: "facets", name: "Facets", helpKey: "zg-facets-help", stats: showStats });
  clock = ZG.clock({ state: () => state, save });
  load(); ZG.onNewDay(D, () => n, load); ZG.tickCountdown(D);
  window.__facets = { get state() { return state; }, tap };
})();
