// A round in progress: start, answer, next, grade.

import { warmAudio } from "./audio.js";
import { BLOCK_V, abandon, openRounds } from "./blocks.js";
import { render } from "./main.js";
import { auto } from "./prefs.js";
import { dirty, round, rounds, setRound } from "./state.js";
import { flush } from "./store.js";
import { $, norm, plain, strip } from "./util.js";

// short pause so the green answer is visible; longer when the spelling differs
export function advance() {
  const r = round;
  if (!r || !auto || !r.result?.ok) return;
  const i = r.i;
  setTimeout(
    () => {
      if (round === r && r.i === i && r.result) next();
    },
    r.result.exact === false ? 2000 : 700,
  );
}
export function start(sec, list, mode, block, kind) {
  if (!list.length) return;
  const at = Date.now();
  const same = openRounds(sec).filter(
    (x) => x.mode === mode && x.block === block && x.kind === (kind || "block"),
  );
  for (const r of same) abandon(r.id);
  let rid = "r_" + at,
    k = 0;
  while (rounds[rid]) rid = "r_" + at + "_" + ++k;
  setRound({
    id: rid,
    at,
    sec,
    list,
    mode,
    block,
    kind: kind || "block",
    i: 0,
    result: null,
    hint: false,
    own: false,
    open: false,
    options: null,
    results: [],
  });
  render();
  warmAudio(list);
}
export function save(v, ok, text) {
  if (!round) return;
  if (!rounds[round.id])
    rounds[round.id] = {
      section: round.sec,
      mode: round.mode,
      block: round.block,
      kind: round.kind,
      lv: round.kind === "block" ? BLOCK_V : undefined,
      size: round.list.length,
      list: round.list.map((w) => w.key),
      at: round.at,
      answers: [],
    };
  const rec = rounds[round.id];
  rec.answers ??= [];
  rec.answers.push({
    n: v.key,
    vn: v.vn,
    p: v.p,
    de: v.de,
    m: round.mode,
    a: text,
    ok,
    // the learner's own cue helps as the letters do: in typing either keeps the word from counting as learned
    hint: round.hint || !!round.own,
    t: Date.now(),
  });
  round.results.push({ v, ok, text });
  rec.u = Date.now();
  dirty.add(round.id);
  flush();
}
export function answer(text, skip) {
  if (!round || round.result) return;
  const v = round.list[round.i];
  if (!skip) {
    if (!norm(text)) return;
    if (v.alt.some((a) => plain(a) === plain(text))) {
      const f = $("note");
      f.className = "fb mid";
      f.textContent = "По смыслу подходит, но здесь нужен другой глагол. Попробуй ещё.";
      return;
    }
    // a noun without der/die/das: not counted, just asked again
    if (v.sec === "noun" && !/^(der|die|das)\s/.test(norm(text))) {
      const f = $("note");
      f.className = "fb mid";
      f.textContent = "Напиши с артиклем: der, die или das.";
      return;
    }
  }
  const t = skip ? "" : strip(v, text);
  const ok = !skip && (plain(t) === plain(v.de) || (v.also || []).some((a) => plain(t) === plain(a)));
  const exact = ok && [v.de, ...(v.also || [])].some((a) => t === norm(a));
  round.result = { ok, exact, text: skip ? "" : text.trim() };
  // the panel's motion plays once, on the screen drawn now; a short buzz on a phone
  round.anim = true;
  try {
    window.navigator?.vibrate?.(ok ? 12 : [20, 60, 20]);
  } catch {}
  save(v, ok, round.result.text);
  render();
  advance();
}
export function next() {
  if (!round) return;
  round.i++;
  round.result = null;
  round.hint = false;
  round.own = false;
  round.open = false;
  round.ex = false;
  round.options = null;
  render();
}
export function grade(knew) {
  if (!round) return;
  save(round.list[round.i], knew, "");
  next();
}
