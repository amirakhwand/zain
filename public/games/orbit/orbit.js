(() => {
  "use strict";
  const D = ZG.orbit, $ = (id) => document.getElementById(id), KEY = "zg-orbit", R = [52, 98, 144], C = 172;
  const COLORS = ["var(--g1)", "var(--g2)", "var(--g3)"];
  let n, rings, ringOf, pos, sample, state, typed = "", clock, busy = false;
  const WORDS = ZG.words();
  const save = () => ZG.store.set(KEY, state);
  const all = () => rings.join("");
  const lastOf = () => (state.words.length ? state.words[state.words.length - 1].slice(-1) : "");
  const usedSet = () => new Set((state.words.join("") + typed).split(""));

  function load() {
    n = ZG.puzzleNo(D);
    const [r, a, b] = D.days[(n - 1) % D.days.length];
    rings = r.split(" "); sample = [a, b]; ringOf = {}; pos = {};
    // Spread the letters around each ring, with each ring turned a little.
    rings.forEach((s, k) => [...s].forEach((c, i) => { const t = ((i * 90 + [45, 8, 52][k] + (n * 37 * (k + 1)) % 24) * Math.PI) / 180; ringOf[c] = k; pos[c] = [C + R[k] * Math.cos(t), C + R[k] * Math.sin(t)]; }));
    const saved = ZG.store.get(KEY, null);
    state = saved && saved.n === n ? saved : { n, words: [], secs: 0, done: false };
    typed = state.done ? "" : lastOf();
    document.querySelector(".zg-title span").textContent = ZG.puzzleTitle(n);
    draw(); render(); if (clock) clock.reset();
  }

  function draw() {
    const NS = "http://www.w3.org/2000/svg", svg = $("sky"); svg.innerHTML = "";
    const el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
    R.forEach((r, k) => svg.append(el("circle", { cx: C, cy: C, r, fill: "none", stroke: COLORS[k], "stroke-width": 2.5, "stroke-dasharray": "2 7", "stroke-linecap": "round" })));
    svg.append(el("circle", { cx: C, cy: C, r: 13, class: "o-sun" }));
    svg.append(el("g", { id: "paths" }));
    [...all()].forEach((c) => {
      const g = el("g", { class: "o-planet", "data-c": c, role: "button", "aria-label": `${c.toUpperCase()}, ring ${ringOf[c] + 1}` });
      const [x, y] = pos[c];
      g.append(el("circle", { cx: x, cy: y, r: 24, fill: "transparent" }), el("circle", { cx: x, cy: y, r: 19, class: "disc", style: `--c:${COLORS[ringOf[c]]}` }));
      const t = el("text", { x, y: y + 6.5, "text-anchor": "middle" }); t.textContent = c.toUpperCase(); g.append(t);
      g.addEventListener("pointerdown", (e) => { e.preventDefault(); add(c); });
      svg.append(g);
    });
  }
  const line = (w, cls) => (w.length > 1 ? `<polyline class="${cls}" points="${[...w].map((c) => pos[c].map((v) => v.toFixed(1)).join(",")).join(" ")}"/>` : "");

  function render() {
    const used = usedSet(), last = typed.slice(-1);
    $("paths").innerHTML = state.words.map((w) => line(w, "old")).join("") + line(typed, "now");
    document.querySelectorAll(".o-planet").forEach((g) => {
      const c = g.dataset.c;
      g.setAttribute("class", "o-planet" + (used.has(c) ? " used" : "") + (c === last && !state.done ? " last" : "") + (!state.done && last && ringOf[c] === ringOf[last] && c !== last ? " off" : ""));
    });
    const w = $("word"); w.textContent = typed.toUpperCase() || (state.done ? "" : "\u00a0"); w.classList.toggle("ghost", typed.length === 1 && state.words.length > 0);
    $("chain").innerHTML = ""; state.words.forEach((x) => { const s = document.createElement("span"); s.textContent = x; $("chain").append(s); });
    $("left").textContent = state.done ? `All 12 letters in ${state.words.length} word${state.words.length > 1 ? "s" : ""}` : `${12 - used.size} letter${12 - used.size === 1 ? "" : "s"} to go`;
    ["del", "enter", "restart"].forEach((id) => ($(id).disabled = state.done));
  }

  function add(c) {
    if (state.done || busy || typed.length >= 12) return;
    if (!(c in ringOf)) return ZG.toast(`${c.toUpperCase()} isn't in today's letters`);
    const last = typed.slice(-1);
    if (last && ringOf[last] === ringOf[c]) { ZG.shake($("word")); return ZG.toast("Jump to a different ring"); }
    typed += c; render();
  }
  function del() {
    if (state.done || busy) return;
    if (typed.length > (state.words.length ? 1 : 0)) typed = typed.slice(0, -1);
    else if (state.words.length) { typed = state.words.pop(); save(); } // reopen the last word
    render();
  }
  async function submit() {
    if (state.done || busy) return;
    const w = typed, fail = (m) => { ZG.shake($("word")); ZG.toast(m); };
    if (w.length < 3) return fail("Words need at least 3 letters");
    if (state.words.includes(w)) return fail("You already used that word");
    if (!WORDS.has(w)) {
      busy = true; const t = setTimeout(() => ZG.toast("Checking dictionary…", 4000), 250);
      const ok = await ZG.inDictionary(w); clearTimeout(t); busy = false;
      if (typed !== w || state.done) return;
      if (!ok) return fail("Not in word list");
    }
    state.words.push(w); typed = w.slice(-1);
    if (new Set(state.words.join("")).size === 12) return finish();
    save(); render(); ZG.toast(["Nice jump!", "Good one!", "Lovely!"][state.words.length % 3], 900);
  }
  function finish() {
    typed = ""; state.done = true;
    const k = state.words.length, s = ZG.stats.record("orbit", n, true, { ...ZG.timing(state), bucket: Math.min(k, 6) });
    state.best = !!s.newBest; save(); render(); clock.paint();
    ZG.confetti(); ZG.toast(k <= 2 ? "Two words! Perfect orbit!" : `Done in ${k} words!`, 2200); setTimeout(showStats, 1700);
  }

  function showStats() {
    const s = ZG.stats.load("orbit", n), k = state.words.length, r = $("result"); r.innerHTML = "";
    if (state.done) {
      r.innerHTML = `<h2>${k <= 2 ? "Perfect orbit!" : "All 12 letters!"}</h2><p>${k} words${ZG.inTime(state)}</p>${state.best ? '<span class="zg-best">New best time!</span>' : ""}<p class="o-chain"></p><p class="zg-small">One way to do it in two: <b>${sample.join(" → ").toUpperCase()}</b></p><div class="zg-btns"><button class="zg-btn primary" id="share">Share result</button></div>`;
      r.querySelector(".o-chain").textContent = state.words.join(" → ").toUpperCase();
      $("share").onclick = () => ZG.share(`Orbit #${n}\n${"🪐".repeat(Math.min(k, 8))} ${k} words${ZG.inTime(state)}${k <= 2 ? " ⭐" : ""}\n${location.origin}/games/orbit/`);
    }
    $("stats").innerHTML = ZG.statsHTML(s, state);
    const max = Math.max(1, ...Object.values(s.dist));
    $("dist").innerHTML = [2, 3, 4, 5, 6].map((x) => { const v = s.dist[x] || 0; return `<div class="zg-dist"><span>${x}${x === 6 ? "+" : ""}</span><i class="${state.done && Math.min(k, 6) === x ? "me" : ""}" style="width:${Math.max(8, (v / max) * 100)}%">${v}</i></div>`; }).join("");
    ZG.open("dlg-stats");
  }

  ZG.setup({ id: "orbit", name: "Orbit", helpKey: "zg-orbit-help", stats: showStats });
  $("del").onclick = del; $("enter").onclick = submit;
  $("restart").onclick = () => { if (!state.words.length && !typed) return; state.words = []; typed = ""; save(); render(); };
  document.addEventListener("keydown", (e) => {
    if (ZG.keyTaken(e)) return;
    if (e.key === "Enter") { e.preventDefault(); submit(); } else if (e.key === "Backspace") del(); else if (/^[a-z]$/i.test(e.key)) add(e.key.toLowerCase());
  });
  clock = ZG.clock({ state: () => state, save });
  load(); ZG.onNewDay(D, () => n, load); ZG.tickCountdown(D);
  window.__orbit = { get sample() { return sample; }, get state() { return state; } };
})();
