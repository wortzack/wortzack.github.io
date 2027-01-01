"use strict";
// Draws icons/og-image.png, the picture of a shared link (1200 × 630), with the number of verbs the app shows.
// Run after the words or the levels change: node tools/make-og.js (needs Playwright's Chromium), then raise
// the ?v= of the picture's address (site/index.template.html, tools/build-words.js): messengers keep the old one.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { LANG, LEVELS, t, plural } = require("./site-texts.js");

const ROOT = path.join(__dirname, "..");
const data = (f) => fs.readFileSync(path.join(ROOT, f)).toString("base64");
const font = (name) =>
  `@font-face{font-family:Inter;font-weight:400 700;src:url(data:font/woff2;base64,${data("fonts/" + name + ".woff2")})}`;

async function main() {
  const verbs = JSON.parse(fs.readFileSync(path.join(ROOT, "data/verbs.json"), "utf8"));
  const n = verbs.filter((v) => LEVELS.includes(v.level)).length;
  const html = `<!doctype html><html lang="${LANG}"><meta charset="utf-8"><style>
${font("inter-cyrillic")}
${font("inter-latin").replace("}", ";unicode-range:U+0000-00FF,U+2000-206F}")}
body{margin:0;width:1200px;height:630px;background:#2f4bb5;color:#fff;font-family:Inter;position:relative}
div{position:absolute;left:72px;white-space:nowrap}
svg{position:absolute;left:72px;top:64px;width:62px;height:64px}
.name{left:153px;top:75px;font-size:36px;font-weight:700;line-height:44px}
.count{top:195px;display:flex;align-items:flex-start;gap:28px;font-weight:700}
.count b{font-size:150px;line-height:160px;letter-spacing:-.02em}
.count span{display:block;margin-top:84px;font-size:52px;line-height:58px}
.count i{display:block;font-style:normal;color:#f5b700}
.chips{top:421px;display:flex;gap:12px;font-size:22px;font-weight:600}
.chips span{padding:0 18px;line-height:42px;border-radius:21px;background:#ffffff26}
.lead{top:536px;font-size:26px;line-height:32px;color:#dfe4f7}
</style><body>
<svg viewBox="4 8 92 94"><path fill="#fff" d="M24 12h52a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H46l-18 16V82H24a16 16 0 0 1-16-16V28a16 16 0 0 1 16-16z"/>
<polyline points="30,42 39.2,67 50,47 60.8,67 70,42" fill="none" stroke="#2f4bb5" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="42" cy="27.8" r="5.5" fill="#f5b700"/><circle cx="58" cy="27.8" r="5.5" fill="#f5b700"/></svg>
<div class="name">Wortzack</div>
<div class="count"><b>${n}</b><span>${plural("og.verbs", n)}<i>${LEVELS[0]}–${LEVELS.at(-1)}</i></span></div>
<div class="chips">${["og.cards", "og.choice", "og.type"].map((k) => `<span>${t(k)}</span>`).join("")}</div>
<div class="lead">${t("og.lead")}</div>
</body></html>`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html);
  await page.evaluate("document.fonts.ready");
  await page.screenshot({ path: path.join(ROOT, "icons/og-image.png") });
  await browser.close();
  console.log("icons/og-image.png written");
}
main();
