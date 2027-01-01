"use strict";
// Builds words.html, the word list for search engines and AI search, from data/*.json.
// Run after changing the words: node tools/build-words.js (tests/seo.test.js checks it is up to date).
// Only parts of speech that are open in the app go here: their lists are checked against the exam lists.
const fs = require("node:fs");
const path = require("node:path");
const { LANG, LEVELS, t, plural } = require("./site-texts.js");

const ROOT = path.join(__dirname, "..");
const URL = "https://wortzack.github.io/";
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const sources = () => [
  [
    "Goethe / telc «Start Deutsch 1» (A1)",
    "https://www.goethe.de/pro/relaunch/prf/de/A1_SD1_Wortliste_02.pdf",
  ],
  ["Goethe-Zertifikat A2", "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_A2_Wortliste.pdf"],
  ["Goethe-Zertifikat B1", "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_B1_Wortliste.pdf"],
  ["telc «Deutsch-Test für Zuwanderer»", "https://www.goethe.de/resources/files/pdf209/dtz_wortliste.pdf"],
  ...(LEVELS.includes("B2")
    ? [
        [
          t("words.source.dere"),
          "https://www.ids-mannheim.de/en/s/corpus-linguistics/projects/methods-of-analysis/corpus-based-lemma-and-word-form-lists/",
        ],
      ]
    : []),
];

