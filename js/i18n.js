// The words of the interface: lang/<code>.json, one file a language, loaded before anything is drawn.
// One page serves every language: which one, pickLang says before the first screen, and the page takes it
// (<html lang>). The code asks for a text by its key, never writes one itself:
//   tr("quiz.streak", { n: 5 })  →  "5 in a row"
//   trn("count.block", 5)        →  "5 blocks" (the form for the number, by Intl.PluralRules)
// Keys are written out in full where they are used (no "sec." + k): tests/i18n.test.js finds them so.
// This module imports nothing, so any module may call tr at its top level.

export const LANGS = ["ru", "en"];
// offered in the settings, but not translated to the end: nobody gets it without choosing it, and what has
// no translation yet is shown in Russian (data.js)
export const UNFINISHED = ["en"];
/** where the chosen language is saved, on this device only */
export const LANG_KEY = "lang";

/**
 * The language of the app: the chosen one; else Russian for who has progress here (the app spoke only
 * Russian when they started) or has Russian among the languages of the device; else the first of those
 * languages the app knows, else English.
 * @param {string[]} langs the languages the app has, Russian first
 * @param {string | null} saved
 * @param {boolean} played there is progress on this device
 * @param {readonly string[]} wanted navigator.languages
 */
export function pickLang(langs, saved, played, wanted) {
  if (saved && langs.includes(saved)) return saved;
  const codes = wanted.map((l) => l.slice(0, 2).toLowerCase());
  if (played || codes.includes("ru")) return "ru";
  return codes.find((l) => langs.includes(l)) ?? (langs.includes("en") ? "en" : "ru");
}

function startLang() {
  /** @type {string | null} */
  let saved = null;
  let played = false;
  try {
    saved = localStorage.getItem(LANG_KEY);
    // the key of the progress (state.js, LSKEY)
    played = (localStorage.getItem("wortzack.rounds.v1") ?? "{}") !== "{}";
  } catch {}
  const finished = LANGS.filter((l) => !UNFINISHED.includes(l));
  const lang =
    saved && LANGS.includes(saved)
      ? saved
      : pickLang(finished, null, played, globalThis.navigator?.languages ?? []);
  // kept, so that progress made from now on does not turn a new learner's language into Russian
  if (finished.length > 1 && lang !== saved)
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {}
  return lang;
}
export const LANG = startLang();
if (globalThis.document?.documentElement) globalThis.document.documentElement.lang = LANG;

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

/** the address of a document of the site (privacy.html, licenses.html): Russian at the root, others by folder */
export const docPage = (name) => (LANG === "ru" ? "" : LANG + "/") + name;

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
