"use strict";
// The pages around the app: built from site/*.template.* and the texts of site/<language>.json.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { build, PAGES } = require("../tools/build-site.js");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("index.html and the manifest are built from their templates as they are now", () => {
  for (const [from, to] of PAGES) assert.equal(read(to), build(from), "run: npm run build");
});

test("the templates and the builders hold no Russian text of their own", () => {
  const files = [
    ...PAGES.map(([from]) => from),
    "tools/build-site.js",
    "tools/build-words.js",
    "tools/make-og.js",
  ];
  for (const f of files)
    assert.equal(
      read(f)
        .match(/.*[А-Яа-яЁё].*/)?.[0]
        .trim(),
      undefined,
      f,
    );
});

test("site/ru.json: every text is used", () => {
  const sources = [...PAGES.map(([from]) => from), "tools/build-words.js", "tools/make-og.js"]
    .map(read)
    .join("\n");
  for (const key of Object.keys(JSON.parse(read("site/ru.json")))) {
    const faq = key.match(/^words\.faq\.\w+\.[qa]$/); // asked for by a built key, one per question
    assert.ok(faq || sources.includes(key), `${key} is not used`);
  }
});
