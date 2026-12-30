# Zainle: The Official Zain Safavi Games

The site opens on a landing page (`public/index.html`) listing every game, with
the player's progress for the day and a **Your stats** table. Puzzles change at
the player's local midnight, save progress in the browser, track stats, streaks
and speed, have light and dark mode, and share a spoiler-free result.

| Game | Path | What you do | Puzzles |
|---|---|---|---|
| **Zainle** | `/zainle/` | Word ladder: change one letter at a time to reach ZAIN | 1,460 days |
| **Mini** | `/games/mini/` | 5×5 crossword | 120 days |
| **Midi** | `/games/midi/` | 9×9 crossword | 365 days |
| **Maxi** | `/games/maxi/` | 15×15 crossword | 180 days |
| **Mega** | `/games/mega/` | 21×21 crossword, **new every Sunday** | 60 weeks |
| **Acrostic** | `/games/acrostic/` | Clue answers fill in a hidden saying | 69 days |
| **Quads** | `/games/quads/` | Sort 16 words into 4 groups | 120 days, hand-written |
| **Threads** | `/games/threads/` | Find themed words snaking through a 6×8 grid | 730 days |
| **Comb** | `/games/comb/` | Make words from 7 letters using the center one | 730 days |
| **Orbit** | `/games/orbit/` | Chain words across three rings to use all 12 letters | 365 days, each possible in two words |
| **Duel** | `/games/duel/` | Word-tile match against the computer, or a friend on the same phone | Endless (made from the date) |
| **Sudoku** | `/games/sudoku/` | Easy, medium and hard | 365 days × 3, one answer each, no guessing |
| **Domino** | `/games/domino/` | Place dominoes so every region's rule holds | 365 days × 3, one answer each |
| **Facets** | `/games/facets/` | Match layered patterns in one long chain | Endless (made from the date) |

After its last puzzle, a game tells players there's nothing new left (a banner in
the game and a label on the landing page) and replays its puzzles from the first
one. If you add puzzles, update that game's `total` in `ZG.GAMES`
(`public/games/common.js`); `npm test` fails if they don't match. All of these
are original games with their own names, words, clues and art.

### Speed

Every game has a clock under its title. It runs only while the puzzle is on
screen (not in a hidden tab, or with a dialog open), and tapping it pauses. Each
game's stats show this puzzle's time, the best and the average. Only wins count,
and solves that used Check, Reveal or Hint are left out of best and average.
Comb times how fast you reach the Brilliant rank. The code is `ZG.clock` and
`ZG.stats` in `public/games/common.js`.

### Changing the puzzles

| Command | What it rebuilds |
|---|---|
| `npm test` | Checks every scheduled puzzle in every game |
| `npm run build:crosswords` | Midi, Maxi, Mega from the grids and clues in `scripts/content/` |
| `npm run build:acrostic` | Acrostic, from `scripts/content/acrostic.txt` |
| `npm run build:words` | Shared dictionary, Orbit, and the words Duel's computer knows |
| `npm run build:sudoku` | Sudoku |
| `npm run build:games` | Quads, Threads, Comb, Mini, Domino (Threads takes minutes; `SKIP_THREADS=1` skips it) |

- **Edit a crossword clue:** change its line in `scripts/content/crossword-clues.txt`
  (one per line; ` | ` separates alternative clues), then `npm run build:crosswords`.
- **Add more grids:** `node scripts/crossword-fill.mjs midi 400` (or `maxi`, `mega`)
  adds grids after the existing ones, using only words that have a clue. Then
  rebuild. The daily order of existing puzzles doesn't change.
- **Make Mega daily:** remove `period: 7` for `mega` in
  `scripts/build-crosswords.mjs` and in `ZG.GAMES` in `public/games/common.js`.

When you change a file, bump its `?v=` in the pages that load it.

---

## Zainle: get to ZAIN

A daily word ladder game. Everyone gets the same 4-letter start word each day
and must reach **ZAIN** by changing **one letter at a time**, where every step
is a real English word. The fewest possible steps is **par**.

