"use strict";
// Builds words.html, the word list for search engines and AI search, from data/*.json.
// Run after changing the words: node tools/build-words.js (tests/seo.test.js checks it is up to date).
// Only parts of speech that are open in the app go here: their lists are checked against the exam lists.
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const URL = "https://wortzack.github.io/";
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ruNum = (n, one, few, many) =>
  n +
  " " +
  (n % 10 === 1 && n % 100 !== 11
    ? one
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)
      ? few
      : many);

const SOURCES = [
  [
    "Goethe / telc «Start Deutsch 1» (A1)",
    "https://www.goethe.de/pro/relaunch/prf/de/A1_SD1_Wortliste_02.pdf",
  ],
  ["Goethe-Zertifikat A2", "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_A2_Wortliste.pdf"],
  ["Goethe-Zertifikat B1", "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_B1_Wortliste.pdf"],
  ["telc «Deutsch-Test für Zuwanderer»", "https://www.goethe.de/resources/files/pdf209/dtz_wortliste.pdf"],
  [
    "частотный список DeReWo (B2)",
    "https://www.ids-mannheim.de/en/s/corpus-linguistics/projects/methods-of-analysis/corpus-based-lemma-and-word-form-lists/",
  ],
];

function build() {
  // the German words with their Russian translations (the same order)
  const words = JSON.parse(read("data/ru/verbs.json"));
  const verbs = JSON.parse(read("data/verbs.json")).map((v, i) => ({
    ...v,
    ru: words[i].tr,
    example: { de: v.example.de, ru: words[i].example },
  }));
  const by = (l) => verbs.filter((v) => v.level === l);
  const levels = ["A1", "A2", "B1", "B2"].map((l) => [l, by(l)]).filter(([, list]) => list.length);
  const n = (l) => by(l).length;
  const shown = verbs.length;
  const perf = (v) => v.perfekt.aux + " " + (v.de.startsWith("sich ") ? "sich " : "") + v.perfekt.participle;
  const row = (v) =>
    `<tr><td lang="de" class="de">${esc(v.de)}${v.ipa ? `<span class="ipa">[${esc(v.ipa)}]</span>` : ""}</td><td class="ru">${esc(v.ru)}</td>` +
    `<td lang="de" class="pf">${esc(perf(v))}</td>` +
    `<td class="ex"><span lang="de">${esc(v.example.de)}</span> <span class="mute">${esc(v.example.ru)}</span></td></tr>`;
  const table = (list) =>
    `<table><thead><tr><th>Глагол</th><th>Перевод</th><th>Perfekt</th><th>Пример</th></tr></thead>` +
    `<tbody>\n${list.map(row).join("\n")}\n</tbody></table>`;
  // only facts from the exam lists and from this list itself
  const faq = [
    [
      "Сколько глаголов нужно знать для экзамена A1?",
      `В официальном списке слов экзамена «Start Deutsch 1», общем для Goethe и telc, около 150 глаголов. Здесь все они: ${ruNum(n("A1"), "глагол", "глагола", "глаголов")}.`,
    ],
    [
      "Сколько глаголов добавляется на уровне A2?",
      `Список Goethe-Zertifikat A2 добавляет к A1 ещё ${ruNum(n("A2"), "глагол", "глагола", "глаголов")}.`,
    ],
    [
      "Сколько глаголов добавляется на уровне B1?",
      `Список Goethe-Zertifikat B1 добавляет к A1 и A2 ещё ${ruNum(n("B1"), "глагол", "глагола", "глаголов")}.`,
    ],
    [
      "Откуда глаголы уровня B2?",
      `Официального списка слов B2 у Goethe и telc нет. Здесь ${ruNum(n("B2"), "глагол", "глагола", "глаголов")} B2: самые частые глаголы немецкого по частотному списку DeReWo (IDS Mannheim), которых нет в списках A1–B1, сверенные с модельными тестами Goethe и telc B2. Всего на этой странице ${ruNum(shown, "глагол", "глагола", "глаголов")}.`,
    ],
    [
      "Откуда взяты слова и уровни?",
      "A1–B1 — из официальных списков слов Goethe-Institut и telc: Start Deutsch 1 (A1), Goethe-Zertifikat A2 и B1, Deutsch-Test für Zuwanderer. B2 — по частотному списку DeReWo и модельным тестам Goethe и telc B2. Перевод, примеры и формы Perfekt составлены для Wortzack.",
    ],
  ];
  const title = "Немецкие слова A1–B2 с переводом: глаголы к экзаменам Goethe и telc — Wortzack";
  const desc = `Все ${ruNum(shown, "немецкий глагол", "немецких глагола", "немецких глаголов")} уровней A1–B2 к экзаменам Goethe и telc: перевод на русский, Perfekt и пример. С тренажёром для запоминания.`;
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
<html lang="ru">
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
<meta property="og:locale" content="ru_RU" />
<meta property="og:url" content="${URL}words.html" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:image" content="${URL}icons/og-image.png" />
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
<header><nav><a class="home" href="./">Wortzack</a><a class="go" href="./">Учить слова →</a></nav></header>
<main>
<h1>Немецкие слова A1–B2 с переводом</h1>
<p class="lead">Слова уровней A1–B2 с переводом на русский, формами и примерами. A1–B1 сверены с официальными списками Goethe и telc, B2 — с частотным списком и модельными тестами B2. Сейчас здесь глаголы; существительные и другие части речи появятся, когда будут готовы в приложении.</p>
<ul class="toc">
${levels.map(([l, list]) => `<li><a href="#verbs-${l.toLowerCase()}">Глаголы ${l} · ${list.length}</a></li>`).join("\n")}
<li><a href="#faq">Частые вопросы</a></li>
</ul>
<h2 id="verbs">Глаголы — ${shown}</h2>
${levels
  .map(
    ([l, list]) =>
      `<h3 id="verbs-${l.toLowerCase()}">${l} — ${ruNum(list.length, "глагол", "глагола", "глаголов")}</h3>\n${table(list)}`,
  )
  .join("\n")}
<h2 id="faq">Частые вопросы</h2>
<div class="faq">
${faq.map(([q, a], i) => `<details${i ? "" : " open"}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n")}
</div>
<div class="cta"><b>Выучить эти слова: карточки, выбор, написание</b><a href="./">Начать бесплатно</a></div>
<p class="src">Источники: ${SOURCES.map(([t, u]) => `<a href="${u}">${esc(t)}</a>`).join(", ")}. Транскрипция (IPA) — <a href="https://de.wiktionary.org/">Викисловарь</a>, лицензия <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ru">CC BY-SA 4.0</a>. <a href="licenses.html">Все источники и лицензии</a>.</p>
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
