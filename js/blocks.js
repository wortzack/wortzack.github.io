// Blocks of words, passes, which rounds can be continued.

import { CORE, MODES, OPEN_LEVELS, PAIRS, PASSES, ROUND } from "./config.js";
import { BYKEY, ITEMS, VERBS } from "./data.js";
import { render } from "./main.js";
import { favWords, state, stats } from "./progress.js";
import { dirty, rounds, setRound } from "./state.js";
import { flush } from "./store.js";

// the words a section's blocks are cut from: verbs, or the prepositions themselves
// the verbs of a topic open only for some levels (Perfekt): those that have its items
const someVerbs = Object.fromEntries(
  Object.keys(OPEN_LEVELS)
    .filter((sec) => ITEMS[sec][0]?.vn)
    .map((sec) => {
      const has = new Set(ITEMS[sec].map((x) => x.vn));
      return [sec, VERBS.filter((v) => has.has(v.n))];
    }),
);
export const pool = (sec) =>
  sec === "prep" || sec === "adj" || sec === "comp" || sec === "wfrag" || sec === "modal"
    ? ITEMS[sec]
    : sec === "noun" || sec === "plur"
      ? ITEMS.noun
      : (someVerbs[sec] ?? VERBS);
// blocks go by level: the A1 words first, then A2, B1, B2; ROUND words a block,
// a tail of fewer than half a block joins the block before it, and so does a level that small
// block rounds name their block by number, with the version of the numbering in lv:
// none — saved before the split by level, no longer counted;
// 2 — before words were added to an earlier level (which moves the numbers): found by their words;
// 3 — before B1 became a level of its own (its words were in the last blocks of A2): found by their words too;
// 4 — now.
export const BLOCK_V = 4;
export const LEVELS = ["A1", "A2", "B1", "B2"];
const blockCache = {};
export function blocksOf(sec) {
  const l = pool(sec);
  if (blockCache[sec] && blockCache[sec].len === l.length) return blockCache[sec].list;
  const out = [];
  for (const lv of LEVELS) {
    const words = l.filter((v) => v.level === lv);
    if (!words.length) continue;
    const last = out[out.length - 1];
    if (words.length < ROUND / 2 && last) {
      last.words.push(...words);
      last.to += words.length;
      continue;
    }
    for (let i = 0; i < words.length; i += ROUND) {
      const part = words.slice(i, i + ROUND),
        prev = out[out.length - 1];
      if (i && part.length < ROUND / 2) {
        prev.words.push(...part);
        prev.to += part.length;
      } else out.push({ level: lv, from: i + 1, to: i + part.length, words: part });
    }
  }
  blockCache[sec] = { len: l.length, list: out };
  return out;
}
// the block of a saved block round, by today's numbering; -1 if its words no longer make one block
const blockByWords = {};
const wordsOf = (sec, keys) =>
  [...new Set(keys.map((k) => (sec === "per" ? Math.floor(k / 10) : k)))].sort((a, b) => a - b).join(",");
function roundBlock(r) {
  if (!r) return -1;
  // early records have no kind: they are block rounds
  if (r.kind && r.kind !== "block") return r.block;
  if (r.lv === BLOCK_V) return r.block;
  // without a list (early records): the words answered; a finished pass has answered them all
  const keys = Array.isArray(r.list) ? r.list : Array.isArray(r.answers) ? r.answers.map((a) => a.n) : null;
  if ((r.lv !== 2 && r.lv !== 3) || !keys) return -1;
  const sec = r.section,
    list = blocksOf(sec);
  let m = blockByWords[sec];
  if (!m || m.list !== list) {
    m = blockByWords[sec] = { list, at: {} };
    list.forEach((x, i) => {
      m.at[
        wordsOf(
          sec,
          x.words.map((v) => v.n),
        )
      ] = i;
    });
  }
  const b = m.at[wordsOf(sec, keys)];
  return b === undefined ? -1 : b;
}
export const nBlocks = (sec) => blocksOf(sec).length;
export const blockWords = (sec, b) => (blocksOf(sec)[b] || { words: [] }).words;
export const blockRange = (sec, b) => {
  const x = blocksOf(sec)[b];
  return x ? x.from + "–" + x.to : "";
};
// the number of a block within its level, from 1: the tiles show it, the words' range goes with it in the names
export const blockNo = (sec, b) => {
  const list = blocksOf(sec),
    x = list[b];
  return x ? b - list.findIndex((y) => y.level === x.level) + 1 : 0;
};
// "A1 · 7 (61–70)"
export const blockName = (sec, b) => {
  const x = blocksOf(sec)[b];
  return x ? x.level + " · " + blockNo(sec, b) + " (" + x.from + "–" + x.to + ")" : "";
};
export const shuffle = (l) =>
  l
    .map((v) => [v, Math.random()])
    .sort((a, b) => a[1] - b[1])
    .map((p) => p[0]);
