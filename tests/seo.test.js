"use strict";
// What search engines and link previews read: the head of the page, its static text, the sitemap.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const html = read("index.html");
const meta = (attr, name) => {
  const m = html.match(new RegExp(`<meta\\s+${attr}="${name}"\\s+content="([^"]*)"`));
  return m?.[1];
};
const URL = "https://wortzack.github.io/";

// the verbs the app shows: B2 is in the data but hidden
const shownVerbs = () => {
  const { LEVELS } = require("../tools/site-texts.js");
  return JSON.parse(read("data/verbs.json")).filter((v) => LEVELS.includes(v.level));
};

test("title, description and canonical address", () => {
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  assert.ok(title.length <= 65 && /A1–B1/.test(title), title);
  const d = meta("name", "description");
  assert.ok(d && d.length >= 70 && d.length <= 170, "description of a search snippet's length: " + d);
  assert.match(html, new RegExp(`<link rel="canonical" href="${URL}"`));
  for (const p of ["og:title", "og:description", "og:url", "og:image", "og:locale"])
    assert.ok(meta("property", p), p);
  assert.equal(meta("property", "og:url"), URL);
  assert.equal(meta("property", "og:image"), URL + "icons/og-image.png?v=2");
  const png = fs.readFileSync(path.join(ROOT, "icons/og-image.png"));
  assert.deepEqual(
    [png.readUInt32BE(16), png.readUInt32BE(20)],
    [1200, 630],
    "the preview picture is 1200×630",
  );
});

test("structured data is valid JSON for a free web app", () => {
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  const ld = JSON.parse(raw);
  assert.equal(ld["@type"], "WebApplication");
  assert.equal(ld.url, URL);
  assert.equal(ld.offers.price, "0");
  assert.equal(ld.description, meta("name", "description"));
});

test("the static text before the app is drawn names the real number of verbs", () => {
  const verbs = shownVerbs().length;
  assert.equal(Number(html.match(/<span id="intro-verbs">(\d+)<\/span>/)[1]), verbs);
  assert.ok(meta("name", "description").includes(verbs + " глагол"));
  assert.ok(html.includes("now " + verbs + " verbs"), "claude:search");
});

test("the sitemap lists the pages by their full address", () => {
  const sm = read("sitemap.xml");
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, [URL, URL + "words.html", URL + "privacy.html"]);
  for (const f of ["index.html", "words.html", "privacy.html"]) assert.ok(fs.existsSync(path.join(ROOT, f)));
});

test("words.html is built from the data as it is now", () => {
  const { build } = require("../tools/build-words.js");
  assert.equal(read("words.html"), build(), "run: node tools/build-words.js");
});

test("words.html: every verb by level, and its questions as structured data", () => {
  const page = read("words.html");
  const verbs = JSON.parse(read("data/verbs.json"));
  const rows = [
    ...page.matchAll(/<td lang="de" class="de">([^<]+)(?:<span class="ipa">[^<]*<\/span>)?<\/td>/g),
  ].map((m) => m[1]);
  assert.deepEqual(
    rows,
    ["A1", "A2", "B1"].flatMap((l) => verbs.filter((v) => v.level === l).map((v) => v.de)),
  );
  const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld[0]["@type"], "FAQPage");
  for (const q of ld[0].mainEntity) assert.ok(page.includes(q.name) && q.acceptedAnswer.text.length > 20);
  assert.match(page, new RegExp(`<link rel="canonical" href="${URL}words.html"`));
});

test("llms.txt names the real number of verbs and the pages", () => {
  const llms = read("llms.txt");
  const verbs = shownVerbs().length;
  assert.ok(llms.startsWith("# Wortzack\n"));
  assert.ok(llms.includes(verbs + " глагол"));
  for (const p of ["", "words.html", "privacy.html"]) assert.ok(llms.includes("(" + URL + p + ")"), p);
});

test("the app links the word list from the static text and from the page of the verbs", async () => {
  assert.ok(html.includes('<a href="words.html">'));
  const { loadApp } = require("./helpers/app.js");
  const app = await loadApp();
  const link = () => app.nodes().some((e) => e.tag === "a" && e.href === "words.html#verbs");
  app.scope.go("inf");
  assert.ok(link(), "on the page of the verbs");
  app.scope.go("noun");
  assert.ok(!link(), "not on the page of another part of speech");
});

test("the site is at the root of its domain: robots.txt names the sitemap, favicon.ico is there", () => {
  assert.match(read("robots.txt"), /^Sitemap: https:\/\/wortzack\.github\.io\/sitemap\.xml$/m);
  assert.ok(read("robots.txt").includes("Allow: /"));
  assert.ok(fs.existsSync(path.join(ROOT, "favicon.ico")));
  for (const f of ["index.html", "sitemap.xml", "llms.txt", "privacy.html", "licenses.html", "words.html"])
    assert.ok(!read(f).includes("mkrt4an"), f + " has no old address");
});

test("en/: the documents in English, their local links leading somewhere", () => {
  for (const f of ["privacy.html", "licenses.html", "llms.txt"]) {
    const s = read("en/" + f);
    assert.ok(!/[А-Яа-яЁё]/.test(s), f + " is in English");
    for (const m of s.matchAll(/(?:href="|url\()(\.\.\/[^")#]*)/g))
      assert.ok(fs.existsSync(path.join(ROOT, "en", m[1])), `en/${f}: ${m[1]}`);
  }
  assert.ok(read("en/llms.txt").includes(shownVerbs().length + " verbs"));
});