```
HALL → HAIL → MAIL → MAIN → ZAIN      (par 4)
```

## How the game works

| Rule | Detail |
|---|---|
| One change per step | Exactly one letter changes. No adding, removing or rearranging. |
| Real words only | Every step must be in the dictionary (3,189 four-letter words). |
| Par | The true shortest route to ZAIN, computed over the *whole* dictionary, so nobody can beat it. |
| Daily word | A new puzzle at the player's local midnight. Puzzle #1 (PINS) was 5 Nov 2026. |
| Difficulty curve | Monday is par 3, then it climbs to par 6 at the weekend. |
| Wordle-style play | Type the next word into the empty row and press Enter. Letters already in ZAIN's position turn green. |
| Stuck? | "Show the answer" (in stats) reveals the shortest route but counts as a loss. |
| Yesterday's answer | Shows the previous day's shortest route. |
| Practice | Endless random puzzles from the same pool. |
| Stats | Played, solved %, at-par count, streaks, steps-over-par chart (stored in the browser). |
| Share | Spoiler-free emoji grid: 🟩 = letter in ZAIN's spot, ⬛ = not yet. |

### Example share
```
Zainle #4 3/3 ⭐
BAIL → ZAIN

⬛🟩🟩⬛
⬛🟩🟩⬛
⬛🟩🟩🟩
🟩🟩🟩🟩
```

## The puzzle database

`scripts/generate.mjs` builds it all from the open SCOWL word list:

1. **Dictionary:** every 4-letter word up to SCOWL size 70 is accepted as a guess.
   Words at size 35 or below are the "common" set.
2. **Search:** a breadth-first search outward from ZAIN finds the distance of every word.
3. **Start words:** common words 3–7 steps away whose shortest route uses only
   common words, so the intended answer never needs an obscure word. Words in
   `scripts/blocklist.txt` are never used as start words or in solutions.
   This gives **630 start words**.
4. **Schedule:** a seeded shuffle assigns one word per day for **4 years (1,460 days)**,
   matched to the weekday difficulty. No word repeats until all 630 are used.

Outputs:
- `public/words.js`: the dictionary
- `public/puzzles.js`: the daily schedule and the Unlimited pool
- `data/schedule.csv`: a readable calendar with every day's answer (keep private!)

To change the launch date, schedule length or shuffle, edit the constants at the
top of `scripts/generate.mjs` and run:

```bash
npm install
npm run generate
npm test          # checks every puzzle is solvable at its par
```

## Running it

It's a static site with no build step and no backend.

```bash
npm start         # http://localhost:8080
```

### Merriam-Webster word checks

Words not in the built-in list are checked live against Merriam-Webster's
Collegiate Dictionary via `/api/word?w=xxxx` (headwords and inflections;
abbreviations and proper nouns don't count). Answers are cached in the
Worker. Needs a free key from dictionaryapi.com saved as the Worker secret
`MW_API_KEY` (Cloudflare → zainle → Settings → Variables and Secrets).

### Visitor counts

`src/worker.js` keeps anonymous daily counts in a Durable Object: each browser
gets a random id in its own storage, and the game pings `/api/event` on visit,
first move, solve and give-up (daily puzzle only). No names, IPs or cookies.
Daily totals: `/api/stats` (JSON) or `/api/stats?format=csv`.

### Hosting

Live at **https://zainle.amirakhwand.workers.dev** on Cloudflare Workers.
`wrangler.jsonc` tells Cloudflare to serve the `public/` folder, and every
push to `main` redeploys it automatically.

Cloudflare build settings (Worker → Settings → Builds): production branch
`main`, build command empty, deploy command `npx wrangler deploy`.
To check which version is live, open **About** in the game. When you ship
changes, bump `?v=` in `public/index.html` so phones fetch the new files.

The old GitHub Pages address (amirakhwand.github.io/zain) now just redirects
to the new link (`redirect/` and `.github/workflows/pages.yml`).
