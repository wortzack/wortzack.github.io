// The word lists (data/*.json) and the items every section asks about.

import { LEVELS, PERSONS, PREP_CASE, levelOpen } from "./config.js";
import { LANG, UNFINISHED, showLoadFail, tr } from "./i18n.js";

// ---- word lists, loaded before anything else (a module may wait at the top level): data/<list>.json holds
// the German, the same for everyone; data/<language>/<list>.json the translations, one record a word in the
// same order, each with the German word it belongs to
// no-cache: always ask the server whether the file changed, so new words never meet an old page
// every word must have its level: a list without them is an old copy, so it is fetched once more past every cache
const LEVEL_OK = (l) => Array.isArray(l) && l.every((d) => ["A1", "A2", "B1", "B2"].includes(d.level));
const getJson = (f, cache) =>
  fetch(f, { cache }).then((r) => {
    if (!r.ok) throw new Error(f + ": " + r.status);
    return r.json();
  });
const loadJson = (f) =>
  getJson(f, "no-cache")
    .then((l) => (LEVEL_OK(l) ? l : getJson(f, "reload")))
    .then((l) => {
      if (!LEVEL_OK(l)) throw new Error(f + ": a word without a level");
      return l;
    });
// the translations have to be of these very words: else one of the two files is an old copy
const sameWords = (list, words) =>
  Array.isArray(words) && words.length === list.length && words.every((t, i) => t.de === list[i].de);
// a word with its translation: mean, note, and mean in each example
function withMeaning(d, t) {
  const out = { ...d, mean: t.tr };
  if (t.note) out.note = t.note;
  if (d.example) out.example = { ...d.example, mean: t.example };
  if (d.perfekt)
    out.perfekt = {
      ...d.perfekt,
      note: t.perfektNote,
      example: { ...d.perfekt.example, mean: t.perfektExample },
    };
  return out;
}
// The translations of a list. A language not finished yet may have a word whole, a short meaning only (the
// rest stays Russian), or nothing, not even the file
async function getWords(name, cache) {
  const get = (lang) => getJson("data/" + lang + "/" + name + ".json", cache);
  if (!UNFINISHED.includes(LANG)) return get(LANG);
  const [ru, draft] = await Promise.all([get("ru"), get(LANG).catch(() => [])]);
  return ru.map((r, i) => {
    const t = draft[i];
    if (t?.de !== r.de) return r;
    return Object.keys(t).length > 2 ? t : { ...r, tr: t.tr };
  });
}
async function loadList(name) {
  const file = "data/" + name + ".json",
    trFile = "data/" + LANG + "/" + name + ".json";
  let [list, words] = await Promise.all([loadJson(file), getWords(name, "no-cache")]);
  if (!sameWords(list, words)) {
    [list, words] = await Promise.all([getJson(file, "reload"), getWords(name, "reload")]);
    if (!LEVEL_OK(list) || !sameWords(list, words)) throw new Error(trFile + ": not of the words of " + file);
  }
  return list.map((d, i) => withMeaning(d, words[i]));
}
let VERB_DATA, PREP_DATA, NOUN_DATA, ADJ_DATA, Q_DATA, MODAL_DATA, NUM_DATA, ADV_DATA, CONJ_DATA;
try {
  [VERB_DATA, PREP_DATA, NOUN_DATA, ADJ_DATA, Q_DATA, MODAL_DATA, NUM_DATA, ADV_DATA, CONJ_DATA] =
    await Promise.all(
      ["verbs", "preps", "nouns", "adjs", "questions", "modals", "numbers", "adverbs", "conjunctions"].map(
        loadList,
      ),
    );
} catch (e) {
  showLoadFail();
  throw e;
}
// the lists as they came, for the dictionary (dict.js): it shows all that is known of a word
export const RAW = {
  verbs: VERB_DATA,
  nouns: NOUN_DATA,
  adjs: ADJ_DATA,
  preps: PREP_DATA,
  qs: Q_DATA,
  nums: NUM_DATA,
  advs: ADV_DATA,
  conjs: CONJ_DATA,
};
// a word of a simple list (question words, numbers, adverbs, conjunctions): the translation asks for the German
// word; a note on its use comes with the answer. Only the levels open for the topic
const simpleItems = (sec, list) =>
  list
    .map((d, i) => ({
      sec,
      n: i + 1,
      key: i + 1,
      de: d.de,
      level: d.level,
      mean: d.mean,
      q: d.mean,
      sub: "",
      show: d.de,
      ex: d.note || "",
      sde: d.example.de,
      smean: d.example.mean,
      pic: d.pic,
      alt: [],
      // other right answers (dort for da): not offered as wrong ones either
      also: d.also || [],
    }))
    .filter((x) => levelOpen(sec, x.level));
