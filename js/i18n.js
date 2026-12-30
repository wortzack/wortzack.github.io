// The words of the interface: lang/<code>.json, one file a language, loaded before anything is drawn.
// The language is the page's own (<html lang>): every language gets a page of its own, so search engines
// find each one. The code asks for a text by its key, never writes one itself:
//   tr("quiz.streak", { n: 5 })  →  "5 in a row"
//   trn("count.block", 5)        →  "5 blocks" (the form for the number, by Intl.PluralRules)
// Keys are written out in full where they are used (no "sec." + k): tests/i18n.test.js finds them so.
// This module imports nothing, so any module may call tr at its top level.

export const LANGS = ["ru"];
const pageLang = globalThis.document?.documentElement?.lang?.slice(0, 2);
export const LANG = LANGS.includes(pageLang) ? pageLang : LANGS[0];

/** @type {Record<string, string | Record<string, string>>} */
let TEXTS;
try {
  const r = await fetch("lang/" + LANG + ".json", { cache: "no-cache" });
  if (!r.ok) throw new Error("lang/" + LANG + ".json: " + r.status);
  TEXTS = await r.json();
} catch (e) {
  showLoadFail();
  throw e;
}

/** the page says, in its own language, that the app could not load (the words, or the texts themselves) */
export function showLoadFail() {
  const doc = globalThis.document;
  const loading = doc?.getElementById("loading");
  if (loading) loading.hidden = true;
  const fail = doc?.getElementById("loadfail");
  if (fail) fail.hidden = false;
}

/** {name} in the text becomes params.name */
const fillParams = (s, params) =>
  s.replace(/\{(\w+)\}/g, (m, k) => (params && k in params ? String(params[k]) : m));

/**
 * The text of a key, with its {params} filled in. A missing key shows itself (the tests make sure
 * none is missing).
 * @param {string} key
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export function tr(key, params) {
  const s = TEXTS[key];
  return typeof s === "string" ? fillParams(s, params) : key;
}

const plurals = new Intl.PluralRules(LANG);
/**
 * A text that depends on a number: the key holds one form for each plural category of the language
 * (ru: one, few, many, other); {n} is the number.
 * @param {string} key
 * @param {number} n
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export function trn(key, n, params) {
  const forms = TEXTS[key];
  if (!forms || typeof forms !== "object") return key;
  return fillParams(forms[plurals.select(n)] ?? forms.other, { n, ...params });
}

/**
 * A text with elements in it, such as links: "Transcription from {wiki}." with params.wiki a link.
 * Returns the pieces in order, texts and elements, for el() or append().
 * @param {string} key
 * @param {Record<string, unknown>} params
 * @returns {any[]}
 */
export function trNodes(key, params) {
  const s = TEXTS[key];
  if (typeof s !== "string") return [key];
  return s
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^\{(\w+)\}$/);
      return m && m[1] in params ? params[m[1]] : part;
    });
}
