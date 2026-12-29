// Home and topic screens: parts of speech, topics, blocks.

import {
  blockItems,
  blockName,
  done,
  fill,
  firstOpen,
  nBlocks,
  nextMode,
  openRounds,
  passes,
  resume,
  shuffle,
} from "./blocks.js";
import { LEARN_RULE, LOCKED, MODES, PASSES, SECS } from "./config.js";
import { ITEMS, VERBS } from "./data.js";
import { go, render } from "./main.js";
import { selected } from "./prefs.js";
import { state, stats } from "./progress.js";
import { start } from "./round.js";
import { moveHint } from "./settings.js";
import { loaded, rounds, setTab } from "./state.js";
import { lineIcon, withIcon } from "./icons.js";
import { btn, el, svgEl } from "./util.js";

// ---- navigation: home (parts of speech) -> topics -> blocks
/** @type {{ id: string, name: string, pic: string, topics: string[], open?: boolean, unit?: string }[]} */
export const POS = [
  {
    id: "verb",
    name: "Глаголы",
    pic: "verbs",
    topics: ["inf", "per", "prat", "perf", "modal"],
    open: true,
    unit: "слов",
  },
  {
    id: "noun",
    name: "Существительные",
    pic: "nouns",
    topics: ["noun", "plur"],
    open: true,
    unit: "слов",
  },
  { id: "prep", name: "Предлоги", pic: "prep", topics: ["prep"], open: true, unit: "предлогов" },
  { id: "adj", name: "Прилагательные", pic: "adj", topics: ["adj", "comp"], open: true, unit: "слов" },
  // in the works: shown on the home screen with a lock
  {
    id: "pron",
    name: "Местоимения",
    pic: "person",
    topics: ["wfrag", "ppers", "pposs"],
    open: true,
    unit: "слов",
  },
  { id: "num", name: "Числительные", pic: "num", topics: ["num"], open: true, unit: "слов" },
  { id: "adv", name: "Наречия", pic: "clock", topics: ["adv"], open: true, unit: "слов" },
  { id: "conj", name: "Союзы", pic: "link", topics: ["conj"], open: true, unit: "слов" },
];
const TOPIC_PIC = {
  inf: "type",
  per: "person",
  prat: "clock",
  perf: "history",
  prep: "prep",
  noun: "tag",
  plur: "people",
  adj: "adj",
  comp: "trend",
  modal: "key",
  ppers: "hand",
  pposs: "bag",
  wfrag: "question",
  num: "num",
  adv: "clock",
  conj: "link",
};
// "1 слово", "2 слова", "5 слов"
export const ruNum = (n, one, few, many) =>
  n +
  " " +
  (n % 10 === 1 && n % 100 !== 11
    ? one
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)
      ? few
      : many);
const nWords = (sec) => ruNum(ITEMS[sec].length, "слово", "слова", "слов");
const nVerbs = () => ruNum(ITEMS.per.length / 6, "глагол", "глагола", "глаголов");
// counted from the data, so they follow new words
export const TOPIC_SUB = {
  inf: nWords("inf"),
  per: ruNum(ITEMS.per.length, "форма", "формы", "форм") + " A1: " + nVerbs() + " × 6 лиц",
  prat: ruNum(ITEMS.prat.length, "глагол", "глагола", "глаголов") + " A1–B1",
  perf: ruNum(ITEMS.perf.length, "глагол", "глагола", "глаголов") + " A1–B1",
  modal: ruNum(ITEMS.modal.length, "предложение", "предложения", "предложений") + ": kann, muss, darf…",
  prep: ruNum(ITEMS.prep.length, "предлог", "предлога", "предлогов") + " A1–A2",
  noun: nWords("noun") + " A1–A2: der, die, das",
  plur: nWords("plur") + " A1–A2: die Väter",
  adj: nWords("adj") + " A1–A2",
  comp: nWords("comp") + " A1–A2: größer, am größten",
  wfrag: nWords("wfrag") + " A1–A2: wer, wo, wann…",
  num: nWords("num") + " A1: drei, zwanzig, der erste",
  adv: nWords("adv") + " A1: hier, heute, oft…",
  conj: nWords("conj") + " A1–A2: und, aber, weil…",
};
// a part of speech is open while at least one of its topics is
const posOpen = (p) => !!p.open && !!p.topics && p.topics.some((t) => !LOCKED[t]);
export const posOf = (sec) => POS.find((p) => p.topics.includes(sec)) || POS[0];
// "Глаголы · Инфинитив", or just "Предлоги" when the part of speech has one topic
export const secLabel = (sec) => {
  const p = posOf(sec);
  return p.topics.length > 1 ? p.name + " · " + SECS[sec] : p.name;
};
// the padlock of what is not open yet
export const lockIcon = () =>
  svgEl(
    {
      class: "lk",
      viewBox: "0 0 24 24",
      width: "14",
      height: "14",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    },
    [
      ["rect", { x: "5", y: "11", width: "14", height: "9", rx: "2" }],
      ["path", { d: "M8 11V8a4 4 0 0 1 8 0v3" }],
    ],
  );
