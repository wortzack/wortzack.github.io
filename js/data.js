// The word lists (data/*.json) and the items every section asks about.

import { PERSONS, PREP_CASE, levelOpen } from "./config.js";

// ---- word lists: data/*.json, loaded before anything else (a module may wait at the top level)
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
let VERB_DATA, PREP_DATA, NOUN_DATA, ADJ_DATA, Q_DATA, MODAL_DATA, NUM_DATA, ADV_DATA, CONJ_DATA;
try {
  [VERB_DATA, PREP_DATA, NOUN_DATA, ADJ_DATA, Q_DATA, MODAL_DATA, NUM_DATA, ADV_DATA, CONJ_DATA] =
    await Promise.all(
      [
        "data/verbs.json",
        "data/preps.json",
        "data/nouns.json",
        "data/adjs.json",
        "data/questions.json",
        "data/modals.json",
        "data/numbers.json",
        "data/adverbs.json",
        "data/conjunctions.json",
      ].map(loadJson),
    );
} catch (e) {
  const view = document.getElementById("view");
  if (view)
    view.textContent = "Не удалось загрузить слова. Проверь подключение к интернету и обнови страницу.";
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
// a word of a simple list (question words, numbers, adverbs, conjunctions): the Russian asks for the German
// word; a note on its use comes with the answer. Only the levels open for the topic
const simpleItems = (sec, list) =>
  list
    .map((d, i) => ({
      sec,
      n: i + 1,
      key: i + 1,
      de: d.de,
      level: d.level,
      ru: d.ru,
      en: d.en,
      q: d.ru,
      sub: "",
      show: d.de,
      ex: d.note || "",
      sde: d.example.de,
      sru: d.example.ru,
      pic: d.pic,
      alt: [],
      // other right answers (dort for da): not offered as wrong ones either
      also: d.also || [],
    }))
    .filter((x) => levelOpen(sec, x.level));
// a verb's number n is its position in the list (1-based); statistics are stored by it
export const VERBS = VERB_DATA.map((d, i) => ({
  n: i + 1,
  de: d.de,
  level: d.level,
  ru: d.ru,
  en: d.en,
  ex: d.example.de,
  ipa: d.ipa || "",
}));
const byVerb = (f) => Object.fromEntries(VERB_DATA.map((d) => [d.de, f(d)]));
export const CONJ = byVerb((d) => d.present);
const PIC = byVerb((d) => d.pic);
const EXS = byVerb((d) => ({
  pru: d.example.ru,
  fde: d.perfekt.example.de,
  fru: d.perfekt.example.ru,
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
    q: v.ru,
    sub: "",
    show: v.de,
    ex: "",
    sde: v.ex,
    sru: EXS[v.de].pru,
    pic: PIC[v.de] || "🙂",
    alt: ALT[v.de] || [],
  })),
  per: [],
  prat: [],
  perf: [],
  // prepositions: the Russian meaning asks for the German word; the case comes with the answer
  prep: PREP_DATA.map((d, i) => ({
    sec: "prep",
    n: i + 1,
    key: i + 1,
    de: d.de,
    level: d.level,
    ru: d.ru,
    en: d.en,
    q: d.ru,
    sub: "",
    show: d.de,
    ex: PREP_CASE[d.case],
    sde: d.example.de,
    sru: d.example.ru,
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
      ru: d.ru,
      en: "",
      q: d.de,
      sub: d.verb + " · " + d.ru,
      ex: PERSONS[d.person][0] + " → " + d.answer,
      sde: "",
      sru: "",
      pic: PIC[d.verb] || "🙂",
      alt: [],
      also: [],
    };
  }),
  // planned topics, no words yet
  ppers: [],
  pposs: [],
  // question words: the Russian question asks for the German word; a note on its use comes with the answer
  wfrag: simpleItems("wfrag", Q_DATA),
  num: simpleItems("num", NUM_DATA),
  adv: simpleItems("adv", ADV_DATA),
  conj: simpleItems("conj", CONJ_DATA),
};
// adjectives: "Слова" asks for the German word, "Сравнение" for the comparative (not every adjective has one)
ADJ_DATA.forEach((d, i) => {
  const base = { n: i + 1, key: i + 1, word: d.de, level: d.level, ru: d.ru, en: d.en, pic: d.pic };
  const ex = { sde: d.example.de, sru: d.example.ru, alt: [] };
  const forms = d.comp ? d.comp + " · am " + d.sup : "";
  if (levelOpen("adj", d.level))
    ITEMS.adj.push({
      ...base,
      ...ex,
      sec: "adj",
      de: d.de,
      show: d.de,
      q: d.ru,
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
      sub: d.ru,
      ex: "превосходная: am " + d.sup,
      also: d.compAlso || [],
    });
});
// nouns: "С артиклем" asks for der/die/das + the word, "Множественное число" for the plural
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
      ru: d.ru,
      en: d.en,
      pic: d.pic,
    };
  const ex = { sde: d.example.de, sru: d.example.ru, alt: [] };
  ITEMS.noun.push({
    ...base,
    ...ex,
    sec: "noun",
    de: one,
    show: one,
    q: d.ru,
    sub: "",
    ex: "мн. ч.: " + many,
    also: [],
  });
  ITEMS.plur.push({
    ...base,
    ...ex,
    sec: "plur",
    de: many,
    show: many,
    q: one,
    sub: d.ru,
    ex: "ед. ч.: " + one,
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
      ru: v.ru,
      en: v.en,
      q: PERSONS[p][0] + " · " + v.de,
      sub: PERSONS[p][1] + " · " + v.ru,
      ex: line,
      sde: v.ex,
      sru: EXS[v.de].pru,
      alt: [],
    });
  });
}
// why the verb takes sein in Perfekt (perfekt.reason in the data)
export const SEIN_REASON = {
  motion: "движение, поэтому sein",
  change: "изменение состояния, поэтому sein",
  exception: "исключение: всегда sein",
  event: "происшествие, поэтому sein",
};
VERB_DATA.forEach((d, i) => {
  const v = VERBS[i];
  if (!levelOpen("perf", v.level)) return;
  const { aux, participle: part, reason, alsoAux, note } = d.perfekt;
  const refl = d.de.startsWith("sich ");
  const mid = refl ? "sich " : "";
  const why =
    (aux === "ist"
      ? SEIN_REASON[reason]
      : alsoAux === "ist" && !note
        ? "haben; на юге и в Австрии часто sein"
        : "haben, как у большинства глаголов") + (note ? "; " + note : "");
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
    ru: v.ru,
    en: v.en,
    q: "Perfekt: " + v.de,
    sub: v.ru + " · er/sie/es",
    ex:
      "Hilfsverb: " +
      aux +
      " (" +
      why +
      "). Partizip II: " +
      part +
      "." +
      (refl ? " Возвратное: нужно sich." : ""),
    sde: EXS[v.de].fde,
    sru: EXS[v.de].fru,
    pic: PIC[v.de] || "🙂",
    alt: [],
    also: alsoAux ? [alsoAux + " " + mid + part] : [],
  });
});
// Präteritum: the er form is asked ("Präteritum: gehen" → ging); the three forms come with the answer, and
// what kind of verb it is: strong (the vowel changes), weak (stem + -te) or irregular (both)
VERB_DATA.forEach((d, i) => {
  const v = VERBS[i];
  if (!levelOpen("prat", v.level)) return;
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
    ? "сильный глагол: меняется основа"
    : pres.split(" ")[0].replace(/t$/, "") + "te" === stem
      ? "правильный: основа + -te"
      : "неправильный: меняется основа, но окончание -te";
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
    ru: v.ru,
    en: v.en,
    q: "Präteritum: " + v.de,
    sub: v.ru + " · er/sie/es",
    ex:
      v.de +
      " – " +
      er +
      " – " +
      f.aux +
      " " +
      mid +
      f.participle +
      ". " +
      kind[0].toUpperCase() +
      kind.slice(1) +
      ".",
    sde: "",
    sru: "",
    pic: PIC[v.de] || "🙂",
    alt: [],
    also: [],
  });
});
export const BYKEY = Object.fromEntries(Object.keys(ITEMS).map((k) => [k, {}]));
for (const [s, items] of Object.entries(ITEMS)) for (const it of items) BYKEY[s][it.key] = it;
