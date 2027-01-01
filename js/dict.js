// The dictionary: a search over all the words of the lists, German or the translation, and a page for each word
// with all that is known of it: translation, forms, example, links to the big dictionaries.

import { cardSpeak, exSpeak } from "./audio.js";
import { LEVELS, PERSONS, PREP_CASE } from "./config.js";
import { ITEMS, RAW, SEIN_REASON } from "./data.js";
import { pageTop } from "./home.js";
import { LANG, tr, trn } from "./i18n.js";
import { go, render } from "./main.js";
import { ipaOf } from "./prefs.js";
import { starBtn } from "./progress.js";
import { lineIcon } from "./icons.js";
import { el, genderClass } from "./util.js";

// what is typed and what is found: umlauts and ß may be typed plainly (schon finds schön)
export const fold = (s) =>
  String(s)
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "ss")
    // Russian yo is typed as ye (U+0451 as U+0435)
    .replace(/\u0451/g, "\u0435")
    .replace(/[^\p{L}\p{N} -]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
// English words said before a meaning ("to go", "the house"): neither typed nor looked for. German has none
// of them at the start of a word, except "an", which only goes with a space after it
const LEAD = LANG === "en" ? /^(to|the|an|a) / : /^(?!)/;
// the meanings of a word one by one, without what is in brackets: "to turn (off)" → "turn"
const sensesOf = (mean) =>
  mean
    .replace(/\([^)]*\)/g, " ")
    .split(/[,;]/)
    .map((s) => fold(s).replace(LEAD, ""));
// the Wiktionary in the language of the page, for the second link of a word's page (none: no link)
/** @type {Record<string, string>} */
const WIKT = { ru: "https://ru.wiktionary.org/wiki/", en: "https://en.wiktionary.org/wiki/" };
// the word without its article or sich: what the search and the links go by
const bare = (de) => de.replace(/^(der|die|das|sich) /, "");
const POS_NAME = {
  verb: tr("dict.pos.verb"),
  noun: tr("dict.pos.noun"),
  adj: tr("dict.pos.adj"),
  prep: tr("dict.pos.prep"),
  wfrag: tr("dict.pos.wfrag"),
  num: tr("dict.pos.num"),
  adv: tr("dict.pos.adv"),
  conj: tr("dict.pos.conj"),
};
const GENDER = { der: tr("dict.gender.der"), die: tr("dict.gender.die"), das: tr("dict.gender.das") };
/**
 * @typedef {{ id: string, pos: string, sec: string, n: number, head: string, word: string, level: string,
 *   mean: string, ipa: string, pic: string, sde: string, smean: string, forms: string[],
 *   rows: [string, string][], note: string, whole?: string[], key?: string, fforms?: string[], fmean?: string, senses?: string[] }} Entry
 */
