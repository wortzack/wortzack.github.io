// The answer options of the choice mode.

import { tr } from "./i18n.js";
import { shuffle } from "./blocks.js";
import { CONJ, ITEMS, VERBS } from "./data.js";

function perfOptions(v) {
  const { aux, part: P } = v,
    flip = aux === "hat" ? "ist" : "hat",
    south = (v.also || []).length > 0;
  const sep = /^(ein|an|auf|ab|aus|um|mit|zu|fern|teil|zurück)ge/,
    m = v.mid || "";
  const endT = P.endsWith("t") ? P.slice(0, -1) + "en" : P.endsWith("en") ? P.slice(0, -2) + "t" : P + "t";
  const geT = sep.test(P) ? P.replace(sep, "$1") : P.startsWith("ge") ? P.slice(2) : "ge" + P;
  const cand = [
    ...new Set([
      ...(south ? [] : [flip + " " + m + P]),
      aux + " " + m + endT,
      aux + " " + m + geT,
      aux + " " + VERBS[v.n - 1].de,
      ...(south ? [] : [flip + " " + m + endT, flip + " " + m + geT]),
    ]),
  ].filter((x) => x !== v.de && !(v.also || []).includes(x));
  const first = cand.slice(0, 1),
    rest = shuffle(cand.slice(1));
  const pad = shuffle(ITEMS.perf.filter((o) => o.key !== v.key).map((o) => aux + " " + m + o.part)).filter(
    (x) => x !== v.de && !cand.includes(x),
  );
  const picks = [...first, ...rest, ...pad].slice(0, 3);
  return shuffle([v, ...picks.map((x) => ({ key: "x" + x, de: x }))]);
}
// the plural: the same word with other endings and umlauts
// the "u" of "eu" (neu, teuer) is not a stem vowel
const umlaut = (w) =>
  w.replace(
    /(au|(?<![eE])[aou])(?!.*[aou])/i,
    (m) => ({ au: "äu", a: "ä", o: "ö", u: "ü", A: "Ä", O: "Ö", U: "Ü" })[m] || m,
  );
