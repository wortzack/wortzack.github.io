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
import { LANG, tr, trn } from "./i18n.js";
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
/** @type {{ id: string, name: string, pic: string, topics: string[], open?: boolean }[]} */
export const POS = [
  {
    id: "verb",
    name: tr("pos.verb"),
    pic: "verbs",
    topics: ["inf", "per", "prat", "perf", "modal"],
    open: true,
  },
  {
    id: "noun",
    name: tr("pos.noun"),
    pic: "nouns",
    topics: ["noun", "plur"],
    open: true,
  },
  { id: "prep", name: tr("pos.prep"), pic: "prep", topics: ["prep"], open: true },
  { id: "adj", name: tr("pos.adj"), pic: "adj", topics: ["adj", "comp"], open: true },
  // in the works: shown on the home screen with a lock
  {
    id: "pron",
    name: tr("pos.pron"),
    pic: "person",
    topics: ["wfrag", "ppers", "pposs"],
    open: true,
  },
  { id: "num", name: tr("pos.num"), pic: "num", topics: ["num"], open: true },
  { id: "adv", name: tr("pos.adv"), pic: "clock", topics: ["adv"], open: true },
  { id: "conj", name: tr("pos.conj"), pic: "link", topics: ["conj"], open: true },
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
const nWords = (sec) => trn("count.word", ITEMS[sec].length);
const nVerbs = () => trn("count.verb", ITEMS.per.length / 6);
// counted from the data, so they follow new words
export const TOPIC_SUB = {
  inf: nWords("inf"),
  per: tr("topic.sub.per", { forms: trn("count.form", ITEMS.per.length), verbs: nVerbs() }),
  prat: trn("count.verb", ITEMS.prat.length) + " A1–B1",
  perf: trn("count.verb", ITEMS.perf.length) + " A1–B1",
  modal: trn("count.sentence", ITEMS.modal.length) + ": kann, muss, darf…",
  prep: trn("count.prep", ITEMS.prep.length) + " A1–A2",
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
// "Verbs · Infinitive", or just "Prepositions" when the part of speech has one topic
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
// a share as percent with tenths, no ",0", in the way of the language: 0%, 0,4%, 12,7%, 50% (en: 12.7%)
const pctFormat = new Intl.NumberFormat(LANG, { maximumFractionDigits: 1, useGrouping: false });
const pct = (f) => pctFormat.format(f * 100) + "%";
// a progress bar; none while nothing is done (an empty bar says nothing: the line above says "not started yet")
const bar = (f) =>
  f > 0
    ? el("div", { className: "pb" }, el("i", { style: "width:" + Math.max(1, Math.round(f * 100)) + "%" }))
    : null;
// page header for nested screens: back like in a round, a big title, where you are under it
export function pageTop(title, sub, to, toName = tr("nav.back")) {
  const back = Object.assign(
    withIcon(
      btn("←", () => (typeof to === "function" ? to() : go(to)), "back"),
      "back",
      22,
      2.2,
    ),
    { title: tr("nav.backTo", { to: toName }) },
  );
  back.setAttribute("aria-label", tr("nav.backTo", { to: toName }));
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
      sub: tr("home.resume.open", {
        name: blockName(sec, open.block),
        mode: MODES[open.mode],
        done: done(open),
        all: open.size,
      }),
      prog: fill(sec, open.block),
      label: tr("stage.resume"),
    };
  const b = best ? firstOpen(sec) : 0,
    m = nextMode(sec, b);
  return {
    sec,
    b,
    m,
    sub: m
      ? tr("home.resume.next", {
          name: blockName(sec, b),
          mode: MODES[m],
          n: passes(sec, b, m) + 1,
          all: PASSES,
        })
      : tr("home.resume.done", { name: blockName(sec, b) }),
    prog: fill(sec, b),
    label: best ? tr("stage.resume") : tr("stage.start"),
  };
}
function goResume(ri) {
  setTab(ri.sec);
  selected[ri.sec] = ri.b;
  if (ri.run) return resume(ri.run.id);
  if (ri.m) return start(ri.sec, shuffle(blockItems(ri.sec, ri.b, ri.m)), ri.m, ri.b);
  render();
}
// "Next step": where to go on
function resumeCard(ri) {
  return el(
    "div",
    { className: "card cont" },
    el("div", { className: "cap", textContent: tr("home.next") }),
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
          (p.id === "prep" ? trn("count.prep", all) : trn("count.word", all)) +
          " · " +
          (learned ? tr("home.learned", { n: learned, pct: pct(learned / all) }) : tr("home.notStarted")),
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
      el("b", { textContent: tr("soon.title") }),
      el("span", { className: "mute", textContent: tr("wip") }),
    ),
    el("div", { className: "chips" }, ...tags),
  );
}
export function renderHome(view) {
  if (loaded) {
    const h = moveHint();
    if (h) view.append(h);
    view.append(resumeCard(resumeInfo()));
  } else view.append(el("div", { className: "card", textContent: tr("loading.progress") }));
  view.append(el("h2", { className: "hsec", textContent: tr("home.pos") }));
  for (const p of POS.filter(posOpen)) view.append(posRow(p));
  const soon = POS.filter((x) => !posOpen(x));
  if (soon.length) view.append(soonCard(soon));
  view.append(
    el("p", {
      className: "foot mute",
      textContent: tr("home.rule", { rule: LEARN_RULE }),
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
    el("span", { textContent: tr("home.allVerbs") }),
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
        return el(
          "span",
          { className: "ttab off", title: tr("topic.lock.title", { topic: SECS[k] }) },
          lockIcon(),
          SECS[k],
        );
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
  row.setAttribute("aria-label", tr("topic.tabs"));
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
  view.append(pageTop(p.name, "", "home", tr("nav.learn")));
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
            lockNote(tr("wip")),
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
            textContent: tr("topic.done", { sub: TOPIC_SUB[k], pct: Math.round(f * 100) + "%" }),
          }),
          bar(f),
        ),
        withIcon(el("span", { className: "chv", textContent: "›" }), "next", 20),
      ),
    );
  }
}
