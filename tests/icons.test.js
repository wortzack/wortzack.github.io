"use strict";
// The interface draws its own line icons (js/icons.js); emoji are left to the pictures of the words.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const JS = path.join(__dirname, "..", "js");
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2300}-\u{23FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]|\u{FE0F}/gu;
// the picture of a word that has none: a word picture too
const WORD_PIC = "🙂";
// the stars of the favourites are text in the labels ("★ Все · 56"), like letters; ✓ and ✕ are only what the
// test DOM shows in place of an icon
const TEXT = new Set([WORD_PIC, "★", "☆", "✓", "✕"]);

test("no emoji in the interface code: its icons are the line icons of js/icons.js", () => {
  for (const f of fs.readdirSync(JS).filter((x) => x.endsWith(".js"))) {
    const code = fs
      .readFileSync(path.join(JS, f), "utf8")
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join("\n");
    const found = [...new Set(code.match(EMOJI) ?? [])].filter((c) => !TEXT.has(c));
    assert.deepEqual(found, [], f);
  }
});

test("every icon the parts of speech and the topics name is drawn", () => {
  const icons = fs.readFileSync(path.join(JS, "icons.js"), "utf8");
  const home = fs.readFileSync(path.join(JS, "home.js"), "utf8");
  const from = home.indexOf("const TOPIC_PIC = {");
  const topics = home.slice(from, home.indexOf("};", from));
  const names = [...home.matchAll(/pic: "([a-z]+)"/g), ...topics.matchAll(/: "([a-z]+)"/g)].map((m) => m[1]);
  assert.ok(names.length >= 15, "found the names");
  for (const n of new Set(names)) assert.match(icons, new RegExp("^\\s+" + n + ": \\[", "m"), n);
});
