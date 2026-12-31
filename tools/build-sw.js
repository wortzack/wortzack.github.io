"use strict";
// Writes the list of files and the version into sw.js (between its <build-sw> marks).
// Run after changing any file the app needs offline: node tools/build-sw.js (npm run build);
// tests/sw.test.js checks that sw.js is up to date.
// The version is a hash of those files, so a changed file gives a new cache, and the old one is removed.
// Recordings (audio/) are not here: they are cached when heard, or when their block starts.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const ROOT_FILES = ["index.html", "styles.css", "privacy.html", "licenses.html", "manifest.webmanifest"];
/** @type {[string, RegExp][]} folder, which files */
const DIRS = [
  ["js", /\.js$/],
  ["data", /\.json$/],
  // the translations of the languages of LANGS (js/i18n.js)
  ["data/ru", /\.json$/],
  ["data/en", /\.json$/],
  ["lang", /\.json$/],
  ["en", /\.html$/],
  ["fonts", /\.woff2$/],
  // the app's icons; the big picture for link previews (og-image.png) is not needed offline
  ["icons", /^(icon\.svg|icon-.*\.png|apple-touch-icon\.png|favicon-.*\.png)$/],
];

function files() {
  const list = [...ROOT_FILES];
  for (const [dir, re] of DIRS)
    for (const f of fs.readdirSync(path.join(ROOT, dir)).sort()) if (re.test(f)) list.push(`${dir}/${f}`);
  return list;
}

function version(list) {
  const h = crypto.createHash("sha256");
  for (const f of list) h.update(f + "\0").update(fs.readFileSync(path.join(ROOT, f)));
  return h.digest("hex").slice(0, 10);
}

/** sw.js as it should be now */
function build(sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8")) {
  const list = files();
  const block =
    `const VERSION = "${version(list)}";\n` +
    `const FILES = [\n${["./", ...list].map((f) => `  "${f}",`).join("\n")}\n];\n`;
  const marks = /(\/\/ <build-sw>[^\n]*\n)[\s\S]*?(\/\/ <\/build-sw>)/;
  if (!marks.test(sw)) throw new Error("sw.js: the <build-sw> marks are missing");
  return sw.replace(marks, (_, open, close) => open + block + close);
}

module.exports = { build, files };

if (require.main === module) {
  fs.writeFileSync(path.join(ROOT, "sw.js"), build());
  console.log("sw.js: " + files().length + " files");
}