/** @type {Entry[] | null} */
let entries = null;
// built on the first visit: nobody who never searches pays for it
function allEntries() {
  if (entries) return entries;
  /** @type {Entry[]} */
  const out = [];
  /** @returns {Entry} */
  const base = (pos, sec, d, i) => ({
    id: pos + ":" + (i + 1),
    pos,
    sec,
    n: i + 1,
    head: d.de,
    word: d.de,
    level: d.level,
    mean: d.mean,
    ipa: d.ipa || "",
    pic: d.pic || "🙂",
    sde: d.example?.de ?? "",
    smean: d.example?.mean ?? "",
    forms: [],
    rows: [],
    note: d.note || "",
  });
  RAW.verbs.forEach((d, i) => {
    const e = base("verb", "inf", d, i);
    const f = d.perfekt;
    const mid = d.de.startsWith("sich ") ? "sich " : "";
    const verbOf = (x) => x.split(" ")[0];
    e.forms = [...d.present.map(verbOf), ...d.praeteritum.map(verbOf), f.participle];
    // the forms as they are said, with their particle: "kam" is kommen before ankommen ("kam an")
    e.whole = [...d.present, ...d.praeteritum];
    e.rows = [
      // the three forms everybody learns: gehen – ging – ist gegangen
      [tr("dict.row.forms"), d.de + " – " + d.praeteritum[2] + " – " + f.aux + " " + mid + f.participle],
      ["Präsens", d.present.map((x, p) => PERSONS[p][0] + " " + x).join("\n")],
      ["Präteritum", d.praeteritum.map((x, p) => PERSONS[p][0] + " " + x).join("\n")],
      [
        "Perfekt",
        "er " +
          f.aux +
          " " +
          mid +
          f.participle +
          (f.aux === "ist" ? " — " + (SEIN_REASON[f.reason] ?? "sein") : "") +
          (f.alsoAux
            ? "\n" + tr("dict.perf.also", { form: "er " + f.alsoAux + " " + mid + f.participle })
            : "") +
          (f.note ? "\n" + f.note : ""),
      ],
    ];
    if (d.synonyms?.length) e.rows.push([tr("dict.row.synonyms"), d.synonyms.join(", ")]);
    out.push(e);
  });
  RAW.nouns.forEach((d, i) => {
    const e = base("noun", "noun", d, i);
    e.head = d.art + " " + d.de;
    e.forms = [d.pl, ...(d.plAlso || [])];
    e.rows = [
      [tr("dict.row.gender"), d.art + " — " + GENDER[d.art]],
      [tr("dict.row.plural"), "die " + [d.pl, ...(d.plAlso || [])].join(" / die ")],
    ];
    out.push(e);
  });
  RAW.adjs.forEach((d, i) => {
    const e = base("adj", "adj", d, i);
    if (d.comp) {
      e.forms = [d.comp, d.sup];
      e.rows = [
        [tr("dict.row.comp"), d.comp],
        [tr("dict.row.sup"), "am " + d.sup],
      ];
    }
    out.push(e);
  });
  RAW.preps.forEach((d, i) => {
    const e = base("prep", "prep", d, i);
    e.rows = [[tr("dict.row.case"), PREP_CASE[d.case]]];
    out.push(e);
  });
  RAW.qs.forEach((d, i) => {
    out.push(base("wfrag", "wfrag", d, i));
  });
  for (const [list, sec] of [
    [RAW.nums, "num"],
    [RAW.advs, "adv"],
    [RAW.conjs, "conj"],
  ])
    list.forEach((d, i) => {
      out.push(base(sec, sec, d, i));
    });
  const shown = out.filter((e) => LEVELS.includes(e.level));
  for (const e of shown) {
    e.key = fold(bare(e.word));
    e.fforms = e.forms.map(fold);
    e.whole = (e.whole ?? e.forms).map(fold);
    e.fmean = fold(e.mean);
    e.senses = sensesOf(e.mean);
  }
  entries = shown;
  return shown;
}
// how well a word fits the query: lower is better, null for no match
function rank(e, q) {
  if (e.key === q) return 0;
  if (e.whole?.includes(q)) return 1;
  if (e.fforms?.includes(q)) return 2;
  // one of the meanings is just this: gehen for "go", before googeln, which only starts so. A first meaning
  // (gehen, "to go") before a later one (fahren, "to drive, to go")
  const sense = e.senses?.indexOf(q) ?? -1;
  if (sense >= 0) return sense === 0 ? 3 : 3.5;
  if (e.key.startsWith(q)) return 4;
  const words = e.fmean.split(/[ ,-]+/);
  if (words.includes(q)) return 5;
  if (words.some((w) => w.startsWith(q))) return 6;
  if (e.fforms?.some((f) => f.startsWith(q))) return 7;
  if (q.length > 2 && e.key.includes(q)) return 8;
  if (q.length > 2 && e.fmean.includes(q)) return 9;
  return null;
}
const SHOWN = 50;
/** @param {string} typed */
export function searchDict(typed) {
  const q = fold(typed)
    .replace(/^(der|die|das|sich) /, "")
    .replace(LEAD, "");
  if (!q) return [];
  return allEntries()
    .map((e) => ({ e, r: rank(e, q) }))
    .filter((x) => x.r !== null)
    .sort(
      (a, b) =>
        (a.r ?? 9) - (b.r ?? 9) ||
        LEVELS.indexOf(a.e.level) - LEVELS.indexOf(b.e.level) ||
        (a.e.key ?? "").localeCompare(b.e.key ?? "", "de"),
    )
    .map((x) => x.e);
}

// what the screen keeps between draws: the query, and the word opened from it
let query = "";
/** @type {string | null} */
let picked = null;
// the dictionary opens over where you are; back returns there
let backTo = "home";
export const setDictBack = (t) => {
  backTo = t;
};
/** @param {string | null} id */
export const openDictWord = (id) => {
  picked = id;
};
// the dictionary page of a word of a topic (its words keep the numbers of their list): the verb of every
// verb topic, the singular noun of the plural, the adjective of its comparative
/** @param {string} sec @param {number} n */
export const dictIdOf = (sec, n) =>
  (["inf", "per", "prat", "perf"].includes(sec)
    ? "verb"
    : sec === "plur"
      ? "noun"
      : sec === "comp"
        ? "adj"
        : sec) +
  ":" +
  n;
// a word's page, opened from elsewhere in the app: the back returns there
/** @param {string} id */
export function showInDict(id) {
  picked = id;
  outside = true;
  go("dict");
}
// the word was opened from elsewhere (not from the search): its arrow returns there, not to the search
let outside = false;
// the screen as a page of the browser's history: the search, or a word opened from it (the back goes
// from the word to its search: main.js)
export const dictPage = () => (picked ? "dict:" + picked : "dict");

