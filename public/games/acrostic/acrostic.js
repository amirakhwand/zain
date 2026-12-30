(() => {
  "use strict";
  const D = ZG.acrostic, $ = (id) => document.getElementById(id), KEY = "zg-acrostic", AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let n, pz, letters, state, where, cur, view = "clue", clock; // where[i] = [clue number, place in it]; cur = square of the saying
  const save = () => ZG.store.set(KEY, state);

  function load() {
    n = ZG.puzzleNo(D);
    pz = D.puzzles[(n - 1) % D.puzzles.length];
    letters = pz.saying.replace(/[^A-Z]/g, "");
    where = []; pz.clues.forEach(([, , cells], k) => cells.forEach((c, j) => (where[c] = [k, j])));
    const saved = ZG.store.get(KEY, null);
    state = saved && saved.n === n ? saved : { n, fill: Array(letters.length).fill(""), wrong: [], revealed: [], checks: 0, secs: 0, done: false };
    cur = pz.clues[0][2][0]; view = "clue";
    document.querySelector(".zg-title span").textContent = ZG.puzzleTitle(n);
    build(); render(); if (clock) clock.reset();
  }

  let topEls = [], clueEls = [], lines = [];
  function cell(i, label) {
    const b = document.createElement("button"); b.className = "a-cell"; b.tabIndex = -1;
    b.innerHTML = "<small></small><span></span>"; b.firstChild.textContent = label; return b;
  }
  function build() {
    const q = $("saying"); q.innerHTML = ""; topEls = []; clueEls = []; lines = [];
    let i = 0;
    pz.saying.split(" ").forEach((w) => {
      const g = document.createElement("div"); g.className = "a-word";
      [...w].forEach((ch) => {
        if (!/[A-Z]/.test(ch)) { const s = document.createElement("i"); s.textContent = ch; g.append(s); return; }
        const at = i++, b = cell(at, AZ[where[at][0]]); b.onclick = () => { cur = at; view = "saying"; render(); };
        topEls[at] = b; g.append(b);
      });
      q.append(g);
    });
    const list = $("clues"); list.innerHTML = "";
    pz.clues.forEach(([, clue, cells], k) => {
      const li = document.createElement("li"), head = document.createElement("div"), row = document.createElement("div");
      head.className = "a-clue"; head.innerHTML = "<b></b><span></span>"; head.firstChild.textContent = AZ[k]; head.lastChild.textContent = clue;
      head.onclick = () => { cur = cells.find((c) => !state.fill[c]) ?? cells[0]; view = "clue"; render(); };
      row.className = "a-word";
      cells.forEach((c, j) => { const b = cell(c, c + 1); if (!j) b.classList.add("first"); b.onclick = () => { cur = c; view = "clue"; render(); }; clueEls[c] = b; row.append(b); });
      li.append(head, row); list.append(li); lines[k] = li;
    });
  }

  function render() {
    const k = where[cur][0], mates = new Set(pz.clues[k][2]);
    [topEls, clueEls].forEach((els, side) => els.forEach((b, i) => {
      b.lastChild.textContent = state.fill[i];
      b.className = "a-cell" + (b.classList.contains("first") ? " first" : "") + (!state.done && i === cur ? " cur" + ((view === "saying") === (side === 0) ? " main" : "") : !state.done && mates.has(i) ? " mate" : "") + (state.wrong.includes(i) ? " bad" : "") + (state.revealed.includes(i) ? " shown" : "") + (state.done ? " done" : "");
      b.setAttribute("aria-label", `${side ? "Clue" : "Saying"} square ${i + 1}, ${state.fill[i] || "empty"}`);
    }));
    lines.forEach((li, j) => { li.classList.toggle("on", !state.done && j === k); li.classList.toggle("full", pz.clues[j][2].every((c) => state.fill[c])); });
    $("check").disabled = $("reveal").disabled = state.done;
    $("bar").innerHTML = "<b></b><span></span>";
    $("bar").firstChild.textContent = state.done ? "★" : AZ[k]; $("bar").lastChild.textContent = state.done ? "Solved!" : pz.clues[k][1];
    if (!state.done) (view === "saying" ? topEls : clueEls)[cur].scrollIntoView({ block: "nearest" });
  }

  const track = () => (view === "saying" ? letters.split("").map((_, i) => i) : pz.clues[where[cur][0]][2]);
  function step(d) {
    if (view === "saying") cur = (cur + d + letters.length) % letters.length;
    else { const all = pz.clues.flatMap((c) => c[2]); cur = all[(all.indexOf(cur) + d + all.length) % all.length]; }
  }
  function advance() {
    const t = track(), k = t.indexOf(cur), next = t.slice(k + 1).find((c) => !state.fill[c]) ?? t.find((c) => !state.fill[c]);
    if (next !== undefined) cur = next; else if (view === "clue") jump(1); else step(1);
  }
  function jump(d) {
    const m = pz.clues.length; let k = where[cur][0]; view = "clue";
    for (let t = 0; t < m; t++) { k = (k + d + m) % m; const c = pz.clues[k][2].find((x) => !state.fill[x]); if (c !== undefined) { cur = c; return; } }
    cur = pz.clues[(where[cur][0] + d + m) % m][2][0];
  }
  const clean = (i) => (state.wrong = state.wrong.filter((x) => x !== i));

  function onKey(key) {
    if (state.done) return;
    if (key === "enter") { jump(1); return render(); }
    if (key === "back") {
      if (!state.fill[cur] || state.revealed.includes(cur)) step(-1);
      if (!state.revealed.includes(cur)) { state.fill[cur] = ""; clean(cur); }
      save(); return render();
    }
    if (!state.revealed.includes(cur)) { state.fill[cur] = key.toUpperCase(); clean(cur); }
    advance(); save(); render(); check(true);
  }
  function check(typed) {
    if (state.fill.some((c) => !c)) return;
    if (state.fill.join("") !== letters) { if (typed) ZG.toast("All filled in, but something's not right"); return; }
    state.done = true; state.wrong = [];
    const s = ZG.stats.record("acrostic", n, true, ZG.timing(state, helped()));
    state.best = !!s.newBest; save(); render(); clock.paint();
    ZG.confetti(); ZG.toast(`Solved${ZG.inTime(state)}!`, 2200); setTimeout(showStats, 1800);
  }
  const helped = () => !!(state.checks || state.revealed.length);

  function showStats() {
    const r = $("result"); r.innerHTML = "";
    if (state.done) {
      r.innerHTML = `<h2>You solved it!</h2><p class="a-quote"></p><p class="zg-small">The clue answers' first letters spell <b></b></p><div class="big">${ZG.fmt(state.secs)}</div>${state.best ? '<span class="zg-best">New best time!</span>' : ""}<p class="zg-small">${helped() ? "With some help, so this time doesn't count toward your best" : "No help needed"}</p><div class="zg-btns"><button class="zg-btn primary" id="share">Share result</button></div>`;
      r.querySelector(".a-quote").textContent = `“${pz.saying}”`; r.querySelector("p b").textContent = pz.hidden;
      $("share").onclick = () => ZG.share(`Acrostic #${n} solved${ZG.inTime(state)}${helped() ? " with some help" : ""}\n${location.origin}/games/acrostic/`);
    }
    $("stats").innerHTML = ZG.statsHTML(ZG.stats.load("acrostic", n), state);
    ZG.open("dlg-stats");
  }

  ZG.setup({ id: "acrostic", name: "Acrostic", helpKey: "zg-acrostic-help", stats: showStats });
  ZG.keyboard($("keyboard"), onKey, { enterLabel: "Next" });
  document.addEventListener("keydown", (e) => {
    if (ZG.keyTaken(e) || state.done) return;
    if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowDown") jump(1); else if (e.key === "ArrowUp") jump(-1);
    else if (e.key === " ") view = view === "clue" ? "saying" : "clue"; else return;
    e.preventDefault(); render();
  });
  $("prev").onclick = () => { if (!state.done) { jump(-1); render(); } };
  $("next").onclick = () => { if (!state.done) { jump(1); render(); } };
  $("check").onclick = () => {
    if (!state.fill.some(Boolean)) return ZG.toast("Nothing to check yet");
    state.checks++; state.wrong = state.fill.map((c, i) => i).filter((i) => state.fill[i] && state.fill[i] !== letters[i]); save(); render();
    ZG.toast(state.wrong.length ? `${state.wrong.length} letter${state.wrong.length > 1 ? "s" : ""} to fix` : "Everything so far is correct");
  };
  $("reveal").onclick = () => {
    pz.clues[where[cur][0]][2].forEach((c) => { if (state.fill[c] !== letters[c]) { state.fill[c] = letters[c]; state.revealed.push(c); clean(c); } else state.checks++; });
    save(); render(); check();
  };
  clock = ZG.clock({ state: () => state, save });
  load(); ZG.onNewDay(D, () => n, load); ZG.tickCountdown(D);
  window.__acrostic = { get pz() { return pz; }, get letters() { return letters; }, get state() { return state; } };
})();