function lockNote(text) {
  const m = el(
    "div",
    { className: "m", style: "display:flex;align-items:center;gap:4px" },
    lockIcon(),
    el("span", { textContent: text }),
  );
  return m;
}
// a share as percent with tenths, a comma, no ",0": 0%, 0,4%, 12,7%, 50%
const pct = (f) => String(Math.round(f * 1000) / 10).replace(".", ",") + "%";
// a progress bar; none while nothing is done (an empty bar says nothing: the line above says "ещё не начато")
const bar = (f) =>
  f > 0
    ? el("div", { className: "pb" }, el("i", { style: "width:" + Math.max(1, Math.round(f * 100)) + "%" }))
    : null;
// page header for nested screens: back like in a round, a big title, where you are under it
export function pageTop(title, sub, to, toName = "назад") {
  const back = Object.assign(
    withIcon(
      btn("←", () => (typeof to === "function" ? to() : go(to)), "back"),
      "back",
      22,
      2.2,
    ),
    { title: "Назад: " + toName },
  );
  back.setAttribute("aria-label", "Назад: " + toName);
  return el(
    "div",
    { className: "top ph" },
    back,
    el(
      "div",
      { className: "rtitle" },
      el("b", { textContent: title }),
      sub ? el("small", { textContent: sub }) : null,
    ),
  );
}
function resumeInfo() {
  /** @type {StoredRound | null} */
  let best = null,
    bt = 0;
  for (const r of Object.values(rounds)) {
    if (!r || !Array.isArray(r.answers) || !r.answers.length || r.kind !== "block" || LOCKED[r.section])
      continue;
    const t = Math.max(...r.answers.map((a) => a.t || 0));
    if (t > bt) {
      bt = t;
      best = r;
    }
  }
  const sec = best ? best.section : "inf",
    open = openRounds(sec).find((r) => r.kind === "block");
  if (open)
    return {
      sec,
      b: open.block,
      run: open,
      sub:
        "Блок " +
        blockName(sec, open.block) +
        " · " +
        MODES[open.mode] +
        ", " +
        done(open) +
        " из " +
        open.size,
      prog: fill(sec, open.block),
      label: "Продолжить",
    };
  const b = best ? firstOpen(sec) : 0,
    m = nextMode(sec, b);
  return {
    sec,
    b,
    m,
    sub:
      "Блок " +
      blockName(sec, b) +
      " · " +
      (m ? MODES[m] + ", прогон " + (passes(sec, b, m) + 1) + " из " + PASSES : "всё пройдено"),
    prog: fill(sec, b),
    label: best ? "Продолжить" : "Начать",
  };
}
function goResume(ri) {
  setTab(ri.sec);
  selected[ri.sec] = ri.b;
  if (ri.run) return resume(ri.run.id);
  if (ri.m) return start(ri.sec, shuffle(blockItems(ri.sec, ri.b, ri.m)), ri.m, ri.b);
  render();
}
// "Следующий шаг": where to go on
function resumeCard(ri) {
  return el(
    "div",
    { className: "card cont" },
    el("div", { className: "cap", textContent: "Следующий шаг" }),
    el("div", { className: "t", textContent: secLabel(ri.sec) }),
    el("div", { className: "s", textContent: ri.sub }),
    bar(ri.prog),
    btn(ri.label, () => goResume(ri), "primary"),
  );
}
// a part of speech that is open: the share of what is learned
function posRow(p) {
  const k = p.topics.find((t) => !LOCKED[t]) || p.topics[0],
    st = loaded ? stats(k) : {},
    learned = Object.values(st).filter((x) => state(x) === "good").length,
    all = ITEMS[k].length;
  // straight to the blocks of its first open topic; the other topics are tabs there
  return el(
    "button",
    { type: "button", className: "row2 pos", onclick: () => go(k) },
    el("div", { className: "ico" }, lineIcon(p.pic, 28)),
    el(
      "div",
      { className: "b" },
      el("div", { className: "n", textContent: p.name }),
      el("div", {
        className: "m",
        textContent:
          (p.unit === "предлогов"
            ? ruNum(all, "предлог", "предлога", "предлогов")
            : ruNum(all, "слово", "слова", "слов")) +
          " · " +
          (learned ? "выучено " + learned + " (" + pct(learned / all) + ")" : "ещё не начато"),
      }),
      bar(learned / all),
    ),
    withIcon(el("span", { className: "chv", textContent: "›" }), "next", 20),
  );
}
// what is still in the works: one quiet card, the parts of speech as small tags; one with planned topics
// opens to show them, the others are just named
function soonCard(parts) {
  const tags = parts.map((p) => {
    const n = p.topics ? p.topics.length : 0;
    return n
      ? el("button", { type: "button", className: "chip soon", onclick: () => go("pos:" + p.id) }, p.name)
      : el("span", { className: "chip soon" }, p.name);
  });
  return el(
    "div",
    { className: "card soonc" },
    el(
      "div",
      { className: "soonh" },
      lockIcon(),
      el("b", { textContent: "Скоро" }),
      el("span", { className: "mute", textContent: "в разработке" }),
    ),
    el("div", { className: "chips" }, ...tags),
  );
}
export function renderHome(view) {
  if (loaded) {
    const h = moveHint();
    if (h) view.append(h);
    view.append(resumeCard(resumeInfo()));
  } else view.append(el("div", { className: "card", textContent: "Загружаю прогресс…" }));
  view.append(el("h2", { className: "hsec", textContent: "Части речи" }));
  for (const p of POS.filter(posOpen)) view.append(posRow(p));
  const soon = POS.filter((x) => !posOpen(x));
  if (soon.length) view.append(soonCard(soon));
  view.append(
    el("p", {
      className: "foot mute",
      textContent: "Выучено — " + LEARN_RULE + ".",
    }),
  );
}
// the whole list of the verbs as a page of its own (words.html, for search too): it belongs to the part of
// speech, not to one of its topics
export function allVerbs() {
  const n = VERBS.length;
  return el(
    "a",
    { className: "lrow", href: "words.html#verbs" },
    el("span", { textContent: "Все глаголы A1–B2 списком" }),
    el("span", { className: "mute", textContent: String(n) }),
  );
}
// the topics of a part of speech as a row of tabs over its blocks: the open ones switch, the others are locked
export function topicTabs(p, sec) {
  const row = el(
    "div",
    { className: "ttabs" },
    ...p.topics.map((k) => {
      if (LOCKED[k])
        return el("span", { className: "ttab off", title: SECS[k] + " — в разработке" }, lockIcon(), SECS[k]);
      const b = el(
        "button",
        { type: "button", className: k === sec ? "ttab on" : "ttab", onclick: () => go(k) },
        SECS[k],
      );
      b.setAttribute("aria-pressed", k === sec ? "true" : "false");
      return b;
    }),
  );
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Темы");
  return row;
}
// a part of speech with an open topic opens on its blocks; one still in the works shows its topics, locked
export function posTarget(t) {
  if (!String(t).startsWith("pos:")) return t;
  const p = POS.find((x) => "pos:" + x.id === t);
  return p?.topics.find((k) => !LOCKED[k]) ?? t;
}
export function renderTopics(view, id) {
  const p = POS.find((x) => x.id === id) || POS[0];
  view.append(pageTop(p.name, "", "home", "Учить"));
  for (const k of p.topics) {
    if (LOCKED[k]) {
      view.append(
        el(
          "div",
          { className: "row2 off" },
          el("div", { className: "ico" }, lineIcon(TOPIC_PIC[k])),
          el(
            "div",
            { className: "b" },
            el("div", { className: "n", textContent: SECS[k] }),
            lockNote("в разработке"),
          ),
        ),
      );
      continue;
    }
    let f = 0;
    if (loaded) for (let b = 0; b < nBlocks(k); b++) f += fill(k, b);
    f /= nBlocks(k);
    view.append(
      el(
        "button",
        { type: "button", className: "row2", onclick: () => go(k) },
        el("div", { className: "ico" }, lineIcon(TOPIC_PIC[k])),
        el(
          "div",
          { className: "b" },
          el("div", { className: "n", textContent: SECS[k] }),
          el("div", {
            className: "m",
            textContent: TOPIC_SUB[k] + " · пройдено " + Math.round(f * 100) + "%",
          }),
          bar(f),
        ),
        withIcon(el("span", { className: "chv", textContent: "›" }), "next", 20),
      ),
    );
  }
}
