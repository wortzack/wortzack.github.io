"use strict";
// Builds index.html and manifest.webmanifest from the templates in site/ and the texts of the language.
// Edit the templates, not the built files, then: npm run build (tests/seo.test.js checks they are up to date).
// In a template {{key}} is a text of site/<language>.json ({verbs} in it: how many verbs there are),
// {{app:key}} a text of the app (lang/<language>.json), {{verbs}} the number itself.
const fs = require("node:fs");
const path = require("node:path");
const { LANG, LEVELS, t } = require("./site-texts.js");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const PAGES = [
  ["site/index.template.html", "index.html"],
  ["site/manifest.template.webmanifest", "manifest.webmanifest"],
];

const escHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const escJson = (s) => JSON.stringify(s).slice(1, -1).replace(/</g, "\\u003c");

/** the built text of one template */
function build(template) {
  const app = JSON.parse(read(`lang/${LANG}.json`));
  const verbs = JSON.parse(read("data/verbs.json")).filter((v) => LEVELS.includes(v.level)).length;
  const fill = (text, esc) =>
    text.replace(/\{\{(app:)?([\w.]+)\}\}/g, (_, fromApp, key) => {
      if (fromApp) {
        if (typeof app[key] !== "string") throw new Error(`lang/${LANG}.json: no text ${key}`);
        return esc(app[key]);
      }
      return key === "verbs" ? String(verbs) : esc(t(key, { verbs }));
    });
  const source = read(template);
  if (template.endsWith(".webmanifest")) return fill(source, escJson);
  // inside the structured data the texts are JSON strings, everywhere else HTML
  return source
    .split(/(<script type="application\/ld\+json">[\s\S]*?<\/script>)/)
    .map((part, i) => fill(part, i % 2 ? escJson : escHtml))
    .join("");
}

module.exports = { build, PAGES };

if (require.main === module) {
  for (const [from, to] of PAGES) fs.writeFileSync(path.join(ROOT, to), build(from));
  console.log(PAGES.map(([, to]) => to).join(", ") + " written");
}