// a pass counts once every question of it has been answered
export function passes(sec, b, m) {
  return Math.min(
    PASSES,
    Object.values(rounds).filter(
      (r) =>
        r.section === sec &&
        (!r.kind || r.kind === "block") &&
        roundBlock(r) === b &&
        r.mode === m &&
        new Set((r.answers ?? []).map((a) => a.n)).size >= (r.size || ROUND),
    ).length,
  );
}
export const total = (sec, b) => CORE.reduce((n, m) => n + passes(sec, b, m), 0);
export const nextMode = (sec, b) => CORE.find((m) => passes(sec, b, m) < PASSES);
// unfinished rounds: saved with their question list, so they can be continued where they stopped
export const done = (r) => new Set(r.answers.map((a) => a.n)).size;
export function openRounds(sec) {
  return Object.entries(rounds)
    .filter(
      ([, r]) =>
        r &&
        r.section === sec &&
        Array.isArray(r.answers) &&
        Array.isArray(r.list) &&
        MODES[r.mode] &&
        !r.abandoned &&
        (r.kind !== "block" || roundBlock(r) >= 0) &&
        done(r) < (r.size ?? 0) &&
        r.list.every((k) => BYKEY[sec][k]),
    )
    .sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0))
    .map(([id, r]) => ({ id, ...r, block: r.kind === "block" ? roundBlock(r) : r.block }));
}
export const openFor = (sec, b, m) =>
  openRounds(sec).find((r) => r.kind === "block" && r.block === b && r.mode === m);
// 0..1: finished passes of a block plus the finished part of unfinished ones
export function fill(sec, b) {
  const open = openRounds(sec);
  return (
    CORE.reduce((t, m) => {
      const n = passes(sec, b, m),
        o = open.find((r) => r.kind === "block" && r.block === b && r.mode === m);
      return t + n + (o && n < PASSES ? done(o) / (o.size ?? 1) : 0);
    }, 0) /
    (PASSES * CORE.length)
  );
}
export function abandon(id) {
  const r = rounds[id];
  if (!r) return;
  r.abandoned = true;
  r.u = Date.now();
  dirty.add(id);
  flush();
}
export function resume(id) {
  const r = rounds[id],
    sec = r.section;
  const list = r.list.map((k) => BYKEY[sec][k]);
  setRound({
    id,
    at: r.at,
    sec,
    list,
    mode: r.mode,
    block: r.kind === "block" ? roundBlock(r) : r.block,
    kind: r.kind,
    i: Math.min(done(r), list.length),
    result: null,
    hint: false,
    open: false,
    options: null,
    results: (r.answers ?? []).map((a) => ({ v: BYKEY[sec][a.n], ok: !!a.ok, text: a.a || "" })),
  });
  render();
}
export const firstOpen = (sec) => {
  for (let b = 0; b < nBlocks(sec); b++) if (nextMode(sec, b)) return b;
  return 0;
};
export const badItems = (sec) => {
  const s = stats(sec);
  return ITEMS[sec].filter((v) => state(s[v.key]) === "bad");
};
// "Лица": pass 1 = ich+du, pass 2 = er+wir, pass 3 = ihr+sie, later passes pick two at random
function persPair(k) {
  return k < PASSES ? PAIRS[k] : shuffle([0, 1, 2, 3, 4, 5]).slice(0, 2);
}
export function blockItems(sec, b, m) {
  if (sec !== "per") return blockWords(sec, b).map((v) => BYKEY[sec][v.n]);
  const pair = persPair(passes("per", b, m));
  return blockWords(sec, b).flatMap((v) => pair.map((p) => BYKEY.per[v.n * 10 + p]));
}
function favItems(sec, two) {
  const fw = favWords(sec, two);
  if (sec !== "per") return fw.map((v) => BYKEY[sec][v.n]);
  return fw.flatMap((v) =>
    shuffle([0, 1, 2, 3, 4, 5])
      .slice(0, 2)
      .map((p) => BYKEY.per[v.n * 10 + p]),
  );
}
// the round of the favourites asks all of them, in a random order; two: only the ★★ ones
export const favList = (sec, two = false) => shuffle(favItems(sec, two));
