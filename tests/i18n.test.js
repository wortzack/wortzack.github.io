"use strict";
// The texts of the interface (lang/<code>.json, js/i18n.js): every key the code asks for is there, in every
// language, with the same {params}, and a text that counts has a form for each plural category.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { cmp, installGlobals, loadApp } = require("./helpers/app.js");

const root = path.join(__dirname, "..");
const LANG_DIR = path.join(root, "lang");
const langs = fs
  .readdirSync(LANG_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5))
  .sort(cmp);
const texts = (code) => JSON.parse(fs.readFileSync(path.join(LANG_DIR, code + ".json"), "utf8"));
const ru = texts("ru");

const sources = fs
  .readdirSync(path.join(root, "js"))
  .filter((f) => f.endsWith(".js"))
  .map((f) => ({ f, text: fs.readFileSync(path.join(root, "js", f), "utf8") }));
/** the keys the code asks for: tr("…") and trNodes("…", {…}) give a text, trn("…", n) a text by a number */
function usedKeys() {
  const plain = new Set(),
    counted = new Set();
  for (const { f, text } of sources) {
    if (f === "i18n.js") continue;
    for (const m of text.matchAll(/\btr(?:n|Nodes)?\(\s*([^,)]*)/g)) {
      const lit = m[1].match(/^"([\w.-]+)"$/);
      assert.ok(lit, `js/${f}: the key is written out in full, not built: ${m[0]}`);
      (m[0].startsWith("trn") ? counted : plain).add(lit[1]);
    }
  }
  return { plain, counted };
}
const params = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(cmp);

test("every key the code asks for is in lang/ru.json, of the right kind, and every key there is used", () => {
  const { plain, counted } = usedKeys();
  for (const k of plain) assert.equal(typeof ru[k], "string", `tr("${k}"): a text in lang/ru.json`);
  for (const k of counted) {
    assert.ok(ru[k] && typeof ru[k] === "object", `trn("${k}"): plural forms in lang/ru.json`);
    for (const form of Object.values(ru[k])) assert.ok(form.includes("{n}"), `${k}: each form shows {n}`);
  }
  for (const k of Object.keys(ru))
    assert.ok(plain.has(k) || counted.has(k), `lang/ru.json: ${k} is not used`);
});

test("lang/: each language is in LANGS, with the keys and the {params} of Russian", () => {
  const LANGS = JSON.parse(
    fs.readFileSync(path.join(root, "js", "i18n.js"), "utf8").match(/export const LANGS = (\[[^\]]*\])/)[1],
  );
  assert.deepEqual([...LANGS].sort(cmp), langs, "the files in lang/ and LANGS in js/i18n.js");
  assert.equal(LANGS[0], "ru", "the first one is the default");
  for (const code of langs) {
    const t = texts(code);
    assert.deepEqual(Object.keys(t).sort(cmp), Object.keys(ru).sort(cmp), `lang/${code}.json: the same keys`);
    const cats = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
    for (const [k, v] of Object.entries(t)) {
      if (typeof ru[k] === "string") {
        assert.equal(typeof v, "string", `${code}: ${k} is a text`);
        assert.ok(v.trim(), `${code}: ${k} is not empty`);
        assert.deepEqual(params(v), params(ru[k]), `${code}: ${k} has the {params} of ru`);
      } else {
        assert.deepEqual(Object.keys(v).sort(cmp), [...cats].sort(cmp), `${code}: ${k} has the plural forms`);
      }
    }
  }
});

test("tr fills in the params, trn takes the form for the number", async () => {
  const s = (await loadApp()).scope;
  assert.equal(s.LANG, "ru");
  assert.equal(s.tr("mode.cards"), "Карточки");
  assert.equal(s.tr("no.such.key"), "no.such.key", "a missing key shows itself");
  const blocks = (n) => s.trn("count.block", n);
  assert.deepEqual([1, 2, 5, 11, 21, 22, 25, 111, 1.5].map(blocks), [
    "1 блок",
    "2 блока",
    "5 блоков",
    "11 блоков",
    "21 блок",
    "22 блока",
    "25 блоков",
    "111 блоков",
    "1.5 блока",
  ]);
  // a text with elements in it: the pieces in order, the elements themselves in their places
  const wiki = { link: "wiki" },
    license = { link: "license" },
    all = { link: "all" };
  const parts = s.trNodes("source.note", { wiki, license, all });
  assert.deepEqual(
    parts.filter((p) => typeof p !== "string"),
    [wiki, license, all],
  );
  assert.ok(parts[0].startsWith("Слова и уровни сверены"));
  assert.equal(parts.at(-1), ".");
  assert.deepEqual(s.trNodes("no.such.key", {}), ["no.such.key"]);
  assert.equal(s.SECS.inf, "Инфинитив", "the names in config.js come from lang/ru.json");
  assert.deepEqual(s.PERSONS[2], ["er/sie/es", "он, она, оно"]);
});

test("the texts do not load: the page says so, in its own words", async () => {
  const { ids } = installGlobals();
  const fetchData = globalThis.fetch;
  globalThis.fetch = (url, opts) =>
    String(url).startsWith("lang/") ? { ok: false, status: 404 } : fetchData(url, opts);
  ids.loadfail = { hidden: true };
  ids.loading = { hidden: false };
  await assert.rejects(import("../js/i18n.js?fail"), /lang\/ru\.json: 404/);
  assert.equal(ids.loadfail.hidden, false, "the message in index.html is shown");
  assert.equal(ids.loading.hidden, true);
});

test("index.html has the message for a failed load, hidden until then", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /<p id="loading"[^>]*>/);
  assert.match(html, /<p id="loadfail" hidden>/);
});

// every text goes through lang/: a Russian string left in the code would not be translated
test("js/ holds no Russian text of its own", () => {
  // still there on purpose: they belong to the translations of the words, which are Russian only for now
  // (the stop words that choose the options of a round, and ё = е in the dictionary search)
  const allowed = { "options.js": /.*/g, "dict.js": /\.replace\(\/ё\/g, "е"\)/g };
  for (const { f, text } of sources) {
    const code = text
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|\s)\/\/.*$/gm, "$1")
      .replace(allowed[f] ?? /(?!)/g, "");
    assert.equal(code.match(/.*[А-Яа-яЁё].*/)?.[0].trim(), undefined, `js/${f}: a text for lang/ru.json`);
  }
});
