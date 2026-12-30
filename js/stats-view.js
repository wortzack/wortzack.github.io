// The statistics screen.

import { blockRange, blockWords, blocksOf, nBlocks } from "./blocks.js";
import { LEARN_RULE, LOCKED, PERSONS, SECS } from "./config.js";
import { BYKEY, ITEMS, VERBS } from "./data.js";
import { pageTop, secLabel } from "./home.js";
import { tr } from "./i18n.js";
import { render } from "./main.js";
import { favLevel, state, stats } from "./progress.js";
import { backName } from "./settings.js";
import { backFromStats, setStatPick, setStatSec, statPick, statSec } from "./state.js";
import { btn, el } from "./util.js";

// only the open topics; with one of them there is nothing to switch
function topicSwitch(sec) {
  const open = Object.keys(SECS).filter((k) => !LOCKED[k]);
  if (open.length < 2) return el("div", { className: "mute sub", textContent: secLabel(sec) });
  const seg = el("div", { className: "segc" });
  for (const k of open) {
    const x = btn(SECS[k], () => {
      setStatSec(k);
      render();
    });
    x.setAttribute("aria-pressed", String(k === sec));
    seg.append(x);
  }
  return seg;
}
// three numbers, the split bar and its legend
function statSummary(all, N) {
  const seen = all.reduce((a, x) => a + x.seen, 0),
    ok = all.reduce((a, x) => a + x.ok, 0);
  const count = (k) => all.filter((x) => state(x) === k).length;
  const cg = count("good"),
    cm = count("mid"),
    cb = count("bad"),
    cn = count("new");
  const num3 = (label, val) =>
    el(
      "div",
      { className: "num" },
      el("b", {}, ...val),
      el("span", { className: "mute", textContent: label }),
    );
  const seg1 = (n, c) => el("i", { style: "width:" + (n / N) * 100 + "%;background:var(--st-" + c + ")" });
  return [
    el(
      "div",
      { className: "nums3" },
      num3(tr("stats.learned"), [
        String(cg),
        el("small", { textContent: " " + tr("result.of", { all: N }) }),
      ]),
      num3(tr("stats.right"), [seen ? Math.round((ok / seen) * 100) + "%" : "—"]),
      num3(tr("stats.answers"), [String(seen)]),
    ),
    el("div", { className: "pb split" }, seg1(cg, "good"), seg1(cm, "mid-line"), seg1(cb, "bad")),
    el(
      "div",
      { className: "legend" },
      el("span", { style: "--c:var(--st-good)", textContent: tr("stats.legend.good", { n: cg }) }),
      el("span", { style: "--c:var(--st-mid-line)", textContent: tr("stats.legend.mid", { n: cm }) }),
      el("span", { style: "--c:var(--st-bad)", textContent: tr("stats.legend.bad", { n: cb }) }),
      el("span", { style: "--c:var(--line)", textContent: tr("stats.legend.new", { n: cn }) }),
    ),
  ];
}

