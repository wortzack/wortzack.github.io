"use strict";
// The texts of the pages around the app (index.html, the manifest, words.html): site/<language>.json.
// The app's own texts are in lang/<language>.json.
const fs = require("node:fs");
const path = require("node:path");

const LANG = "ru";
const file = path.join(__dirname, "..", "site", LANG + ".json");
/** @type {Record<string, string | Record<string, string>>} */
const TEXTS = JSON.parse(fs.readFileSync(file, "utf8"));

const fill = (s, params) => s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));

/** the text of a key, with its {params} filled in */
function t(key, params = {}) {
  const s = TEXTS[key];
  if (typeof s !== "string") throw new Error(`site/${LANG}.json: no text ${key}`);
  return fill(s, params);
}

const rules = new Intl.PluralRules(LANG);
/** a text that depends on a number: one form for each plural category of the language */
function plural(key, n) {
  const forms = TEXTS[key];
  if (!forms || typeof forms !== "object") throw new Error(`site/${LANG}.json: no plural forms ${key}`);
  return fill(forms[rules.select(n)] ?? forms.other, { n });
}

// the levels the app shows, as js/config.js names them
const found = fs
  .readFileSync(path.join(__dirname, "..", "js", "config.js"), "utf8")
  .match(/LEVELS = (\[.*\]);/);
if (!found) throw new Error("no LEVELS in js/config.js");
/** @type {string[]} */
const LEVELS = JSON.parse(found[1]);

module.exports = { LANG, LEVELS, t, plural };
