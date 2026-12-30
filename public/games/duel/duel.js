(() => {
  "use strict";
  const E = ZG.duel, $ = (id) => document.getElementById(id), KEYS = { daily: "zg-duel", friend: "zg-duel-friend" };
  const WORDS = ZG.words(), valid = (w) => WORDS.has(w.toLowerCase()), BOT = ZG.duelWords.toUpperCase().split(" ");
  let n, mode = "daily", state, placed = [], sel = -1, cursor = null, clock, thinking = false; // placed = [{ i, ch, k }], k = rack slot
  const save = () => ZG.store.set(KEYS[mode], state);
  const names = () => (mode === "daily" ? ["You", "Computer"] : ["Player 1", "Player 2"]);
  const rack = () => state.racks[state.turn];
  const myTurn = () => !state.done && !thinking && (mode === "friend" || state.turn === 0);

  function fresh(seed) {
    const bag = ZG.shuffle([...E.BAG], ZG.rng(seed)), racks = [bag.splice(0, E.RACK), bag.splice(0, E.RACK)];
    return { n, seed, bag, racks, board: Array(81).fill(""), scores: [0, 0], turn: 0, moves: [], passes: 0, last: [], secs: 0, done: false };
  }
  function load() {
    n = ZG.puzzleNo(E);
    const saved = ZG.store.get(KEYS[mode], null);
    state = mode === "daily" ? (saved && saved.n === n ? saved : fresh(n * 6151 + 3)) : saved && !saved.done ? saved : fresh(Math.floor(Math.random() * 1e9));
    placed = []; sel = -1; cursor = null; thinking = false;
    document.querySelector(".zg-title span").textContent = mode === "daily" ? ZG.puzzleTitle(n) : "With a friend";
    document.querySelectorAll("#modes button").forEach((b) => { b.classList.toggle("on", b.dataset.m === mode); b.setAttribute("aria-pressed", b.dataset.m === mode); });
    render(); if (clock) clock.reset();
    if (mode === "daily" && state.turn === 1 && !state.done) bot();
  }

  const cells = Array.from({ length: 81 }, (_, i) => { const b = document.createElement("button"); b.className = "d-sq"; b.tabIndex = -1; b.addEventListener("click", () => tapCell(i)); $("board").append(b); return b; });
  function tile(ch, el) { el.innerHTML = "<b></b><small></small>"; el.firstChild.textContent = ch; el.lastChild.textContent = E.VALUE[ch]; }

  function render() {
    const mine = Object.fromEntries(placed.map((p) => [p.i, p.ch])), last = new Set(state.last);
    cells.forEach((el, i) => {
      const ch = state.board[i] || mine[i], x = E.BONUS[i];
      el.className = "d-sq" + (ch ? " tile" + (mine[i] ? " new" : last.has(i) ? " last" : "") : x ? " b" + x : "") + (cursor && cursor.i === i && !ch ? " cur " + (cursor.d === 1 ? "right" : "down") : "");
      if (ch) tile(ch, el); else el.textContent = i === E.MID ? "★" : x ? (x[1] === "W" ? `${x[0]}×W` : `${x[0]}×L`) : "";
      el.setAttribute("aria-label", `Row ${Math.floor(i / 9) + 1}, column ${(i % 9) + 1}: ${ch || (x ? `${x[0] === "2" ? "double" : "triple"} ${x[1] === "W" ? "word" : "letter"}` : "empty")}`);
    });
    const who = mode === "daily" ? 0 : state.turn, used = new Set(placed.map((p) => p.k)), r = $("rack"); r.innerHTML = "";
    state.racks[who].forEach((ch, k) => {
      const b = document.createElement("button"); b.className = "d-sq tile" + (used.has(k) ? " out" : "") + (sel === k ? " sel" : ""); tile(ch, b); b.disabled = !myTurn() || used.has(k); b.setAttribute("aria-label", `${ch}, ${E.VALUE[ch]} points`);
      b.onclick = () => {
        if (cursor) { place(cursor.i, k); return; }
        sel = sel === k ? -1 : k; render();
      };
      r.append(b);
    });
    names().forEach((nm, k) => { const p = $("p" + k); p.querySelector("span").textContent = nm; p.querySelector("b").textContent = state.scores[k]; p.classList.toggle("on", !state.done && state.turn === k); p.classList.toggle("won", state.done && state.scores[k] > state.scores[1 - k]); });
    const j = placed.length ? E.judge(state.board, placed, valid) : null;
    $("play").textContent = j && !j.error ? `Play +${j.score}` : "Play";
    $("play").disabled = !myTurn() || !placed.length; $("recall").disabled = !myTurn() || !placed.length;
    $("mix").disabled = !myTurn(); $("swap").disabled = !myTurn() || !state.bag.length; $("pass").disabled = !myTurn();
    $("say").textContent = state.done ? endLine() : thinking ? "The computer is thinking…" : state.moves.length ? lastLine() : "Cover the star with the first word.";
    $("bag").textContent = `${state.bag.length} tiles left`;
    $("again").classList.toggle("hidden", !(mode === "friend" && state.done));
  }
  const lastLine = () => { const m = state.moves[state.moves.length - 1]; return `${names()[m.who]} ${m.type === "play" ? `played ${m.words[0]} for ${m.score}` : m.type === "swap" ? "swapped tiles" : "passed"}`; };
  const endLine = () => { const [a, b] = state.scores; return a === b ? "It's a tie!" : mode === "daily" ? (a > b ? "You won!" : "The computer won this one.") : `${names()[a > b ? 0 : 1]} wins!`; };

  function place(i, k) {
    if (state.board[i] || placed.some((p) => p.i === i)) return;
    placed.push({ i, ch: rack()[k], k }); sel = -1;
    if (cursor) { let j = i + cursor.d; const ok = () => j < 81 && (cursor.d === 9 || Math.floor(j / 9) === Math.floor(i / 9)); while (ok() && (state.board[j] || placed.some((p) => p.i === j))) j += cursor.d; cursor = ok() ? { ...cursor, i: j } : null; }
    render();
  }
  function tapCell(i) {
    if (!myTurn()) return;
    const at = placed.findIndex((p) => p.i === i);
    if (at >= 0) { placed.splice(at, 1); return render(); }
    if (state.board[i]) return;
    if (sel >= 0) { cursor = null; return place(i, sel); }
    cursor = cursor && cursor.i === i ? (cursor.d === 1 ? { i, d: 9 } : null) : { i, d: 1 }; render();
  }

  async function play() {
    if (!myTurn() || !placed.length) return;
    let j = E.judge(state.board, placed, valid);
    if (j.error && j.bad) { // maybe Merriam-Webster knows it
      thinking = true; const snapshot = JSON.stringify(placed), oks = await Promise.all(j.bad.map((w) => (w.length > 2 ? ZG.inDictionary(w.toLowerCase()) : false))); thinking = false;
      if (JSON.stringify(placed) !== snapshot) return render();
      if (oks.every(Boolean)) { j.bad.forEach((w) => WORDS.add(w.toLowerCase())); j = E.judge(state.board, placed, valid); }
    }
    if (j.error) { ZG.shake($("board")); ZG.toast(j.error); return render(); }
    commit(placed, j, placed.map((p) => p.k));
    if (placed.length === E.RACK) ZG.toast(`All six tiles! +${E.ALL_BONUS} bonus`);
    placed = []; next();
  }
  function commit(tiles, j, slots) {
    const w = state.turn; tiles.forEach((t) => (state.board[t.i] = t.ch));
    state.racks[w] = state.racks[w].filter((_, k) => !slots.includes(k)).concat(state.bag.splice(0, tiles.length));
    state.scores[w] += j.score; state.passes = 0; state.last = tiles.map((t) => t.i);
    state.moves.push({ who: w, type: "play", words: j.words, score: j.score });
  }
  function next() {
    cursor = null; sel = -1; placed = [];
    if (state.racks.some((r) => !r.length) || state.passes >= 4) return finish();
    state.turn = 1 - state.turn; save(); render();
    if (mode === "daily") { if (state.turn === 1) bot(); }
    else { $("hand-who").textContent = names()[state.turn]; $("hand-last").textContent = lastLine(); document.body.classList.add("d-hide"); ZG.open("dlg-hand"); }
  }
  function bot() {
    thinking = true; render(); const s = state, at = Date.now();
    setTimeout(() => {
      const r = ZG.rng(s.seed + s.moves.length * 977), m = E.choose(E.moves(s.board, s.racks[1], BOT, valid), r);
      setTimeout(() => {
        if (state !== s || state.turn !== 1) return; // a new day started, or the mode changed
        thinking = false;
        if (m) { const have = [...s.racks[1]], slots = m.tiles.map((t) => { const k = have.indexOf(t.ch); have[k] = null; return k; }); commit(m.tiles, m, slots); }
        else if (s.bag.length >= 3) { const back = s.racks[1].splice(0, 3); s.racks[1].push(...s.bag.splice(0, 3)); s.bag = ZG.shuffle([...s.bag, ...back], r); s.passes++; s.last = []; s.moves.push({ who: 1, type: "swap" }); }
        else { s.passes++; s.last = []; s.moves.push({ who: 1, type: "pass" }); }
        next();
      }, Math.max(0, 900 - (Date.now() - at)));
    }, 30);
  }
  function finish() {
    // Leftover tiles count against you, and go to a player who used all of theirs.
    const left = state.racks.map((r) => r.reduce((s, c) => s + E.VALUE[c], 0));
    state.scores = state.scores.map((s, k) => s - left[k] + (state.racks[k].length ? 0 : left[1 - k]));
    state.done = true; state.won = state.scores[0] > state.scores[1];
    if (mode === "daily") { const s = ZG.stats.record("duel", n, state.won, ZG.timing(state)); state.best = !!s.newBest; }
    save(); render(); clock.paint();
    if (state.won || mode === "friend") ZG.confetti();
    ZG.toast(endLine(), 2200); setTimeout(showStats, 1700);
  }

  function showStats() {
    const r = $("result"); r.innerHTML = "";
    if (state.done) {
      const best = state.moves.filter((m) => m.type === "play" && (mode === "friend" || m.who === 0)).sort((a, b) => b.score - a.score)[0];
      r.innerHTML = `<h2></h2><div class="big">${state.scores[0]} – ${state.scores[1]}</div>${state.best ? '<span class="zg-best">Fastest win yet!</span>' : ""}<p class="zg-small"></p><div class="zg-btns"><button class="zg-btn primary" id="share">Share result</button></div>`;
      r.querySelector("h2").textContent = endLine(); r.querySelector("p").textContent = best ? `Best word: ${best.words[0]} for ${best.score}` : "";
      $("share").onclick = () => ZG.share(mode === "daily" ? `Duel #${n}: ${state.won ? "beat the computer" : state.scores[0] === state.scores[1] ? "tied with the computer" : "lost to the computer"} ${state.scores[0]}–${state.scores[1]}${best ? `\nBest word: ${best.score} points` : ""}\n${location.origin}/games/duel/` : `Duel: ${state.scores[0]}–${state.scores[1]}\n${location.origin}/games/duel/`);
    }
    $("stats").innerHTML = ZG.statsHTML(ZG.stats.load("duel", n), mode === "daily" && state.won ? state : null);
    ZG.open("dlg-stats");
  }

  ZG.setup({ id: "duel", name: "Duel", helpKey: "zg-duel-help", stats: showStats });
  document.querySelectorAll("#modes button").forEach((b) => (b.onclick = () => { if (b.dataset.m === mode) return; save(); mode = b.dataset.m; load(); }));
  $("play").onclick = play; $("recall").onclick = () => { placed = []; sel = -1; cursor = null; render(); };
  $("mix").onclick = () => { placed = []; sel = -1; state.racks[state.turn] = ZG.shuffle(rack()); save(); render(); };
  $("pass").onclick = () => { if (!confirm("Pass your turn?")) return; state.passes++; state.last = []; state.moves.push({ who: state.turn, type: "pass" }); next(); };
  $("again").onclick = () => { state = fresh(Math.floor(Math.random() * 1e9)); save(); load(); };
  let swapSet = new Set();
  $("swap").onclick = () => {
    placed = []; sel = -1; swapSet = new Set(); const box = $("swap-rack"); box.innerHTML = "";
    rack().forEach((ch, k) => { const b = document.createElement("button"); b.className = "d-sq tile"; tile(ch, b); b.setAttribute("aria-pressed", false); b.onclick = () => { swapSet.has(k) ? swapSet.delete(k) : swapSet.add(k); b.classList.toggle("sel", swapSet.has(k)); b.setAttribute("aria-pressed", swapSet.has(k)); $("swap-go").disabled = !swapSet.size || swapSet.size > state.bag.length; }; box.append(b); });
    $("swap-go").disabled = true; render(); ZG.open("dlg-swap");
  };
  $("swap-go").onclick = () => {
    const w = state.turn, back = [...swapSet].map((k) => rack()[k]);
    state.racks[w] = rack().filter((_, k) => !swapSet.has(k)).concat(state.bag.splice(0, back.length));
    state.bag = ZG.shuffle([...state.bag, ...back], ZG.rng(state.seed + state.moves.length)); state.passes++; state.last = [];
    state.moves.push({ who: w, type: "swap" }); ZG.close("dlg-swap"); next();
  };
  $("hand-go").onclick = () => ZG.close("dlg-hand");
  $("dlg-hand").addEventListener("close", () => document.body.classList.remove("d-hide"));
  document.addEventListener("keydown", (e) => {
    if (ZG.keyTaken(e) || !myTurn()) return;
    const mv = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 9, ArrowUp: -9 }[e.key];
    if (e.key === "Enter") { e.preventDefault(); play(); }
    else if (e.key === "Backspace") { const p = placed.pop(); if (p && cursor) cursor.i = p.i; else if (p) cursor = { i: p.i, d: 1 }; render(); }
    else if (e.key === "Escape") { placed = []; cursor = null; sel = -1; render(); }
    else if (e.key === " ") { e.preventDefault(); if (cursor) cursor.d = cursor.d === 1 ? 9 : 1; render(); }
    else if (mv) { e.preventDefault(); if (!cursor) cursor = { i: E.MID, d: 1 }; else { const j = cursor.i + mv; if (j >= 0 && j < 81 && (Math.abs(mv) === 9 || Math.floor(j / 9) === Math.floor(cursor.i / 9))) cursor.i = j; } render(); }
    else if (/^[a-z]$/i.test(e.key)) {
      const ch = e.key.toUpperCase(), used = placed.map((p) => p.k), k = rack().findIndex((c, x) => c === ch && !used.includes(x));
      if (k < 0) return ZG.toast(`You don't have ${/[AEFHILMNORSX]/.test(ch) ? "an" : "a"} ${ch}`);
      if (!cursor) { if (state.board[E.MID] || placed.length) return ZG.toast("Pick a starting square first"); cursor = { i: E.MID, d: 1 }; }
      place(cursor.i, k);
    }
  });
  clock = ZG.clock({ state: () => state, save });
  load(); ZG.onNewDay(E, () => n, () => { if (mode === "daily") load(); else n = ZG.puzzleNo(E); }); ZG.tickCountdown(E);
  window.__duel = { get state() { return state; }, get thinking() { return thinking; }, BOT, valid, tapCell };
})();
