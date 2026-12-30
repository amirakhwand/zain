// Shared helpers for the Zainle games: header, theme, daily puzzle number,
// storage, toasts, dialogs, stats, sharing, keyboard and visit counting.
(() => {
  "use strict";
  const ZG = (window.ZG = window.ZG || {});
  const $ = (s, el = document) => el.querySelector(s);

  // Theme (shared with Zainle via the same storage key)
  try { const t = localStorage.getItem("zainle-theme"); if (t) document.documentElement.dataset.theme = JSON.parse(t); } catch {}

  ZG.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  ZG.localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Puzzle index for today in the player's own time zone (0 = launch day).
  ZG.dayIndex = (launch, d = new Date()) => {
    const [y, m, dd] = launch.split("-").map(Number);
    return Math.max(0, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(y, m - 1, dd)) / 86400000));
  };

  // Puzzle number for a game's data ({launch, period}); period 7 = weekly.
  ZG.puzzleNo = (D, d) => Math.floor(ZG.dayIndex(D.launch, d) / (D.period || 1)) + 1;

  // Every game on the site: used by the hub, the stats table and "Up next".
  // total = how many different puzzles it has (npm test checks these); games
  // without one make a new puzzle from the date and never run out.
  // status(saved) describes today's saved progress as [text, "done"|"prog"].
  const FIRST = "2026-11-21", SECOND = "2026-12-29";
  const solved = (s) => ["Solved" + (s.secs && !s.untimed ? ` in ${ZG.fmt(s.secs)}` : "") + " ✓", "done"];
  const cross = (s) => (s.done ? solved(s) : s.fill && s.fill.some(Boolean) ? ["Continue", "prog"] : null);
  const levels = (names) => (s) => {
    const k = names.filter((l) => s[l] && s[l].done && !s[l].gaveUp).length, began = names.some((l) => s[l] && !s[l].done && s[l].begun);
    return k === names.length ? [`All ${k} solved ✓`, "done"] : k ? [`${k} of ${names.length} solved`, "prog"] : began ? ["Continue", "prog"] : null;
  };
  const LV = ["easy", "medium", "hard"], lvStats = (id) => LV.map((l) => [`${id}-${l}`, l[0].toUpperCase() + l.slice(1)]);
  ZG.GAMES = [
    { id: "zainle", name: "Zainle", total: 1460, href: "/zainle/", launch: "2026-11-05", key: "zainle-daily", status: (s) => (s.done ? (s.gaveUp ? ["Answer shown", "prog"] : solved(s)) : s.ladder && s.ladder.length > 1 ? ["Continue", "prog"] : null) },
    { id: "mini", name: "Mini", total: 120, href: "/games/mini/", launch: FIRST, status: cross },
    { id: "midi", name: "Midi", total: 365, href: "/games/midi/", launch: SECOND, status: cross },
    { id: "maxi", name: "Maxi", total: 180, href: "/games/maxi/", launch: SECOND, status: cross },
    { id: "mega", name: "Mega", total: 60, href: "/games/mega/", launch: "2026-12-27", period: 7, status: cross },
    { id: "acrostic", name: "Acrostic", total: 69, href: "/games/acrostic/", launch: SECOND, status: cross },
    { id: "quads", name: "Quads", total: 120, href: "/games/quads/", launch: FIRST, status: (s) => (s.done ? (s.won ? solved(s) : ["Groups shown", "prog"]) : s.guesses.length ? [`${s.solved.length} of 4 groups`, "prog"] : null) },
    { id: "threads", name: "Threads", total: 730, href: "/games/threads/", launch: FIRST, status: (s) => (s.done ? solved(s) : s.found.length ? [`${s.found.length} word${s.found.length > 1 ? "s" : ""} found`, "prog"] : null) },
    { id: "comb", name: "Comb", total: 730, href: "/games/comb/", launch: FIRST, status: (s) => (!s.found.length ? null : s.top ? [`${s.found.length} words ✓`, "done"] : [`${s.found.length} word${s.found.length > 1 ? "s" : ""} found`, "prog"]) },
    { id: "orbit", name: "Orbit", total: 365, href: "/games/orbit/", launch: SECOND, status: (s) => (s.done ? solved(s) : s.words.length ? ["Continue", "prog"] : null) },
    { id: "duel", name: "Duel", href: "/games/duel/", launch: SECOND, status: (s) => (s.done ? (s.won ? ["You won ✓", "done"] : ["Finished", "prog"]) : s.moves && s.moves.length ? ["Continue", "prog"] : null) },
    { id: "sudoku", name: "Sudoku", total: 365, href: "/games/sudoku/", launch: SECOND, status: levels(LV), stats: lvStats("sudoku") },
    { id: "domino", name: "Domino", total: 365, href: "/games/domino/", launch: FIRST, status: levels(LV), stats: lvStats("domino") },
    { id: "facets", name: "Facets", href: "/games/facets/", launch: SECOND, status: (s) => (s.done ? solved(s) : s.moves ? ["Continue", "prog"] : null) },
  ];
  ZG.statusOf = (g) => {
    try { const s = ZG.store.get(g.key || "zg-" + g.id, null); return (s && s.n === ZG.puzzleNo(g) && g.status(s)) || ["Play", ""]; } catch { return ["Play", ""]; }
  };

  // When a schedule has run out, puzzles repeat from #1. Returns the number of
  // the original puzzle being repeated, or 0 while they're still new.
  ZG.repeatOf = (g) => { const n = ZG.puzzleNo(g); return g.total && n > g.total ? ((n - 1) % g.total) + 1 : 0; };
  // Banner under the header once a game has no new puzzles left.
  ZG.endNote = (id) => {
    const old = document.getElementById("zg-end"); if (old) old.remove();
    const g = ZG.GAMES.find((x) => x.id === id), k = g ? ZG.repeatOf(g) : 0; if (!k) return;
    const d = document.createElement("div"); d.id = "zg-end"; d.className = "zg-end"; d.setAttribute("role", "status");
    d.innerHTML = "<b></b> <span></span>";
    d.firstChild.textContent = id === "zainle" ? "There are no more new words." : `There are no more new ${g.name} puzzles.`;
    d.lastChild.textContent = `You've reached the end! This is a replay of #${k}.`;
    document.querySelector("header").after(d);
  };

  // 75 -> "1:15", 3725 -> "1:02:05"
  ZG.fmt = (secs) => { const s = Math.round(secs), p = (x) => String(x).padStart(2, "0"), h = Math.floor(s / 3600); return h ? `${h}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };

  let toastTimer;
  ZG.toast = (msg, ms = 1700) => {
    const t = $("#zg-toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  };
  ZG.shake = (el) => { if (!el) return; el.classList.remove("zg-shake"); void el.offsetWidth; el.classList.add("zg-shake"); };
  ZG.open = (id) => { const d = document.getElementById(id); if (d && !d.open) d.showModal(); };
  ZG.close = (id) => { const d = document.getElementById(id); if (d && d.open) d.close(); };
  ZG.modalOpen = () => !!document.querySelector("dialog[open]");

  const ICONS = {
    help: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 17a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm1.6-6.3c-.7.5-.9.8-.9 1.6v.4h-2v-.5c0-1.4.5-2.1 1.5-2.8.8-.6 1.2-.9 1.2-1.6 0-.8-.6-1.3-1.5-1.3-.9 0-1.5.5-1.6 1.4H8.3C8.4 7.6 9.9 6.3 12 6.3c2.1 0 3.6 1.2 3.6 3 0 1.4-.8 2.1-2 3.4z"/></svg>',
    stats: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 20V10h3v10H4zm6.5 0V4h3v16h-3zM17 20v-7h3v7h-3z"/></svg>',
    moon: '<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z"/></svg>',
    sun: '<svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM2 13h2a1 1 0 0 0 0-2H2a1 1 0 0 0 0 2zm18 0h2a1 1 0 0 0 0-2h-2a1 1 0 0 0 0 2zM11 2v2a1 1 0 0 0 2 0V2a1 1 0 0 0-2 0zm0 18v2a1 1 0 0 0 2 0v-2a1 1 0 0 0-2 0zM5.99 4.58a1 1 0 0 0-1.41 1.41l1.06 1.06a1 1 0 0 0 1.41-1.41L5.99 4.58zm12.37 12.37a1 1 0 0 0-1.41 1.41l1.06 1.06a1 1 0 0 0 1.41-1.41l-1.06-1.06zm1.06-10.96a1 1 0 0 0-1.41-1.41l-1.06 1.06a1 1 0 0 0 1.41 1.41l1.06-1.06zM7.05 18.36a1 1 0 0 0-1.41-1.41l-1.06 1.06a1 1 0 0 0 1.41 1.41l1.06-1.06z"/></svg>',
  };

  // Builds the header, toast, and wires dialogs. opts: {name, sub, help, stats}
  ZG.setup = (opts) => {
    const bar = document.createElement("header");
    bar.className = "zg-bar";
    bar.innerHTML = `
      <a class="zg-back" href="/" aria-label="All Zainle games"><span aria-hidden="true">‹</span><span class="zg-mark">Z</span><span class="zg-word">Games</span></a>
      <div class="zg-title"><b></b><span></span><button class="zg-clock hidden" id="zg-clock" aria-label="Pause the clock"></button></div>
      <div class="zg-tools">
        <button class="zg-icon" id="zg-btn-help" aria-label="How to play">${ICONS.help}</button>
        <button class="zg-icon" id="zg-btn-stats" aria-label="Statistics">${ICONS.stats}</button>
        <button class="zg-icon zg-theme" id="zg-btn-theme" aria-label="Switch light or dark mode">${ICONS.moon}${ICONS.sun}</button>
      </div>`;
    bar.querySelector(".zg-title b").textContent = opts.name;
    bar.querySelector(".zg-title span").textContent = opts.sub || "";
    document.body.prepend(bar);
    const toast = document.createElement("div");
    toast.className = "zg-toast"; toast.id = "zg-toast"; toast.setAttribute("role", "status");
    document.body.append(toast);

    document.querySelectorAll("dialog").forEach((d) => {
      d.classList.add("zg-modal");
      if (!d.querySelector(".zg-close")) { const b = document.createElement("button"); b.className = "zg-close"; b.setAttribute("aria-label", "Close"); b.textContent = "×"; d.prepend(b); }
      d.querySelector(".zg-close").addEventListener("click", () => d.close());
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
    });
    $("#zg-btn-help").onclick = () => ZG.open("dlg-help");
    $("#zg-btn-stats").onclick = () => (opts.stats ? opts.stats() : ZG.open("dlg-stats"));
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const isDark = () => (document.documentElement.dataset.theme || (dark.matches ? "dark" : "light")) === "dark";
    $("#zg-btn-theme").onclick = () => { const n = isDark() ? "light" : "dark"; document.documentElement.dataset.theme = n; ZG.store.set("zainle-theme", n); };
    ZG.id = opts.id; ZG.endNote(ZG.id);
    ZG.releaseFocus();
    const stats = $("#dlg-stats");
    if (stats) {
      const next = document.createElement("p"); next.className = "zg-next"; stats.append(next);
      new MutationObserver(() => {
        if (!stats.open) return;
        const g = ZG.nextGame(opts.id);
        next.innerHTML = g ? '<a></a>' : '<a href="/">All games</a>';
        if (g) { const a = next.firstChild; a.href = g.href; a.textContent = `Up next: ${g.name} ›`; }
      }).observe(stats, { attributes: true, attributeFilter: ["open"] });
    }
    if (opts.helpKey && !ZG.store.get(opts.helpKey, false)) { ZG.open("dlg-help"); ZG.store.set(opts.helpKey, true); }
    ZG.track("visit");
  };

  ZG.puzzleTitle = (n) => `Puzzle #${n}`;

  // The next game (in hub order) that isn't finished today.
  ZG.nextGame = (id) => { const i = ZG.GAMES.findIndex((g) => g.id === id), k = ZG.GAMES.length; for (let t = 1; t < k; t++) { const g = ZG.GAMES[(i + t) % k]; if (ZG.statusOf(g)[1] !== "done") return g; } return null; };

  // After a mouse or touch click, drop focus from the button, so Enter and
  // Space keep going to the game. Keyboard users keep focus and can press it.
  ZG.releaseFocus = () => document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("button, summary, a"); if (b && e.detail > 0 && !b.closest("dialog")) b.blur(); }, true); // capture: blur before a dialog opens and remembers the focus
  // True when a key press belongs to a focused control or a dialog, not the game.
  ZG.keyTaken = (e) => e.ctrlKey || e.metaKey || e.altKey || ZG.modalOpen() || ((e.key === "Enter" || e.key === " ") && !!e.target.closest && !!e.target.closest("button, a, summary, input, select"));

  // ---- Clock: counts only while the puzzle is on screen -------------------
  // Pauses when the tab is hidden or a dialog is open, and saves into the
  // game's own state as state.secs, so it survives a reload.
  //   const clock = ZG.clock({ state: () => state, save });
  ZG.clock = ({ state, save, el = $("#zg-clock") }) => {
    let last = performance.now(), frac = 0, sinceSave = 0;
    const live = () => { const s = state(); return !!s && !s.done && !s.untimed && !document.hidden && !ZG.modalOpen(); };
    const paint = () => {
      const s = state(); if (!el || !s) return;
      el.classList.toggle("hidden", !!s.untimed);
      const text = !s.done && ZG.store.get("zg-hide-clock", false) ? "⏸" : ZG.fmt(Math.floor(s.secs || 0));
      if (el.textContent !== text) el.textContent = text;
      el.disabled = !!s.done;
    };
    const tick = () => {
      const now = performance.now(), dt = Math.min(now - last, 2000); last = now; // a big gap means the device slept
      if (live()) {
        frac += dt / 1000;
        if (frac >= 1) { const k = Math.floor(frac), s = state(); frac -= k; s.secs = (s.secs || 0) + k; sinceSave += k; if (sinceSave >= 5) { sinceSave = 0; save(); } }
      }
      paint();
    };
    setInterval(tick, 200);
    const flush = () => { if (sinceSave && state() && !state().done) { sinceSave = 0; save(); } };
    document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); last = performance.now(); });
    window.addEventListener("pagehide", flush);
    if (el) el.addEventListener("click", () => { if (state() && !state().done) ZG.pause(); });
    paint();
    return { paint, reset() { frac = 0; sinceSave = 0; paint(); } };
  };
  // Progress saved before the clock existed can't be timed fairly.
  ZG.timed = (saved) => { if (saved && saved.secs === undefined) { saved.secs = 0; saved.untimed = true; } return saved; };
  ZG.pause = () => {
    let d = document.getElementById("dlg-pause");
    if (!d) {
      d = document.createElement("dialog"); d.id = "dlg-pause"; d.className = "zg-modal zg-pause";
      d.innerHTML = '<h2>Paused</h2><p>The clock is stopped. Take your time.</p><div class="zg-btns"><button class="zg-btn primary" id="zg-resume">Resume</button></div><label class="zg-check"><input type="checkbox" id="zg-hide-clock"> Hide the clock while I play</label>';
      document.body.append(d);
      $("#zg-resume").onclick = () => d.close();
      $("#zg-hide-clock").onchange = (e) => ZG.store.set("zg-hide-clock", e.target.checked);
    }
    $("#zg-hide-clock").checked = ZG.store.get("zg-hide-clock", false);
    if (!d.open) d.showModal();
  };

  ZG.confetti = (count = 140) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.getElementById("zg-confetti")) return;
    const cv = document.createElement("canvas"); cv.id = "zg-confetti"; cv.setAttribute("aria-hidden", "true"); document.body.append(cv);
    const dpr = window.devicePixelRatio || 1, ctx = cv.getContext("2d"); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
    const colors = ["#e2558b", "#f2a93b", "#3f9f62", "#4a8fe0", "#9b5de5", "#ffd23f"], rnd = Math.random;
    const parts = Array.from({ length: count }, () => ({ x: innerWidth / 2 + (rnd() - .5) * innerWidth * .3, y: innerHeight * .35, vx: (rnd() - .5) * 14, vy: -rnd() * 14 - 4, w: 6 + rnd() * 6, h: 8 + rnd() * 8, r: rnd() * 3, vr: (rnd() - .5) * .3, c: colors[Math.floor(rnd() * 6)] }));
    const start = performance.now();
    requestAnimationFrame(function frame(t) {
      const e = t - start; ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of parts) { p.vy += .35; p.vx *= .99; p.vy *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - e / 3500); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore(); }
      if (e < 3500) requestAnimationFrame(frame); else cv.remove();
    });
  };

  // Seconds until local midnight, as hh:mm:ss
  ZG.countdown = () => {
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const s = Math.max(0, Math.ceil((next - now) / 1000)), p = (x) => String(x).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  };
  // Load the new puzzle when the date changes (incl. after a paused tab).
  // `current` returns the puzzle number on screen.
  ZG.onNewDay = (D, current, cb) => {
    const check = () => {
      if (ZG.puzzleNo(D) === current()) return;
      document.querySelectorAll("dialog[open]").forEach((d) => d.close()); // yesterday's results
      cb(); ZG.endNote(ZG.id);
      const g = ZG.GAMES.find((x) => x.id === ZG.id);
      ZG.toast(g && ZG.repeatOf(g) ? "Today's puzzle is here!" : "A new puzzle is here!", 2200);
    };
    setInterval(check, 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    window.addEventListener("focus", check);
  };
  ZG.tickCountdown = (D) => {
    const el = $("#countdown"); if (!el) return;
    const period = D.period || 1, days = period - 1 - (ZG.dayIndex(D.launch) % period);
    const paint = () => (el.textContent = (period > 1 && days ? `${days} day${days > 1 ? "s" : ""} ` : "") + ZG.countdown());
    paint(); setInterval(paint, 1000);
  };

  // Per-game stats: {played, wins, streak, max, last, lastWin, dist, time}
  // time = {n, sum, best, bestN, last}: seconds, for wins without help.
  ZG.stats = {
    load(game, n) {
      const s = ZG.store.get("zg-stats-" + game, { played: 0, wins: 0, streak: 0, max: 0, last: null, lastWin: null, dist: {} });
      s.dist = s.dist || {};
      if (s.lastWin !== null && n !== undefined && s.lastWin < n - 1) s.streak = 0;
      return s;
    },
    // opts: {bucket, secs, helped}. Returns the stats, plus newBest when this
    // was the fastest finish so far (not counting the very first one).
    record(game, n, won, opts = {}) {
      const s = ZG.stats.load(game, n);
      if (s.last === n) return s;
      s.played++; s.last = n;
      if (won) { s.wins++; s.streak = s.lastWin === n - 1 ? s.streak + 1 : 1; s.max = Math.max(s.max, s.streak); s.lastWin = n; }
      else s.streak = 0;
      if (opts.bucket !== undefined) s.dist[opts.bucket] = (s.dist[opts.bucket] || 0) + 1;
      const newBest = won && !opts.helped && opts.secs > 0 && ZG.addTime(s, n, opts.secs);
      ZG.store.set("zg-stats-" + game, s);
      return { ...s, newBest };
    },
  };
  ZG.addTime = (s, n, secs) => {
    const t = s.time || (s.time = { n: 0, sum: 0, best: null, bestN: null, last: null });
    const newBest = t.best !== null && secs < t.best;
    t.n++; t.sum += secs; t.last = secs;
    if (t.best === null || secs < t.best) { t.best = secs; t.bestN = n; }
    return newBest;
  };
  // Options for stats.record from a game's saved state.
  ZG.timing = (state, helped = false) => ({ secs: state.untimed ? 0 : state.secs, helped });
  ZG.timeHTML = (s, state) => {
    const t = s.time, mine = state && state.done && !state.gaveUp && !state.untimed && state.secs ? ZG.fmt(state.secs) : "–";
    return `<h3>Speed</h3><div class="zg-stats three"><div><b>${mine}</b><span>This puzzle</span></div><div><b>${t ? ZG.fmt(t.best) : "–"}</b><span>Best</span></div><div><b>${t ? ZG.fmt(t.sum / t.n) : "–"}</b><span>Average</span></div></div>`;
  };
  ZG.statsHTML = (s, state) => `<div class="zg-stats"><div><b>${s.played}</b><span>Played</span></div><div><b>${s.played ? Math.round((s.wins / s.played) * 100) : 0}</b><span>Win %</span></div><div><b>${s.streak}</b><span>Streak</span></div><div><b>${s.max}</b><span>Max streak</span></div></div>` + ZG.timeHTML(s, state);
  // "in 1:23" / "" for messages and shared results.
  ZG.inTime = (state) => (state.untimed || !state.secs ? "" : ` in ${ZG.fmt(state.secs)}`);

  ZG.share = async (text) => {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); ZG.toast("Copied results to clipboard"); }
    } catch (e) { if (!e || e.name !== "AbortError") ZG.toast("Couldn't share. Try again"); }
  };

  // Seeded random numbers (mulberry32), so a daily puzzle is the same for all.
  ZG.rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  ZG.shuffle = (list, r = Math.random) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Anonymous visit counting (same endpoint as Zainle; off on localhost)
  ZG.track = (kind) => {
    if (!location.protocol.startsWith("http") || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
    let vid;
    try { vid = localStorage.getItem("zainle-vid"); if (!vid) { vid = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); localStorage.setItem("zainle-vid", vid); } } catch { vid = "anon-" + Math.random().toString(36).slice(2, 12); }
    const body = JSON.stringify({ vid, day: ZG.localDate(), kind });
    try { if (!(navigator.sendBeacon && navigator.sendBeacon("/api/event", body))) fetch("/api/event", { method: "POST", body, keepalive: true }).catch(() => {}); } catch {}
  };

  // On-screen QWERTY keyboard. onKey(k) gets a letter, "enter" or "back".
  ZG.keyboard = (el, onKey, opts = {}) => {
    const rows = opts.rows || ["qwertyuiop", "asdfghjkl", "↵zxcvbnm⌫"];
    el.classList.add("zg-keyboard");
    rows.forEach((r) => {
      const row = document.createElement("div"); row.className = "zg-kb-row";
      for (const k of r) {
        const b = document.createElement("button");
        b.className = "zg-key" + (k === "↵" || k === "⌫" ? " wide" : "");
        b.dataset.key = k === "↵" ? "enter" : k === "⌫" ? "back" : k;
        b.textContent = k === "↵" ? (opts.enterLabel || "Enter") : k === "⌫" ? "⌫" : k;
        b.setAttribute("aria-label", k === "↵" ? "Enter" : k === "⌫" ? "Backspace" : k);
        b.addEventListener("click", (e) => { e.currentTarget.blur(); onKey(b.dataset.key); });
        row.append(b);
      }
      el.append(row);
    });
    // Respond on touch immediately and stop iOS double-tap zoom.
    el.addEventListener("touchstart", (e) => {
      e.preventDefault();
      const k = e.target.closest(".zg-key"); if (!k) return;
      k.classList.add("pressed"); setTimeout(() => k.classList.remove("pressed"), 120);
      onKey(k.dataset.key);
    }, { passive: false });
    document.addEventListener("keydown", (e) => {
      if (ZG.keyTaken(e)) return;
      if (e.key === "Enter") { e.preventDefault(); onKey("enter"); }
      else if (e.key === "Backspace") onKey("back");
      else if (/^[a-z]$/i.test(e.key)) onKey(e.key.toLowerCase());
    });
  };

  // The shared word list (data/dictionary.js), unpacked once into a Set.
  let wordSet;
  ZG.words = () => {
    if (!wordSet) { let prev = ""; wordSet = new Set(ZG.dictionary.split(" ").map((x) => (prev = prev.slice(0, parseInt(x[0], 36)) + x.slice(1)))); }
    return wordSet;
  };

  // Merriam-Webster fallback for word games (see /api/word in the Worker).
  const mwCache = ZG.store.get("zainle-mw", {});
  ZG.inDictionary = async (word) => {
    if (word in mwCache) return mwCache[word];
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
      const j = await (await fetch("/api/word?w=" + word, { signal: ctl.signal })).json();
      clearTimeout(t);
      if (j.source === "merriam-webster") { mwCache[word] = !!j.ok; ZG.store.set("zainle-mw", mwCache); }
      return !!j.ok;
    } catch { return false; }
  };
})();
