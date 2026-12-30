// Every clued word: Map word -> [clues]. Two hand-written files feed it:
//   content/mini-clues.mjs       short words, first written for Mini
//   content/crossword-clues.txt  one per line: WORD clue, with " | " between
//                                alternative clues for the same word
import { readFileSync } from "node:fs";
import mini from "../content/mini-clues.mjs";
export function clueBank() {
  const bank = new Map();
  const add = (w, c) => { if (!bank.has(w)) bank.set(w, []); if (!bank.get(w).includes(c)) bank.get(w).push(c); };
  for (const line of readFileSync(new URL("../content/crossword-clues.txt", import.meta.url), "utf8").split("\n")) {
    if (!line.trim() || line.startsWith("//")) continue;
    const k = line.indexOf(" "), w = line.slice(0, k);
    if (!/^[A-Z]{3,}$/.test(w)) throw new Error("Bad clue line: " + line);
    line.slice(k + 1).split(" | ").forEach((c) => add(w, c.trim()));
  }
  for (const [w, c] of Object.entries(mini)) add(w, c);
  return bank;
}
