"use strict";
// The page's Content-Security-Policy and what the app lets in from outside (imported progress).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { cmp, loadApp } = require("./helpers/app.js");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const tag = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
const policy = Object.fromEntries(
  (tag ? tag[1] : "")
    .split(";")
    .map((d) => d.trim().split(/\s+/))
    .filter((d) => d[0])
    .map(([name, ...sources]) => [name, sources]),
);

test("CSP: the policy is in the page before anything is loaded", () => {
  assert.ok(tag, "a Content-Security-Policy meta tag");
  assert.ok(tag.index < html.indexOf("<link rel="), "before the first <link>");
  assert.ok(tag.index < html.indexOf("<script"), "before the first <script>");
});

test("CSP: nothing inline and nothing evaluated", () => {
  for (const d of ["script-src", "style-src"]) {
    assert.ok(policy[d], d);
    for (const bad of ["'unsafe-inline'", "'unsafe-eval'", "*", "data:", "http:"])
      assert.ok(!policy[d].includes(bad), `${d} has ${bad}`);
  }
  assert.deepEqual(policy["default-src"], ["'none'"]);
  assert.deepEqual(policy["object-src"], ["'none'"]);
  assert.deepEqual(policy["base-uri"], ["'none'"]);
});

test("CSP: the page has no inline script, style, handler or style attribute", () => {
  assert.ok(!/<style[\s>]/.test(html));
  assert.ok(!/<script(?![^>]*(?:\bsrc=|type="application\/ld\+json"))/.test(html));
  assert.ok(!/\son[a-z]+="/i.test(html), "no onclick= and the like");
  assert.ok(!/\sstyle="/.test(html), "no style=");
  // the same in the code: setAttribute("style") and style text are blocked by style-src
  for (const f of fs.readdirSync(path.join(root, "js"))) {
    const js = fs.readFileSync(path.join(root, "js", f), "utf8");
    assert.ok(!/setAttribute\(\s*["']style["']/.test(js), `${f}: setAttribute("style")`);
    assert.ok(!/insertAdjacentHTML|document\.write|\beval\(|new Function\(|innerHTML|outerHTML/.test(js), f);
  }
});

// every address the code talks to has to be in the policy, or that feature stops working on the site
const covers = (sources, host) =>
  sources.some((s) => {
    const m = s.match(/^https:\/\/(\*\.)?([^/]+)$/);
    return m && (m[1] ? host.endsWith("." + m[2]) : host === m[2]);
  });
test("CSP: every site the code loads from or connects to is allowed", () => {
  const found = [];
  for (const f of fs.readdirSync(path.join(root, "js"))) {
    const js = fs.readFileSync(path.join(root, "js", f), "utf8");
    for (const m of js.matchAll(/["'`](https:\/\/[^/"'`]+)/g)) found.push([f, new URL(m[1]).host]);
  }
  const wanted = {
    "www.googletagmanager.com": "script-src",
    "www.gstatic.com": "script-src",
    "firestore.googleapis.com": "connect-src",
    // links the user follows, not loads
    "de.wiktionary.org": null,
    "ru.wiktionary.org": null,
    "en.wiktionary.org": null,
    "www.dwds.de": null,
    "www.goethe.de": null,
    "www.ids-mannheim.de": null,
    "creativecommons.org": null,
  };
  for (const [f, host] of found) {
    assert.ok(host in wanted, `${f}: ${host} is new: say which directive it needs`);
    if (wanted[host]) assert.ok(covers(policy[wanted[host]], host), `${host} in ${wanted[host]}`);
  }
  // what the SDKs fetch by themselves
  assert.ok(covers(policy["script-src"], "apis.google.com"), "sign-in script");
  for (const h of ["identitytoolkit.googleapis.com", "securetoken.googleapis.com"])
    assert.ok(covers(policy["connect-src"], h), h);
  assert.ok(covers(policy["connect-src"], "region1.google-analytics.com"), "Analytics");
  // found with the real sign-in: its script sends a small beacon to apis.google.com
  assert.ok(covers(policy["connect-src"], "apis.google.com"), "the sign-in script's beacon");
  assert.ok(covers(policy["frame-src"], "wortzack.firebaseapp.com"), "the sign-in frame");
  assert.ok(policy["media-src"].includes("blob:"), "recordings are played from blob: addresses");
  assert.ok(policy["img-src"].includes("data:"), "the tab icon in the page is a data: address");
});

// ---- progress text that comes from outside
const round = (extra = {}) => ({ section: "inf", answers: [{ n: 1, ok: true }], ...extra });

test("import: only records of the shape the app writes are taken", async () => {
  const { scope: s } = await loadApp();
  const ok = { r_1: round(), fav: { section: "fav", list: [1, 2, 3] }, r_2_1: round({ answers: [] }) };
  assert.equal(s.importData(JSON.stringify({ app: "wortzack", v: 1, rounds: ok })), 3);
  const bad = {
    "": round(),
    "a/b": round(), // a document path in Firestore
    "a b": round(),
    "1abc": round(),
    constructor: round(),
    toString: round(),
    x: "text",
    y: null,
    z: [],
    r_a: { section: "inf", answers: "no" },
    r_b: { section: "inf", answers: [1, "a"] },
    r_c: { section: "fav", list: ["1"] },
    r_d: { section: "fav", list: [1.5] },
    r_e: { section: "inf" },
  };
  assert.equal(s.importData(JSON.stringify({ rounds: bad })), 0);
  assert.deepEqual(Object.keys(s.rounds).sort(cmp), ["fav", "r_1", "r_2_1"], "nothing else got in");
});

test("import: a __proto__ key does not touch the prototype of the records", async () => {
  const { scope: s } = await loadApp();
  const text = '{"rounds":{"__proto__":{"section":"inf","answers":[],"polluted":true},"r_1":{"answers":[]}}}';
  assert.equal(s.importData(text), 1);
  assert.equal(Object.getPrototypeOf(s.rounds), Object.prototype);
  assert.equal(s.rounds.polluted, undefined);
  assert.equal({}.polluted, undefined);
});

test("import: not an object, an array, too long: not progress", async () => {
  const { scope: s } = await loadApp();
  for (const t of ["[]", "[1,2]", "42", "null", '"text"', "{", ""]) assert.equal(s.importData(t), -1, t);
  assert.equal(s.importData(" ".repeat(5e6 + 1) + "{}"), -1, "over 5 MB");
  assert.equal(s.importData(undefined), -1);
  const many = { section: "inf", answers: new Array(5001).fill({ n: 1 }) };
  assert.equal(s.importData(JSON.stringify({ r_1: many })), 0, "5001 answers in a record");
});
