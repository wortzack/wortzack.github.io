"use strict";
// What the browser and the people reading the page see around the app: the colour of its frame,
// reduced motion, the credits for what is not ours.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("the colour of the browser frame is the colour of the app bar, everywhere", () => {
  // the app bar is the colour of the page: light and dark
  const css = read("styles.css");
  const light = css.match(/:root \{[\s\S]*?--bg:\s*(#[0-9a-f]{6})/i)?.[1];
  const dark = css.match(/:root\[data-theme="dark"\] \{[\s\S]*?--bg:\s*(#[0-9a-f]{6})/i)?.[1];
  assert.ok(light && dark, "--bg is defined for both themes");
  assert.equal(JSON.parse(read("manifest.webmanifest")).theme_color, light, "manifest.webmanifest");
  const app = read("index.html");
  for (const [scheme, c] of [
    ["light", light],
    ["dark", dark],
  ])
    assert.match(
      app,
      new RegExp(
        `<meta\\s+name="theme-color"\\s+content="${c}"\\s+media="\\(prefers-color-scheme: ${scheme}\\)"`,
        "i",
      ),
      `index.html, ${scheme}`,
    );
  // the pages around the app keep their blue header, and the frame is that blue
  for (const f of ["privacy.html", "licenses.html", "words.html"])
    assert.match(read(f), /<meta\s+name="theme-color"\s+content="#2f4bb5"/i, f);
});

test("with reduced motion asked for, nothing animates", () => {
  const css = read("styles.css");
  const m = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/);
  assert.ok(m, "a prefers-reduced-motion block");
  assert.match(m[1], /transition-duration:\s*0\.01ms !important/);
  assert.match(m[1], /animation-duration:\s*0\.01ms !important/);
  assert.match(m[1], /scroll-behavior:\s*auto !important/);
});

test("what comes from Wiktionary is credited with its licence, on the page and in the app", () => {
  const page = read("licenses.html");
  assert.ok(page.includes("https://de.wiktionary.org/"), "a link to the source");
  assert.ok(page.includes("https://creativecommons.org/licenses/by-sa/4.0/"), "a link to the licence");
  assert.match(page, /CC BY-SA 4\.0/);
  assert.match(page, /Изменения:/, "what was changed");
  assert.match(page, /OFL/, "the font licence");
  assert.match(page, /CC0/, "the voice licence");
  assert.ok(fs.existsSync(path.join(ROOT, "fonts/OFL.txt")));
  assert.match(page, /Все права защищены/, "the rights are reserved, said out loud");
  assert.match(read("README.md"), /All rights reserved/);
  assert.ok(!fs.existsSync(path.join(ROOT, "LICENSE")), "no LICENSE file: that would grant rights");
  assert.ok(read("js/settings.js").includes('docPage("licenses.html")'), "the settings link to it");
  assert.ok(read("tools/build-words.js").includes('href="licenses.html"'), "words.html links to it");
});

test("links in the note under the sources are text links, not rows of the list", () => {
  const css = read("styles.css");
  assert.ok(!/^\.srcs a[\s{:]/m.test(css), "the row style is for .srcs > a only");
  assert.match(css, /\.srcs > a \{/);
  assert.match(css, /\.srcs > p\.hint a \{/);
});