// a verb's number n is its position in the list (1-based); statistics are stored by it. Only the verbs of the
// levels shown are here, so a verb is found by VERB[n], not by its place in VERBS
export const VERBS = VERB_DATA.map((d, i) => ({
  n: i + 1,
  de: d.de,
  level: d.level,
  mean: d.mean,
  ex: d.example.de,
  ipa: d.ipa || "",
})).filter((v) => LEVELS.includes(v.level));
export const VERB = Object.fromEntries(VERBS.map((v) => [v.n, v]));
const byVerb = (f) => Object.fromEntries(VERB_DATA.map((d) => [d.de, f(d)]));
export const CONJ = byVerb((d) => d.present);
const PIC = byVerb((d) => d.pic);
const EXS = byVerb((d) => ({
  pmean: d.example.mean,
  fde: d.perfekt.example.de,
  fmean: d.perfekt.example.mean,
}));
// close synonyms: typing one of them is not counted as a mistake
const ALT = Object.fromEntries(VERB_DATA.filter((d) => d.synonyms).map((d) => [d.de, d.synonyms]));
// every question is an item: key (stats), vn (verb number), q/sub (prompt), de (answer), show (answer with pronoun), ex (line under the answer)
/** @type {Record<string, Item[]>} */
export const ITEMS = {
  inf: VERBS.map((v) => ({
    ...v,
    sec: "inf",
    key: v.n,
    vn: v.n,
    q: v.mean,
    sub: "",
    show: v.de,
    ex: "",
    sde: v.ex,
    smean: EXS[v.de].pmean,
    pic: PIC[v.de] || "🙂",
    alt: ALT[v.de] || [],
  })),
  per: [],
  prat: [],
  perf: [],
  // prepositions: the translation asks for the German word; the case comes with the answer
  prep: PREP_DATA.map((d, i) => ({
    sec: "prep",
    n: i + 1,
    key: i + 1,
    de: d.de,
    level: d.level,
    mean: d.mean,
    q: d.mean,
    sub: "",
    show: d.de,
    ex: PREP_CASE[d.case],
    sde: d.example.de,
    smean: d.example.mean,
    pic: d.pic,
    alt: [],
    also: d.also || [],
  })).filter((x) => levelOpen("prep", x.level)),
  noun: [],
  plur: [],
  adj: [],
  comp: [],
  // modal verbs: a sentence with a gap, the form of the modal verb for its person goes in it ("Ich ___ heute
  // lange arbeiten." → muss). In data/modals.json the sentences are in the order of the blocks: every verb in
  // each row of seven, its person changing from row to row
  modal: MODAL_DATA.map((d, i) => {
    const form = d.de.startsWith("___") ? d.answer[0].toUpperCase() + d.answer.slice(1) : d.answer;
    return {
      sec: "modal",
      n: i + 1,
      key: i + 1,
      level: d.level,
      word: d.verb,
      p: d.person,
      de: d.answer,
      show: d.de.replace("___", form),
      mean: d.mean,
      q: d.de,
      sub: d.verb + " · " + d.mean,
      ex: PERSONS[d.person][0] + " → " + d.answer,
      sde: "",
      smean: "",
      pic: PIC[d.verb] || "🙂",
      alt: [],
      also: [],
    };
  }),
  // planned topics, no words yet
  ppers: [],
  pposs: [],
  // question words: the translated question asks for the German word; a note on its use comes with the answer
  wfrag: simpleItems("wfrag", Q_DATA),
  num: simpleItems("num", NUM_DATA),
  adv: simpleItems("adv", ADV_DATA),
  conj: simpleItems("conj", CONJ_DATA),
};
// adjectives: "Words" asks for the German word, "Comparison" for the comparative (not every adjective has one)
ADJ_DATA.forEach((d, i) => {
  const base = { n: i + 1, key: i + 1, word: d.de, level: d.level, mean: d.mean, pic: d.pic };
  const ex = { sde: d.example.de, smean: d.example.mean, alt: [] };
  const forms = d.comp ? d.comp + " · am " + d.sup : "";
  if (levelOpen("adj", d.level))
    ITEMS.adj.push({
      ...base,
      ...ex,
      sec: "adj",
      de: d.de,
      show: d.de,
      q: d.mean,
      sub: "",
      ex: forms,
      also: [],
    });
  if (d.comp && levelOpen("comp", d.level))
    ITEMS.comp.push({
      ...base,
      ...ex,
      sec: "comp",
      de: d.comp,
      show: d.comp,
      sup: d.sup,
      q: d.de,
      sub: d.mean,
      ex: tr("adj.sup", { sup: "am " + d.sup }),
      also: d.compAlso || [],
    });
});
// nouns: "With article" asks for der/die/das + the word, "Plural" for the plural
NOUN_DATA.forEach((d, i) => {
  if (!levelOpen("noun", d.level)) return;
  const one = d.art + " " + d.de,
    many = "die " + d.pl,
    base = {
      n: i + 1,
      key: i + 1,
      word: d.de,
      level: d.level,
      art: d.art,
      pl: d.pl,
      mean: d.mean,
      pic: d.pic,
    };
  const ex = { sde: d.example.de, smean: d.example.mean, alt: [] };
  ITEMS.noun.push({
    ...base,
    ...ex,
    sec: "noun",
    de: one,
    show: one,
    q: d.mean,
    sub: "",
    ex: tr("noun.plural", { pl: many }),
    also: [],
  });
  ITEMS.plur.push({
    ...base,
    ...ex,
    sec: "plur",
    de: many,
    show: many,
    q: one,
    sub: d.mean,
    ex: tr("noun.singular", { one }),
    also: (d.plAlso || []).map((x) => "die " + x),
  });
});
for (const v of VERBS) {
  const f = CONJ[v.de];
  if (f?.length !== 6) throw new Error("no forms for " + v.de);
  const line = f.map((x, i) => PERSONS[i][0] + " " + x).join(" · ");
  if (!levelOpen("per", v.level)) continue;
  f.forEach((x, p) => {
    ITEMS.per.push({
      sec: "per",
      n: v.n,
      vn: v.n,
      level: v.level,
      p,
      key: v.n * 10 + p,
      de: x,
      show: PERSONS[p][0] + " " + x,
      pic: PIC[v.de] || "🙂",
      mean: v.mean,
      q: PERSONS[p][0] + " · " + v.de,
      sub: PERSONS[p][1] + " · " + v.mean,
      ex: line,
      sde: v.ex,
      smean: EXS[v.de].pmean,
      alt: [],
    });
  });
}
// why the verb takes sein in Perfekt (perfekt.reason in the data)
export const SEIN_REASON = {
  motion: tr("perf.reason.motion"),
  change: tr("perf.reason.change"),
  exception: tr("perf.reason.exception"),
  event: tr("perf.reason.event"),
};
VERB_DATA.forEach((d, i) => {
  const v = VERB[i + 1];
  if (!v || !levelOpen("perf", v.level)) return;
  const { aux, participle: part, reason, alsoAux, note } = d.perfekt;
  const refl = d.de.startsWith("sich ");
  const mid = refl ? "sich " : "";
  const base =
    aux === "ist"
      ? SEIN_REASON[reason]
      : alsoAux === "ist" && !note
        ? tr("perf.reason.habenSouth")
        : tr("perf.reason.haben");
  const why = note ? tr("perf.reason.note", { why: base, note }) : base;
  ITEMS.perf.push({
    sec: "perf",
    n: v.n,
    vn: v.n,
    level: v.level,
    key: v.n,
    aux,
    part,
    mid,
    de: aux + " " + mid + part,
    show: "er " + aux + " " + mid + part,
    mean: v.mean,
    q: "Perfekt: " + v.de,
    sub: v.mean + " · er/sie/es",
    ex: refl ? tr("perf.explain.refl", { aux, why, part }) : tr("perf.explain", { aux, why, part }),
    sde: EXS[v.de].fde,
    smean: EXS[v.de].fmean,
    pic: PIC[v.de] || "🙂",
    alt: [],
    also: alsoAux ? [alsoAux + " " + mid + part] : [],
  });
});
// Präteritum: the er form is asked ("Präteritum: gehen" → ging); the three forms come with the answer, and
// what kind of verb it is: strong (the vowel changes), weak (stem + -te) or irregular (both)
VERB_DATA.forEach((d, i) => {
  const v = VERB[i + 1];
  if (!v || !levelOpen("prat", v.level)) return;
  const er = d.praeteritum[2];
  const pres = d.present[2];
  const tail = er.split(" ").slice(1).join(" ");
  const f = d.perfekt;
  const mid = d.de.startsWith("sich ") ? "sich " : "";
  // the verb itself, without sich and the particle: ankommen → kommen
  let word = d.de.replace(/^sich /, "");
  for (const t of pres.split(" ").slice(1))
    if (t !== "sich") word = word.startsWith(t + " ") ? word.slice(t.length + 1) : word.replace(t, "");
  const stem = er.split(" ")[0];
  const kind = !stem.endsWith("te")
    ? tr("prat.kind.strong")
    : pres.split(" ")[0].replace(/t$/, "") + "te" === stem
      ? tr("prat.kind.weak")
      : tr("prat.kind.mixed");
  ITEMS.prat.push({
    sec: "prat",
    n: v.n,
    vn: v.n,
    level: v.level,
    key: v.n,
    word,
    pres,
    part: f.participle,
    mid: tail,
    de: er,
    show: "er " + er,
    mean: v.mean,
    q: "Präteritum: " + v.de,
    sub: v.mean + " · er/sie/es",
    ex: tr("prat.explain", { forms: v.de + " – " + er + " – " + f.aux + " " + mid + f.participle, kind }),
    sde: "",
    smean: "",
    pic: PIC[v.de] || "🙂",
    alt: [],
    also: [],
  });
});
export const BYKEY = Object.fromEntries(Object.keys(ITEMS).map((k) => [k, {}]));
for (const [s, items] of Object.entries(ITEMS)) for (const it of items) BYKEY[s][it.key] = it;
