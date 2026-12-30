// The crossword player shared by Mini (5x5), Midi (9x9), Maxi (15x15) and
// Mega (21x21). Each page calls ZG.crossword({ id, name, blurb }).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // Work out the numbered answers of a grid ("#" = black square).
  ZG.gridEntries = (grid, size) => {
    const out = []; let n = 0;
    for (let i = 0; i < size * size; i++) {
      if (grid[i] === "#") continue;
      const r = Math.floor(i / size), c = i % size;
      const a = (c === 0 || grid[i - 1] === "#") && c + 1 < size && grid[i + 1] !== "#";
      const d = (r === 0 || grid[i - size] === "#") && r + 1 < size && grid[i + size] !== "#";
      if (a || d) n++;
      if (a) { const cells = []; for (let k = c; k < size && grid[r * size + k] !== "#"; k++) cells.push(r * size + k); out.push({ n, dir: "A", cells }); }
      if (d) { const cells = []; for (let k = r; k < size && grid[k * size + c] !== "#"; k++) cells.push(k * size + c); out.push({ n, dir: "D", cells }); }
    }
    return [...out.filter((e) => e.dir === "A"), ...out.filter((e) => e.dir === "D")];
  };

  ZG.crossword = ({ id, name, blurb }) => {
    const D = ZG[id], size = D.size || 5, KEY = "zg-" + id, N = size * size, weekly = D.period === 7;
    const shape = `${size}×${size}`;
    document.body.classList.add("x-" + (size > 9 ? "large" : "small"), "x-" + id);
    document.body.insertAdjacentHTML("afterbegin", `
      <main class="zg-main x-main">
        <div class="x-play">
          <div class="x-bar">
            <button class="zg-btn small" id="pencil" aria-pressed="false">Pencil</button>
            <button class="zg-btn small hidden" id="zoom" aria-pressed="false">Zoom</button>
            <button class="zg-btn small" id="tools">Check &amp; reveal</button>
          </div>
          <div class="x-scroll" id="scroll"><div class="x-grid" id="grid" role="group" aria-label="${shape} crossword grid" style="--n:${size}"></div></div>
          <div class="x-clue"><button id="prev" aria-label="Previous clue">‹</button><p id="clue" aria-live="polite"></p><button id="next" aria-label="Next clue">›</button></div>
        </div>
        <div class="x-lists"><section><h2>Across</h2><ol id="across"></ol></section><section><h2>Down</h2><ol id="down"></ol></section></div>
      </main>
      <div id="keyboard"></div>
      <dialog id="dlg-help">
        <h2>How to play ${name}</h2>
        <p>${blurb}</p>
        <ul>
          <li>Tap a square to select it. Tap it again to switch between <b>across</b> and <b>down</b>.</li>
          <li>Type to fill letters. The arrows beside the clue move between clues.</li>
          <li><b>Pencil</b> writes light letters for guesses you're not sure of.</li>
          <li><b>Check &amp; reveal</b> helps when you're stuck, one square, one word or the whole puzzle at a time.</li>
          <li>On a keyboard: arrow keys move, Space switches direction, Tab jumps to the next clue.</li>
        </ul>
        <p class="zg-small">The clock runs while the puzzle is on screen. Tap it to pause. Only solves without check or reveal count toward your best and average time. A new ${name} comes out every ${weekly ? "Sunday" : "day"} at midnight.</p>
      </dialog>
      <dialog id="dlg-tools">
        <h2>Check &amp; reveal</h2>
        <h3>Check for mistakes</h3>
        <div class="x-tools"><button class="zg-btn small" data-do="check-cell">Square</button><button class="zg-btn small" data-do="check-word">Word</button><button class="zg-btn small" data-do="check-all">Puzzle</button></div>
        <label class="zg-check"><input type="checkbox" id="auto"> Check every letter as I type</label>
        <h3>Reveal the answer</h3>
        <div class="x-tools"><button class="zg-btn small" data-do="reveal-cell">Square</button><button class="zg-btn small" data-do="reveal-word">Word</button><button class="zg-btn small" data-do="reveal-all">Puzzle</button></div>
        <h3>Start over</h3>
        <div class="x-tools"><button class="zg-btn small" data-do="clear">Clear all letters</button></div>
      </dialog>
      <dialog id="dlg-stats">
        <div class="zg-result" id="result"></div>
        <h3>Statistics</h3>
        <div id="stats"></div>
        <p class="zg-countdown">Next ${name} in <b id="countdown">--:--:--</b></p>
      </dialog>`);

    let n, pz, state, cur = 0, dir = "A", clock, cellEls = [], entryOf = {}, pencil = false;
    const save = () => ZG.store.set(KEY, state);
    const helped = () => !!(state.revealed.length || state.checks);

    function load() {
      n = ZG.puzzleNo(D);
      if (D.puzzles) pz = D.puzzles[D.order[(n - 1) % D.order.length]]; // Mini: clues stored with each grid
      else {
        const at = (n - 1) % D.grids.length, grid = D.grids[at];
        pz = { grid, entries: ZG.gridEntries(grid, size).map((e) => { const c = ZG.clues[e.cells.map((x) => grid[x]).join("")]; return { ...e, clue: Array.isArray(c) ? c[at % c.length] : c }; }) };
      }
      const saved = ZG.timed(ZG.store.get(KEY, null));
      state = saved && saved.n === n ? saved : { n, fill: Array(N).fill(""), revealed: [], wrong: [], secs: 0, done: false, checks: 0 };
      state.right = state.right || []; state.pencil = state.pencil || [];
      entryOf = {}; pz.entries.forEach((e) => e.cells.forEach((c) => ((entryOf[c] ??= {})[e.dir] = e)));
      cur = [...pz.grid].findIndex((c) => c !== "#"); dir = "A";
      document.querySelector(".zg-title span").textContent = ZG.puzzleTitle(n);
      build(); render(); if (clock) clock.reset();
    }
    const curEntry = () => entryOf[cur][dir] || entryOf[cur][dir === "A" ? "D" : "A"];
    const locked = (i) => state.revealed.includes(i) || state.right.includes(i);

    function build() {
      const g = $("grid"); g.innerHTML = ""; cellEls = [];
      const nums = {}; pz.entries.forEach((e) => (nums[e.cells[0]] = e.n));
      for (let i = 0; i < N; i++) {
        const c = document.createElement("div");
        c.className = "x-cell" + (pz.grid[i] === "#" ? " block" : "");
        if (nums[i]) { const s = document.createElement("span"); s.className = "num"; s.textContent = nums[i]; c.append(s); }
        const t = document.createElement("span"); t.className = "ch"; c.append(t);
        if (pz.grid[i] !== "#") c.addEventListener("click", () => tapCell(i));
        g.append(c); cellEls.push(c);
      }
      ["A", "D"].forEach((d) => {
        const ol = $(d === "A" ? "across" : "down"); ol.innerHTML = "";
        pz.entries.filter((e) => e.dir === d).forEach((e) => {
          const li = document.createElement("li"), b = document.createElement("b"), s = document.createElement("span");
          b.textContent = e.n; s.textContent = e.clue; li.append(b, s);
          li.addEventListener("click", () => { if (state.done) return; dir = d; cur = e.cells.find((c) => !state.fill[c]) ?? e.cells[0]; render(true); });
          e.li = li; ol.append(li);
        });
      });
    }

    function tapCell(i) {
      if (state.done) return;
      if (i === cur) dir = dir === "A" ? "D" : "A";
      cur = i; if (!entryOf[cur][dir]) dir = dir === "A" ? "D" : "A";
      render();
    }

    function render(scroll) {
      const e = curEntry(), word = new Set(e.cells), on = (list) => new Set(list);
      const wrong = on(state.wrong), rev = on(state.revealed), right = on(state.right), pen = on(state.pencil);
      cellEls.forEach((c, i) => {
        if (pz.grid[i] === "#") return;
        const ch = c.lastChild; if (ch.textContent !== state.fill[i]) ch.textContent = state.fill[i];
        const cls = "x-cell" + (!state.done && word.has(i) ? " word" : "") + (!state.done && i === cur ? " cur" : "") + (wrong.has(i) ? " wrong" : "") + (rev.has(i) ? " revealed" : right.has(i) ? " right" : "") + (pen.has(i) ? " pencil" : "") + (state.done ? " done" : "");
        if (c.className !== cls) c.className = cls;
      });
      const clue = $("clue"), label = `${e.n}${e.dir === "A" ? " Across" : " Down"}`;
      if (state.done) clue.textContent = "Solved! Tap the chart for your stats.";
      else if (clue.dataset.k !== e.dir + e.n || !clue.firstChild || !clue.querySelector("b")) { clue.innerHTML = "<b></b><span></span>"; clue.firstChild.textContent = label; clue.lastChild.textContent = e.clue; }
      clue.dataset.k = state.done ? "" : e.dir + e.n;
      pz.entries.forEach((x) => {
        const other = !state.done && x !== e && x === entryOf[cur][e.dir === "A" ? "D" : "A"];
        x.li.className = (!state.done && x === e ? "on" : other ? "also" : "") + (x.cells.every((c) => state.fill[c]) ? " full" : "");
      });
      $("tools").disabled = $("pencil").disabled = state.done;
      $("pencil").setAttribute("aria-pressed", pencil); $("pencil").classList.toggle("primary", pencil);
      if (!state.done) {
        cellEls[cur].scrollIntoView({ block: "nearest", inline: "nearest" });
        // keep the current clue visible in the side list, without moving the page
        const box = e.li.closest("section"); if (box.scrollHeight > box.clientHeight + 4) { const top = e.li.offsetTop - box.offsetTop; if (top < box.scrollTop + 30 || top + e.li.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 3; }
        if (scroll) $("grid").scrollIntoView({ block: "nearest" });
      }
    }

    function advance() {
      const e = curEntry(), k = e.cells.indexOf(cur), next = e.cells.slice(k + 1).find((c) => !state.fill[c]);
      if (next !== undefined) cur = next;
      else if (e.cells.some((c) => !state.fill[c])) cur = e.cells.find((c) => !state.fill[c]); // back to a gap in this word
      else if (k < e.cells.length - 1 && state.fill.some((f, i) => !f && pz.grid[i] !== "#") === false) cur = e.cells[k + 1];
      else jump(1);
    }
    function jump(step) {
      const list = pz.entries; let idx = list.indexOf(curEntry());
      for (let t = 0; t < list.length; t++) {
        idx = (idx + step + list.length) % list.length;
        const x = list[idx];
        if (x.cells.some((c) => !state.fill[c])) { dir = x.dir; cur = x.cells.find((c) => !state.fill[c]); return; }
      }
      const x = list[(list.indexOf(curEntry()) + step + list.length) % list.length]; dir = x.dir; cur = x.cells[0]; // everything is filled: just step
    }
    const drop = (list, i) => { const k = list.indexOf(i); if (k >= 0) list.splice(k, 1); };
    const erase = (i) => { if (locked(i)) return; state.fill[i] = ""; drop(state.wrong, i); drop(state.pencil, i); };

    function onKey(k) {
      if (state.done) return;
      if (k === "enter") { jump(1); return render(); }
      if (k === "back") {
        if (state.fill[cur] && !locked(cur)) erase(cur);
        else { const e = curEntry(), i = e.cells.indexOf(cur); if (i > 0) { cur = e.cells[i - 1]; erase(cur); } }
        save(); return render();
      }
      if (locked(cur)) { advance(); return render(); } // checked and revealed letters stay put
      const i = cur;
      state.fill[i] = k.toUpperCase(); drop(state.wrong, i); drop(state.pencil, i);
      if (pencil) state.pencil.push(i);
      if (state.auto) { state.checks++; mark([i]); }
      advance(); save(); render(); checkDone(true);
    }

    const open = () => [...pz.grid].map((c, i) => i).filter((i) => pz.grid[i] !== "#");
    function mark(cells) {
      let bad = 0;
      cells.forEach((i) => {
        if (!state.fill[i] || locked(i)) return;
        drop(state.wrong, i);
        if (state.fill[i] === pz.grid[i]) { state.right.push(i); drop(state.pencil, i); } else { state.wrong.push(i); bad++; }
      });
      return bad;
    }
    function checkDone(typed) {
      const cells = open();
      if (cells.some((i) => !state.fill[i])) return;
      if (cells.every((i) => state.fill[i] === pz.grid[i])) return finish();
      if (typed) ZG.toast("All filled in, but something's not right");
    }
    function finish() {
      const gaveUp = state.revealed.length === open().length;
      state.done = true; state.gaveUp = gaveUp; state.wrong = []; state.pencil = [];
      const s = ZG.stats.record(id, n, !gaveUp, ZG.timing(state, helped()));
      state.best = !!s.newBest;
      save(); render(); clock.paint();
      if (!gaveUp) {
        ZG.confetti(size > 9 ? 220 : 120);
        cellEls.forEach((c, i) => { c.style.animationDelay = `${(Math.floor(i / size) + (i % size)) * (size > 9 ? 22 : 45)}ms`; c.classList.add("wave"); });
        ZG.toast(`Solved${ZG.inTime(state)}!`, 2200);
      }
      setTimeout(showStats, gaveUp ? 600 : 1800);
    }

    function showStats() {
      const r = $("result"); r.innerHTML = "";
      if (state.done) {
        r.innerHTML = `<h2>${state.gaveUp ? "Here's the full grid" : "You solved it!"}</h2>${state.gaveUp || state.untimed ? "" : `<div class="big">${ZG.fmt(state.secs)}</div>`}${state.best ? '<span class="zg-best">New best time!</span>' : ""}<p class="zg-small">${state.gaveUp ? "Better luck next time." : helped() ? "With some help, so this time doesn't count toward your best" : "No help needed"}</p>${state.gaveUp ? "" : '<div class="zg-btns"><button class="zg-btn primary" id="share">Share result</button></div>'}`;
        if (!state.gaveUp) $("share").onclick = () => ZG.share(`${name} #${n} (${shape}) solved${ZG.inTime(state)}${helped() ? " with some help" : ""}\n${location.origin}/games/${id}/`);
      }
      $("stats").innerHTML = ZG.statsHTML(ZG.stats.load(id, n), state);
      ZG.open("dlg-stats");
    }

    ZG.setup({ id, name, helpKey: `zg-${id}-help`, stats: showStats });
    ZG.keyboard($("keyboard"), onKey, { enterLabel: "Next" });
    document.addEventListener("keydown", (e) => {
      if (ZG.keyTaken(e) || state.done) return;
      const moves = { ArrowLeft: [-1, "A"], ArrowRight: [1, "A"], ArrowUp: [-size, "D"], ArrowDown: [size, "D"] };
      if (moves[e.key]) {
        e.preventDefault();
        const [d, nd] = moves[e.key];
        if (dir !== nd && entryOf[cur][nd]) { dir = nd; return render(); }
        const ok = (i) => i >= 0 && i < N && (nd === "D" || Math.floor(i / size) === Math.floor(cur / size));
        let i = cur + d; while (ok(i) && pz.grid[i] === "#") i += d;
        if (ok(i)) cur = i;
        render();
      } else if (e.key === "Tab" && !(document.activeElement && document.activeElement !== document.body)) { e.preventDefault(); jump(e.shiftKey ? -1 : 1); render(); }
      else if (e.key === " ") { e.preventDefault(); const o = dir === "A" ? "D" : "A"; if (entryOf[cur][o]) dir = o; render(); }
      else if (e.key === "Delete") { erase(cur); save(); render(); }
    });
    $("prev").onclick = () => { if (!state.done) { jump(-1); render(); } };
    $("next").onclick = () => { if (!state.done) { jump(1); render(); } };
    $("pencil").onclick = () => { pencil = !pencil; render(); };
    $("tools").onclick = () => { $("auto").checked = !!state.auto; ZG.open("dlg-tools"); };
    $("auto").onchange = (e) => { state.auto = e.target.checked; if (state.auto) { state.checks++; mark(open()); } save(); render(); };
    document.querySelectorAll("[data-do]").forEach((b) => (b.onclick = () => {
      const [what, where] = b.dataset.do.split("-");
      if (what === "clear") {
        if (!confirm("Clear every letter you've typed? The clock keeps going.")) return;
        open().forEach((i) => { if (!state.revealed.includes(i)) { drop(state.right, i); erase(i); } });
        ZG.close("dlg-tools"); save(); return render();
      }
      const cells = where === "cell" ? [cur] : where === "word" ? curEntry().cells : open();
      if (what === "reveal" && where === "all" && !confirm("Reveal the whole puzzle? This ends the game and breaks your streak.")) return;
      ZG.close("dlg-tools");
      if (what === "check") {
        if (!cells.some((i) => state.fill[i])) return ZG.toast("Nothing to check yet");
        state.checks++; const bad = mark(cells);
        ZG.toast(bad ? `${bad} square${bad > 1 ? "s" : ""} to fix` : "Everything there is correct");
      } else {
        if (where === "all") { state.right = []; state.revealed = []; }
        cells.forEach((i) => { if (locked(i)) return; if (where !== "all" && state.fill[i] === pz.grid[i]) { state.checks++; state.right.push(i); } else state.revealed.push(i); state.fill[i] = pz.grid[i]; drop(state.wrong, i); drop(state.pencil, i); });
      }
      save(); render(); checkDone();
    }));

    // Big grids get a zoom button on small screens.
    const applyZoom = () => {
      const small = innerWidth < 560 && size > 9;
      $("zoom").classList.toggle("hidden", !small);
      const z = small && ZG.store.get(`zg-${id}-zoom`, size > 15);
      document.body.classList.toggle("x-zoomed", z); $("zoom").setAttribute("aria-pressed", z); $("zoom").classList.toggle("primary", z);
      if (state) render();
    };
    $("zoom").onclick = () => { ZG.store.set(`zg-${id}-zoom`, !document.body.classList.contains("x-zoomed")); applyZoom(); };
    window.addEventListener("resize", applyZoom);
    // Clue bar: under the grid on a wide screen, just above the keyboard on a phone.
    const wide = matchMedia("(min-width: 900px)"), clueBar = document.querySelector(".x-clue");
    const placeClue = () => { if (wide.matches) document.querySelector(".x-play").append(clueBar); else document.getElementById("keyboard").before(clueBar); };
    wide.addEventListener("change", placeClue); placeClue();

    clock = ZG.clock({ state: () => state, save });
    load(); applyZoom();
    ZG.onNewDay(D, () => n, load);
    ZG.tickCountdown(D);
    window.__cross = { get pz() { return pz; }, get state() { return state; }, get cur() { return cur; }, get dir() { return dir; } };
  };
})();