function build() {
  const verbCount = (k) => plural("words.count", k);
  // the German words with their translations (the same order)
  const words = JSON.parse(read(`data/${LANG}/verbs.json`));
  const verbs = JSON.parse(read("data/verbs.json")).map((v, i) => ({
    ...v,
    tr: words[i].tr,
    example: { de: v.example.de, tr: words[i].example },
  }));
  const by = (l) => verbs.filter((v) => v.level === l);
  const levels = LEVELS.map((l) => [l, by(l)]).filter(([, list]) => list.length);
  const n = (l) => by(l).length;
  const shown = levels.reduce((sum, [, list]) => sum + list.length, 0);
  const perf = (v) => v.perfekt.aux + " " + (v.de.startsWith("sich ") ? "sich " : "") + v.perfekt.participle;
  const row = (v) =>
    `<tr><td lang="de" class="de">${esc(v.de)}${v.ipa ? `<span class="ipa">[${esc(v.ipa)}]</span>` : ""}</td><td class="ru">${esc(v.tr)}</td>` +
    `<td lang="de" class="pf">${esc(perf(v))}</td>` +
    `<td class="ex"><span lang="de">${esc(v.example.de)}</span> <span class="mute">${esc(v.example.tr)}</span></td></tr>`;
  const table = (list) =>
    `<table><thead><tr><th>${t("words.col.verb")}</th><th>${t("words.col.tr")}</th><th>Perfekt</th><th>${t("words.col.example")}</th></tr></thead>` +
    `<tbody>\n${list.map(row).join("\n")}\n</tbody></table>`;
  // only facts from the exam lists and from this list itself
  const numbers = {
    a1: verbCount(n("A1")),
    a2: verbCount(n("A2")),
    b1: verbCount(n("B1")),
    b2: verbCount(n("B2")),
    shown: verbCount(shown),
  };
  const faq = ["a1", "a2", "b1", ...(LEVELS.includes("B2") ? ["b2"] : []), "src"].map((k) => [
    t(`words.faq.${k}.q`),
    t(`words.faq.${k}.a`, numbers),
  ]);
  const title = t("words.title");
  const desc = t("words.description", { verbs: plural("words.countGerman", shown) });
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map(([q, a]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ];
  const fontsMatch = read("privacy.html").match(/( *@font-face \{[\s\S]*?\}\n)+/);
  if (!fontsMatch) throw new Error("no @font-face in privacy.html");
  const fonts = fontsMatch[0];
  return `<!doctype html>
<html lang="${t("page.lang")}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<!-- built by tools/build-words.js from data/*.json: change the data and run it again, do not edit by hand -->
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="${URL}words.html" />
<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png" />
<meta name="theme-color" content="#2f4bb5" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="Wortzack" />
<meta property="og:locale" content="${t("page.locale")}" />
<meta property="og:url" content="${URL}words.html" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:image" content="${URL}icons/og-image.png?v=2" />
<meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>
${fonts}body{margin:0;background:#eef0f4;color:#1b2340;font:16px/1.5 "Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:#2f4bb5}
header{background:#2f4bb5;padding:env(safe-area-inset-top) 16px 0}
header nav{max-width:1000px;margin:0 auto;display:flex;align-items:center;gap:12px;min-height:60px}
header .home{color:#fff;font-weight:700;font-size:20px;text-decoration:none}
header .go{margin-left:auto;background:#fff;color:#2f4bb5;border-radius:8px;padding:8px 14px;font-weight:600;text-decoration:none}
main{max-width:1000px;margin:0 auto;padding:24px 16px 48px}
h1{margin:0 0 12px;font-size:clamp(26px,4vw,36px);line-height:1.15}
h2{margin:32px 0 12px;font-size:26px}
h3{margin:24px 0 10px;font-size:20px}
.lead{max-width:760px;color:#5d6580;font-size:17px;margin:0 0 16px}
.toc{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}
.toc a{display:inline-block;border:1.5px solid #2f4bb5;border-radius:999px;padding:6px 14px;font-weight:600;font-size:14px;text-decoration:none}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d5d9e4;border-radius:12px;overflow:hidden}
th{text-align:left;color:#5d6580;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;padding:10px 12px}
td{padding:10px 12px;border-top:1px solid #d5d9e4;vertical-align:top}
td.de{font-weight:600}
td.de .ipa{display:block;font-weight:400;font-size:14px;color:#5d6580}
td.pf{white-space:nowrap}
td.ex{font-size:14px}
td.ex .mute{display:block}
.mute{color:#5d6580}
.faq{background:#fff;border:1px solid #d5d9e4;border-radius:12px;padding:0 20px}
.faq details{border-top:1px solid #d5d9e4;padding:12px 0}
.faq details:first-child{border-top:0}
.faq summary{font-weight:600;cursor:pointer}
.faq p{margin:8px 0 0;color:#5d6580}
.cta{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;background:#2f4bb5;color:#fff;border-radius:12px;padding:20px 24px;margin-top:32px}
.cta b{font-size:18px}
.cta a{background:#fff;color:#2f4bb5;border-radius:8px;padding:12px 20px;font-weight:600;text-decoration:none}
.src{font-size:14px;color:#5d6580;margin-top:24px}
@media (max-width:640px){
thead{display:none}
table,tbody,tr,td{display:block}
tr{border-top:1px solid #d5d9e4;padding:10px 14px;display:grid;grid-template-columns:1fr auto;column-gap:8px}
tr:first-child{border-top:0}
td{border:0;padding:0}
td.pf{grid-column:2;grid-row:1;color:#5d6580;font-size:14px}
td.ru,td.ex{grid-column:1/-1}
td.ru{margin-top:2px}
td.ex{font-size:13px;color:#5d6580}
}
</style>
</head>
<body>
<header><nav><a class="home" href="./">Wortzack</a><a class="go" href="./">${t("words.learn")}</a></nav></header>
<main>
<h1>${t("words.h1")}</h1>
<p class="lead">${t("words.lead")}</p>
<ul class="toc">
${levels.map(([l, list]) => `<li><a href="#verbs-${l.toLowerCase()}">${t("words.toc", { level: l, n: list.length })}</a></li>`).join("\n")}
<li><a href="#faq">${t("words.faq.title")}</a></li>
</ul>
<h2 id="verbs">${t("words.all", { n: shown })}</h2>
${levels
  .map(
    ([l, list]) => `<h3 id="verbs-${l.toLowerCase()}">${l} — ${verbCount(list.length)}</h3>\n${table(list)}`,
  )
  .join("\n")}
<h2 id="faq">${t("words.faq.title")}</h2>
<div class="faq">
${faq.map(([q, a], i) => `<details${i ? "" : " open"}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n")}
</div>
<div class="cta"><b>${t("words.cta")}</b><a href="./">${t("words.start")}</a></div>
<p class="src">${t("words.sources")}: ${sources()
    .map(([name, u]) => `<a href="${u}">${esc(name)}</a>`)
    .join(
      ", ",
    )}. ${t("words.ipa")} — <a href="https://de.wiktionary.org/">${t("words.wiki")}</a>, ${t("words.license")} <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.${t("page.lang")}">CC BY-SA 4.0</a>. <a href="licenses.html">${t("words.allSources")}</a>.</p>
</main>
</body>
</html>
`;
}

module.exports = { build };
if (require.main === module) {
  fs.writeFileSync(path.join(ROOT, "words.html"), build());
  console.log("words.html written");
}