function plurOptions(v) {
  const w = v.word,
    u = umlaut(w) === w ? null : umlaut(w);
  // endings that look possible for this kind of word
  const [ends, uends] = /e$/.test(w)
    ? [["n", "s", "", "r"], []]
    : /(el|er|en)$/.test(w)
      ? [
          ["n", "s", ""],
          ["", "n"],
        ]
      : /[sßzx]$/.test(w)
        ? [
            ["e", "en", "er"],
            ["e", "er"],
          ]
        : [
            ["e", "en", "er", "s", ""],
            ["e", "er"],
          ];
  const ok = (x) => x !== v.de && !v.also.includes(x);
  const form = (list) => [...new Set(list)].map((x) => "die " + x).filter(ok);
  let picks = shuffle(form([...ends.map((x) => w + x), ...(u ? uends.map((x) => u + x) : [])]));
  // too few: fill up with the plain endings
  if (picks.length < 3)
    picks = [
      ...picks,
      ...form(["e", "en", "er", "", "n", "s"].map((x) => w + x)).filter((x) => !picks.includes(x)),
    ];
  return shuffle([v, ...picks.slice(0, 3).map((x) => ({ key: "x" + x, de: x }))]);
}
// the article: the same word with the two other articles, and one other noun
function nounOptions(v) {
  const arts = ["der", "die", "das"].filter((a) => a !== v.art).map((a) => a + " " + v.word);
  const other = shuffle(ITEMS.noun.filter((o) => o.key !== v.key))[0];
  return shuffle([v, ...arts.map((x) => ({ key: "x" + x, de: x })), other]);
}
// the comparative: regular and umlauted -er, "mehr …", the base form
function compOptions(v) {
  const w = v.word,
    b = /e$/.test(w) ? w.slice(0, -1) : w,
    u = umlaut(b);
  const ok = (x) => x !== v.de && !v.also.includes(x);
  const all = (l) => [...new Set(l)].filter(ok);
  let picks = shuffle(all([b + "er", u + "er", "mehr " + w, w + "er"]));
  if (picks.length < 3)
    picks = [...picks, ...all([u + "erer", b + "erer", w]).filter((x) => !picks.includes(x))];
  return shuffle([v, ...picks.slice(0, 3).map((x) => ({ key: "x" + x, de: x }))]);
}
// recog: the Russian meanings. The others share no word of the meaning with it (bekommen and erhalten are both
// "получать", haben "иметь" and dürfen "иметь разрешение") and are not its synonyms; a long meaning shows its first
// part only ("мочь, уметь" → "мочь")
// words that say nothing about the meaning ("что-то", "себя"; "to", "something" in English)
const STOP = new Set(tr("options.stop").split(" "));
const meaningWords = (text) =>
  text
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split(/[^\p{L}-]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w));
export const firstMeaning = (text) => text.split(/[,;]\s*(?![^(]*\))/)[0].trim();
export function recogOptions(v) {
  const mine = new Set(meaningWords(v.mean));
  const seen = new Set([firstMeaning(v.mean)]);
  const picks = [];
  // words of its own level first: a B1 word among A1 ones gives itself away
  const others = shuffle(ITEMS[v.sec].filter((x) => x.key !== v.key));
  const near = [...others.filter((x) => x.level === v.level), ...others.filter((x) => x.level !== v.level)];
  for (const o of near) {
    if (picks.length === 3) break;
    const label = firstMeaning(o.mean);
    if (seen.has(label) || v.alt.includes(o.de) || o.alt.includes(v.de)) continue;
    if (meaningWords(o.mean).some((w) => mine.has(w))) continue;
    seen.add(label);
    picks.push({ key: o.key, de: o.de, label });
  }
  return shuffle([{ key: v.key, de: v.de, label: firstMeaning(v.mean) }, ...picks]);
}
// a modal verb in a sentence: another person's form of the same verb, and the same person of another modal
// verb (kann for muss), then more of both
const MODAL_VERBS = ["können", "müssen", "wollen", "sollen", "dürfen", "mögen", "möchten"];
function modalOptions(v) {
  const own = shuffle([...new Set(CONJ[v.word ?? ""])].filter((x) => x !== v.de));
  const other = shuffle(MODAL_VERBS.filter((m) => m !== v.word).map((m) => CONJ[m][v.p ?? 0])).filter(
    (x) => x !== v.de && !own.includes(x),
  );
  const picks = [...new Set([own[0], other[0], ...shuffle([...own.slice(1), ...other.slice(1)])])]
    .filter(Boolean)
    .slice(0, 3);
  return shuffle([v, ...picks.map((x) => ({ key: "x" + x, de: x }))]);
}
// Präteritum: the mistakes one makes. A strong verb made weak (gehte), its participle (gegangen), its present
// (geht); a weak one with -ete for -te or the other way round (machete, arbeitte)
function pratOptions(v) {
  const tail = v.mid ? " " + v.mid : "";
  const stem = v.de.split(" ")[0];
  // the verb made weak: gehen → gehte, werden → werdete, bringen → bringte (a strong or irregular one)
  const base = (v.word ?? "").replace(/e?n$/, "");
  const regular = base + (/[dt]$/.test(base) ? "ete" : "te");
  // a weak one with the ending wrong: machte → machete, arbeitete → arbeitte
  const wrongEnd = stem.endsWith("ete") ? stem.slice(0, -3) + "te" : stem.slice(0, -2) + "ete";
  const cand = [...new Set([stem === regular ? wrongEnd + tail : regular + tail, v.pres, v.part])].filter(
    (x) => x && x !== v.de,
  );
  const pad = shuffle(ITEMS.prat.filter((o) => o.key !== v.key).map((o) => o.de)).filter(
    (x) => x !== v.de && !cand.includes(x),
  );
  const picks = [...shuffle(cand), ...pad].slice(0, 3);
  return shuffle([v, ...picks.map((x) => ({ key: "x" + x, de: /** @type {string} */ (x) }))]);
}
export function options(v) {
  if (v.sec === "prat") return pratOptions(v);
  if (v.sec === "modal") return modalOptions(v);
  if (v.sec === "perf") return perfOptions(v);
  if (v.sec === "plur") return plurOptions(v);
  if (v.sec === "noun") return nounOptions(v);
  if (v.sec === "comp") return compOptions(v);
  if (v.sec === "per") {
    const forms = [...new Set(CONJ[VERBS[v.vn - 1].de])].filter((x) => x !== v.de);
    const more = shuffle(VERBS.filter((o) => o.n !== v.vn).map((o) => CONJ[o.de][v.p])).filter(
      (x) => x !== v.de && !forms.includes(x),
    );
    const picks = [...shuffle(forms), ...more].slice(0, 3);
    return shuffle([v, ...picks.map((x) => ({ key: "x" + x, de: x }))]);
  }
  const rest = shuffle(
    ITEMS[v.sec].filter((o) => o.key !== v.key && !v.alt.includes(o.de) && !(v.also || []).includes(o.de)),
  );
  if (v.sec !== "inf") return shuffle([v, ...rest.slice(0, 3)]);
  // a verb: words of its own level first, and none that shares a word of the meaning
  // ("называть, обозначать" is bezeichnen, so nennen "называть" is no wrong answer)
  const mine = new Set(meaningWords(v.mean));
  const near = [...rest.filter((o) => o.level === v.level), ...rest.filter((o) => o.level !== v.level)];
  return shuffle([v, ...near.filter((o) => !meaningWords(o.mean).some((w) => mine.has(w))).slice(0, 3)]);
}
