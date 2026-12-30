// Statistics of a word and of a section, the favourites.

import { LANG, tr } from "./i18n.js";
import { pool } from "./blocks.js";
import { cloudUser } from "./cloud.js";
import { HINT_MAX, LEARN } from "./config.js";
import { ITEMS } from "./data.js";
import { dirty, rounds } from "./state.js";
import { starIcons } from "./icons.js";
import { flush } from "./store.js";
import { el } from "./util.js";

// what one answer does to the numbers of its word
function tally(x, a, roundAt) {
  x.seen++;
  x.last = a.t || roundAt;
  x.lastOk = !!a.ok;
  if (a.ok) {
    x.ok++;
    if ((a.m || "type") === "type") x.streak = a.hint ? 0 : x.streak + 1;
  } else {
    x.streak = 0;
    x.wrong.push(String(a.a || "—"));
  }
}
export function stats(sec) {
  const s = {};
  for (const v of ITEMS[sec]) s[v.key] = { seen: 0, ok: 0, streak: 0, last: 0, lastOk: false, wrong: [] };
  const played = Object.values(rounds)
    .filter((r) => r.section === sec && Array.isArray(r.answers))
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  for (const r of played)
    for (const a of r.answers ?? []) {
      if (a.m === "spell") continue; // the old spelling mode, removed
      if (s[a.n]) tally(s[a.n], a, r.at);
    }
  return s;
}
// good: LEARN correct in a row in typing without hint; bad: last answer wrong
export function state(x) {
  if (!x.seen) return "new";
  if (x.streak >= LEARN) return "good";
  return x.lastOk ? "mid" : "bad";
}
// favourites: one list for the verbs (all their sections), one for the prepositions
const favDoc = (sec) =>
  sec === "prep"
    ? "favprep"
    : sec === "noun" || sec === "plur"
      ? "favnoun"
      : sec === "adj" || sec === "comp"
        ? "favadj"
        : ["wfrag", "num", "adv", "conj"].includes(sec)
          ? "fav" + sec
          : sec === "modal"
            ? "favmodal"
            : "favorites";
export const favSet = (sec = "inf") => new Set((rounds[favDoc(sec)] && rounds[favDoc(sec)].list) || []);
// ★★, the hardest of the favourites: a list of its own, beside the favourites; it counts only for words
// that are favourites too, so the two lists, synced apart, can never disagree
const superDoc = (sec) => favDoc(sec) + "2";
export const superSet = (sec = "inf") => {
  const f = favSet(sec);
  return new Set(((rounds[superDoc(sec)] && rounds[superDoc(sec)].list) || []).filter((n) => f.has(n)));
};
/** 0 no star, 1 ★, 2 ★★ */
export const favLevel = (n, sec = "inf") => (favSet(sec).has(n) ? (superSet(sec).has(n) ? 2 : 1) : 0);
// the favourites, or with two only the ★★ ones
export const favWords = (sec = "inf", two = false) => {
  const f = two ? superSet(sec) : favSet(sec);
  return pool(sec).filter((v) => f.has(v.n));
};
// "My hint": the learner's own cue for a word (an association, a sound-alike), one record a word, kept
// under the name of its favourites list (favDoc), so a verb has one cue in all its sections. A cue taken away
// stays as an empty text with its time: the other devices learn of it as of any later edit.
// Every language has cues of its own (a sound-alike works in one language only): the name ends with the
// language, except for Russian, the first one, whose records keep the names they have had
export const hintId = (n, sec, lang = LANG) => favDoc(sec) + "_h" + n + (lang === "ru" ? "" : "_" + lang);
export const ownHint = (n, sec = "inf") => {
  const r = rounds[hintId(n, sec)];
  return (r && typeof r.text === "string" && r.text) || "";
};
export function setOwnHint(n, sec, text) {
  const t = String(text ?? "")
    .trim()
    .slice(0, HINT_MAX);
  const id = hintId(n, sec);
  if (t === ownHint(n, sec) || (!t && !rounds[id])) return;
  rounds[id] = { section: "hint", list: [n], text: t, u: Date.now() };
  dirty.add(id);
  flush();
}
function writeList(id, set) {
  rounds[id] = { section: "fav", list: [...set].sort((a, b) => a - b), u: Date.now() };
  // starred without signing in: on sign-in this list joins the one in the cloud instead of replacing it
  if (!cloudUser) rounds[id].g = 1;
  dirty.add(id);
}
// set a word's stars: 0, 1 or 2
export function setFav(n, sec, level) {
  const f = favSet(sec),
    two = superSet(sec);
  if (level ? !f.has(n) : f.has(n)) {
    if (level) f.add(n);
    else f.delete(n);
    writeList(favDoc(sec), f);
  }
  if (level === 2 ? !two.has(n) : two.has(n)) {
    if (level === 2) two.add(n);
    else two.delete(n);
    writeList(superDoc(sec), two);
  }
  flush();
}
// a star on or off (off takes the second one too)
function toggleFav(n, sec = "inf") {
  setFav(n, sec, favSet(sec).has(n) ? 0 : 1);
}
// a tap on the star goes round: ☆ → ★ → ★★ → ☆
const cycleFav = (n, sec = "inf") => setFav(n, sec, (favLevel(n, sec) + 1) % 3);
const STAR_TEXT = ["☆", "★", "★★"];
const STAR_LABEL = [tr("star.add"), tr("star.addSuper"), tr("star.remove")];
export function starBtn(v, after) {
  const n = v.vn || v.n;
  const b = el("button", { type: "button", className: "star" });
  const upd = () => {
    const k = favLevel(n, v.sec);
    const ico = starIcons(k);
    if (ico) b.replaceChildren(...ico);
    else b.textContent = STAR_TEXT[k];
    b.className = k === 2 ? "star two" : "star";
    b.setAttribute("aria-pressed", String(k > 0));
    b.setAttribute("aria-label", STAR_LABEL[k]);
    b.title = STAR_LABEL[k];
  };
  upd();
  b.onclick = () => {
    cycleFav(n, v.sec);
    upd();
    if (after) after();
  };
  return b;
}