function resultRow(e) {
  const b = el(
    "button",
    { type: "button", className: "drow" },
    el(
      "span",
      { className: "dde" },
      el("b", { lang: "de", className: headGender(e), textContent: e.head }),
      el("small", { className: "mute", textContent: e.level + " · " + POS_NAME[e.pos] }),
    ),
    el("span", { className: "dru", textContent: e.mean }),
  );
  b.onclick = () => {
    picked = e.id;
    outside = false;
    render();
    window.scrollTo?.(0, 0);
  };
  return b;
}
function results(box) {
  box.textContent = "";
  const found = searchDict(query);
  if (!query.trim()) {
    box.append(
      el("p", {
        className: "dhint mute",
        textContent: tr("dict.hint"),
      }),
    );
    return;
  }
  if (!found.length) {
    box.append(el("p", { className: "dhint mute", textContent: tr("dict.none") }));
    return;
  }
  const list = el("div", { className: "card lst dlist" }, ...found.slice(0, SHOWN).map(resultRow));
  box.append(list);
  if (found.length > SHOWN)
    box.append(
      el("p", {
        className: "dhint mute",
        textContent: tr("dict.tooMany", { shown: SHOWN, all: found.length }),
      }),
    );
}
export function renderDict(view) {
  const e = picked ? allEntries().find((x) => x.id === picked) : null;
  if (e) return renderEntry(view, e);
  picked = null;
  const all = allEntries();
  view.append(
    pageTop(
      tr("dict.title"),
      trn("count.word", all.length) + " " + LEVELS[0] + "–" + LEVELS.at(-1),
      backTo,
      tr("nav.back"),
    ),
  );
  const input = el("input", {
    type: "search",
    id: "dq",
    className: "dq",
    value: query,
    placeholder: tr("dict.field"),
    autocomplete: "off",
    spellcheck: false,
  });
  input.setAttribute("aria-label", tr("dict.field.label"));
  input.setAttribute("enterkeyhint", "search");
  const box = el("div", { className: "dres" });
  box.setAttribute("aria-live", "polite");
  input.oninput = () => {
    query = input.value;
    results(box);
  };
  view.append(el("div", { className: "dsearch" }, input), box);
  results(box);
}
// a noun's head (der Tisch) in the colour of its gender
const headGender = (e) => (e.pos === "noun" ? genderClass(e.head.split(" ")[0]) : "");
function renderEntry(view, e) {
  const top = pageTop(tr("dict.title"), e.level + " · " + POS_NAME[e.pos], () => {
    picked = null;
    if (outside) {
      outside = false;
      go(backTo);
    } else render();
  });
  view.append(top);
  // the item a round would ask: its speaker and star
  // (a word of a level its topic has not opened yet is not among them: the same, from the word itself)
  const it =
    ITEMS[e.sec]?.find((x) => x.n === e.n) ??
    /** @type {Item} */ ({
      sec: e.sec,
      n: e.n,
      key: e.n,
      level: e.level,
      de: e.word,
      show: e.head,
      sde: e.sde,
      smean: e.smean,
      ipa: e.ipa,
      mean: e.mean,
      q: "",
      sub: "",
      ex: "",
      pic: e.pic,
      alt: [],
    });
  const head = el(
    "div",
    { className: "dhead" },
    el("div", { className: "pic", ariaHidden: "true", textContent: e.pic }),
    el(
      "div",
      { className: "dword" },
      el("b", { lang: "de", className: headGender(e), textContent: e.head }),
      it && ipaOf(it) ? el("small", { className: "ipa", textContent: ipaOf(it) }) : null,
    ),
    it ? cardSpeak(it) : null,
    starBtn({ sec: e.sec, n: e.n }),
  );
  view.append(
    el(
      "div",
      { className: "card dcard" },
      head,
      el("p", { className: "dmean", textContent: e.mean }),
      e.note ? el("p", { className: "mute", textContent: e.note }) : null,
    ),
  );
  if (e.rows.length)
    view.append(
      el(
        "div",
        { className: "card dgram" },
        ...e.rows.map(([k, v]) =>
          el(
            "div",
            { className: "drow2" },
            el("span", { className: "mute", textContent: k }),
            el("span", { lang: "de", textContent: v }),
          ),
        ),
      ),
    );
  if (e.sde)
    view.append(
      el(
        "div",
        { className: "card dex" },
        el(
          "div",
          {},
          el("p", { lang: "de", textContent: e.sde }),
          el("p", { className: "mute", textContent: e.smean }),
        ),
        it ? exSpeak(it) : null,
      ),
    );
  const w = encodeURIComponent(bare(e.word));
  const link = (name, href) =>
    el(
      "a",
      { className: "dlink", href, target: "_blank", rel: "noopener" },
      el("span", { textContent: name }),
      lineIcon("external", 18),
    );
  view.append(
    el("h2", { className: "hsec", textContent: tr("dict.links") }),
    el(
      "div",
      { className: "card lst" },
      link(tr("dict.link.wiktDe"), "https://de.wiktionary.org/wiki/" + w),
      WIKT[LANG] ? link(tr("dict.link.wikt"), WIKT[LANG] + w) : null,
      link(tr("dict.link.dwds"), "https://www.dwds.de/wb/" + w),
    ),
  );
}