const STAT_WORD = {
  good: tr("stats.state.good"),
  mid: tr("stats.state.mid"),
  bad: tr("stats.state.bad"),
  new: tr("stats.state.new"),
};
// one square of a word; a tap shows the word under its row
function wordSquare(sec, v, s) {
  const x = s[v.n],
    k = state(x),
    fav = favLevel(v.n, sec),
    word = { de: v.de, tr: v.mean, state: STAT_WORD[k], ok: x.ok, seen: x.seen },
    about = x.seen ? tr("stats.word.seen", word) : tr("stats.word", word);
  const q = btn(
    ["", "★", "★★"][fav],
    () => {
      setStatPick(statPick === v.n ? null : v.n);
      render();
    },
    "sq " + k + (fav ? " fav" : "") + (fav === 2 ? " two" : ""),
  );
  q.title = about;
  q.setAttribute("aria-label", about);
  q.setAttribute("aria-pressed", String(statPick === v.n));
  return q;
}
function pickNote(v, s) {
  const x = s[v.n];
  return el(
    "div",
    { className: "pick" },
    el("b", { lang: "de", textContent: v.de }),
    " — " + v.mean,
    el("small", {
      textContent: x.seen
        ? tr("stats.pick.seen", { state: STAT_WORD[state(x)], ok: x.ok, seen: x.seen })
        : STAT_WORD[state(x)],
    }),
  );
}
// one row per block, one square per word
function statBlocks(sec, s) {
  // one column a word, as many as the biggest block: a short block keeps its squares' size
  let most = 0;
  for (let b = 0; b < nBlocks(sec); b++) most = Math.max(most, blockWords(sec, b).length);
  const grid = el("div", { className: "card lst bgrid", style: "--n:" + most });
  /** @type {string | null} */
  let lvl = null;
  for (let b = 0; b < nBlocks(sec); b++) {
    // the level once as a heading, the numbers of the words on the row: "11–20"
    const l = blocksOf(sec)[b].level;
    if (l !== lvl) {
      lvl = l;
      grid.append(el("div", { className: "blv", textContent: l }));
    }
    const words = blockWords(sec, b);
    const row = el(
      "div",
      { className: "brow" },
      el("span", { className: "bl", textContent: blockRange(sec, b) }),
      ...words.map((v) => wordSquare(sec, v, s)),
    );
    const picked = words.find((v) => statPick === v.n);
    grid.append(row);
    if (picked) grid.append(pickNote(picked, s));
  }
  return grid;
}
// the verbs by the six persons: the form, or "?" if it was not asked yet
function statPersons(sec, s) {
  const g = el("div", { className: "pers" });
  g.append(
    el("div", { className: "mute", textContent: tr("stats.persons.verb") }),
    ...PERSONS.map((p) => el("div", { className: "mute", textContent: p[0] })),
  );
  for (const v of VERBS.filter((x) => BYKEY.per[x.n * 10])) {
    g.append(
      el("div", {
        className: "cell",
        textContent: ["", "★ ", "★★ "][favLevel(v.n, sec)] + v.de,
      }),
    );
    for (let p = 0; p < 6; p++) {
      const it = BYKEY.per[v.n * 10 + p],
        x = s[it.key],
        k = state(x);
      g.append(
        el("div", {
          className: "cell " + k,
          title: tr("stats.form", { q: it.q, ok: x.ok, seen: x.seen }),
          textContent: k === "new" ? "?" : it.de,
        }),
      );
    }
  }
  return el("div", { className: "scroll" }, g);
}
// same list as the mistakes on the round result: prompt on the left, wrong → right on the right
function statErrors(s, errs) {
  const list = el("div", { className: "errs" });
  for (const v of errs) {
    const w = s[v.key].wrong,
      typed = [...new Set(w.filter((x) => x !== "—"))].slice(-3);
    list.append(
      el(
        "div",
        { className: "err" },
        el("span", {}, v.q, el("small", { textContent: tr("stats.errors.count", { n: w.length }) })),
        el(
          "span",
          {},
          el("s", { lang: "de", textContent: typed.length ? typed.join(", ") : "—" }),
          el("b", { lang: "de", textContent: v.show }),
        ),
      ),
    );
  }
  return el("div", { className: "card lst" }, list);
}

export function renderStats(view) {
  if (LOCKED[statSec]) setStatSec("inf");
  view.append(pageTop(tr("stats.title"), "", backFromStats, backName(backFromStats)));
  const sec = statSec,
    s = stats(sec),
    items = ITEMS[sec];
  view.append(topicSwitch(sec), ...statSummary(Object.values(s), items.length));
  view.append(
    el("div", {
      className: "sec",
      textContent: sec === "per" ? tr("stats.all.forms") : tr("stats.all.verbs"),
    }),
    sec === "per" ? statPersons(sec, s) : statBlocks(sec, s),
    el("p", {
      className: "mute foot",
      textContent: tr("stats.legend.note", { rule: LEARN_RULE }),
    }),
    el("div", { className: "sec", textContent: tr("stats.errors") }),
  );
  const errs = items
    .filter((v) => s[v.key].wrong.length)
    .sort((a, b) => s[b.key].wrong.length - s[a.key].wrong.length);
  view.append(
    errs.length ? statErrors(s, errs) : el("p", { className: "mute", textContent: tr("stats.errors.none") }),
  );
}
