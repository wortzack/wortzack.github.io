"use strict";
// Home → part of speech → topic → blocks, with the sections still locked as in production.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, playRound } = require("./helpers/app.js");

test("from home to a round and back, with the shipped LOCKED flags", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  const has = (t) => app.text().includes(t);

  assert.equal(s.tab, "home");
  for (const t of ["Части речи", "Глаголы", "Существительные", "Предлоги", "Прилагательные"])
    assert.ok(has(t), t);
  // verbs and nouns are open for now: the other parts of speech are small tags in one "Скоро" card; those
  // with planned topics open to show them, locked
  assert.ok(app.button("Глаголы").className === "row2 pos", "verbs: open");
  assert.ok(app.button("Существительные").className === "row2 pos", "nouns: open");
  assert.equal(app.byClass("row2 pos off").length, 0, "no dimmed rows any more");
  assert.equal(app.byClass("card soonc").length, 1, "one card for what is coming");
  assert.ok(has("Скоро") && has("в разработке"));
  for (const t of ["Предлоги", "Прилагательные", "Местоимения"])
    assert.equal(app.button(t).className, "chip soon", t + ": a tag in the card");
  app.button("Местоимения").click();
  assert.equal(s.tab, "pos:pron");
  for (const t of ["Вопросительные слова", "Личные местоимения", "Притяжательные"]) {
    assert.ok(has(t), t);
    assert.equal(app.button(t), undefined, t + ": locked");
  }
  s.go("home");
  app.button("Предлоги").click();
  assert.equal(s.tab, "pos:prep", "a locked part of speech shows its topic, locked");
  assert.equal(app.button("Предлоги"), undefined);
  s.go("home");
  for (const t of ["Числительные", "Наречия", "Союзы"]) {
    assert.ok(has(t), t);
    assert.equal(app.button(t), undefined, t + ": locked, not a button");
  }
  assert.ok(app.button("Начать"), "start button without history");
  assert.ok(app.ids["tab-learn"].onclick && app.ids["tab-set"].onclick, "logo and settings in the app bar");
  assert.notEqual(app.ids["tab-stats"].disabled, true, "statistics is open");

  // verbs open straight on the blocks of the infinitive; the topics are tabs over them
  app.button("Глаголы").click();
  assert.equal(s.tab, "inf");
  assert.equal(app.button("Инфинитив").className, "ttab on", "the open topic, chosen");
  assert.ok(has("Лица"), "the planned topics are named");
  assert.ok(app.button("Модальные глаголы"), "modal verbs: open");
  assert.ok(app.button("Perfekt"), "Perfekt: open");
  assert.equal(app.button("Лица"), undefined, "locked topic is not a button");
  assert.ok(
    app.buttons().some((b) => b.title === "Назад: Учить"),
    "back to home",
  );
  s.go("pos:verb");
  assert.equal(s.tab, "inf", "the old address of the verbs leads to their blocks");

  // the lead button starts the cards; Узнавание before them is there, but not needed for the block
  app
    .byClass("primary")
    .find((b) => b.textContent === "Прогон 1")
    .click();
  assert.equal(s.round.mode, "cards");
  playRound(app, { limit: 3 });
  app
    .buttons()
    .find((b) => b.title === "К блокам")
    .click();
  assert.equal(s.round, null);
  assert.equal(s.tab, "inf");

  s.go("home");
  assert.ok(has("Карточки, 3 из 10"));
  app.button("Продолжить").click();
  assert.equal(s.round.mode, "cards");
  assert.equal(s.round.i, 3);

  s.go("stats");
  assert.ok(has("Статистика"));
  s.go("set");
  assert.ok(has("Настройки") && has("Тренировка"));
});

test("locked sections cannot be opened from statistics", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  s.statSec = "per";
  s.go("stats");
  assert.equal(s.statSec, "inf");
  assert.equal(
    app.buttons().find((b) => b.textContent === "Лица"),
    undefined,
    "locked topics are not offered",
  );
  assert.ok(
    app.buttons().some((b) => b.textContent === "Perfekt"),
    "the open ones are: Perfekt",
  );
});

test("statistics: the level once as a heading, a block's numbers on its row", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  s.go("stats");
  const levels = app
    .nodes()
    .filter((e) => e.className === "blv")
    .map((e) => e._t);
  assert.deepEqual(levels, ["A1", "A2", "B1", "B2"]);
  const rows = app
    .nodes()
    .filter((e) => e.className === "bl")
    .map((e) => e._t);
  assert.equal(rows[0], "1–10");
  assert.equal(rows.length, s.nBlocks("inf"));
});

test("statistics for every section", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "type"), "type", 0);
  playRound(app, { typed: (v) => (v.n % 2 ? v.de : "falsch") });
  s.round = null;
  for (const sec of ["inf", "per", "perf"]) {
    s.statSec = sec;
    s.go("stats");
    assert.ok(app.text().includes("Статистика"), sec);
  }
  s.statSec = "inf";
  s.render();
  assert.ok(app.text().includes("50%"), "share of right answers");
  assert.ok(
    app.nodes().some((e) => e.className === "errs"),
    "list of mistakes",
  );
});

test("statistics: one row per block, a tap shows the word", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("stats");
  const squares = () => app.nodes().filter((e) => e.className.startsWith("sq"));
  assert.equal(app.byClass("brow").length, s.nBlocks("inf"));
  assert.equal(squares().length, s.VERBS.length);
  squares()[0].click();
  assert.equal(app.byClass("pick").length, 1);
  assert.ok(app.text().includes(s.VERBS[0].de), "the word under its row");
  squares()[0].click();
  assert.equal(app.byClass("pick").length, 0, "a second tap hides it");
});

test("settings open over a round and the back arrow returns into it; text size is adjustable", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  const run = s.round;
  s.go("set");
  assert.ok(app.text().includes("Размер текста"));
  const sizeBtn = (name) => app.buttons().find((b) => b.getAttribute("aria-label") === name);
  assert.deepEqual(
    s.SIZES.map((z) => z[1]),
    ["Крошечный", "Очень мелкий", "Мелкий", "Мельче", "Обычный", "Крупнее", "Крупный"],
  );
  assert.deepEqual(
    s.SIZES.slice(0, 3).map((z) => z.slice(2)),
    [
      [18, 12],
      [20, 14],
      [22, 16],
    ],
    "two more steps below the smallest one, 2 px each, for the word and for the answers",
  );
  sizeBtn("Крошечный").click();
  assert.equal(s.size, "xxs");
  sizeBtn("Мелкий").click();
  assert.equal(s.size, "xs");
  sizeBtn("Крупнее").click();
  assert.equal(s.size, "m");
  app
    .buttons()
    .find((b) => b.title === "Назад: упражнение")
    .click();
  assert.equal(s.tab, "inf");
  assert.equal(s.round, run, "the same round is still open");
});

test("prepositions: straight from home to their blocks; the case comes with the answer", async () => {
  const app = await loadApp();
  const s = app.scope;
  const has = (t) => app.text().includes(t);

  assert.ok(has("30 предлогов"), "home card counts the prepositions");
  app.button("Предлоги").click();
  assert.equal(s.tab, "prep", "one topic: no in-between screen");
  // the levels are tabs; under them the blocks of the level of the chosen block, by their number
  const tabs = () => app.byClass("segc lvseg")[0].kids;
  const tiles = () => app.byClass("blocks")[0].kids;
  assert.deepEqual(
    tabs().map((x) => x.kids[0]._t),
    ["A1", "A2", "B1"],
    "a tab for each level, B1 too",
  );
  assert.deepEqual(
    tiles().map((b) => [b.textContent, b.title]),
    [
      ["1", "Слова 1–10"],
      ["2", "Слова 11–21"],
    ],
    "21 A1 words in 2 blocks",
  );
  tabs()[1].click();
  assert.equal(tabs()[1].getAttribute("aria-pressed"), "true", "A2 is shown");
  assert.deepEqual(
    tiles().map((b) => [b.textContent, b.title]),
    [["1", "Слова 1–9"]],
    "then 9 A2 words",
  );
  assert.equal(s.selected.prep ?? 0, 0, "a tab only shows the blocks, the chosen one stays");
  const b1 = app.byClass("lockb");
  assert.equal(b1.length, 1, "B1: one closed tab");
  assert.equal(b1[0].disabled, true, "it does not open");
  assert.equal(b1[0].getAttribute("aria-label"), "Уровень B1 в разработке");
  tiles()[0].click();
  assert.equal(s.selected.prep, 2, "the A2 block is chosen");
  assert.ok(has("Блок A2 · 1 (1–9)"), "its heading");
  const prev = app.buttons().find((b) => b.className === "bstep");
  assert.equal(prev.getAttribute("aria-label"), "Предыдущий: блок A1 · 2 (11–21)");
  prev.click();
  assert.equal(s.selected.prep, 1, "a step back goes to the A1 block before it");
  assert.equal(tabs()[0].getAttribute("aria-pressed"), "true", "and its level is shown");
  const next = app.buttons().filter((b) => b.className === "bstep");
  next[0].click();
  assert.equal(s.selected.prep, 0);
  assert.equal(
    app.buttons().filter((b) => b.className === "bstep")[0].disabled,
    true,
    "nothing before the first",
  );
  assert.ok(
    app.buttons().some((b) => b.title === "Назад: Учить"),
    "back to home",
  );

  app.button("Прогон 1").click();
  const v = s.round.list[0];
  assert.equal(v.sec, "prep");
  assert.ok(has("Предлоги"), "where you are, in the round header");
  assert.equal(app.byClass("star").length, 1, "a star by the word");
  app.byClass("star")[0].click();
  assert.deepEqual([...s.favSet("prep")], [v.n], "starred in the prepositions list");
  assert.deepEqual([...s.favSet()], [], "the verbs list is untouched");
  assert.equal(s.favItems("prep")[0], v, "a favourites round takes it");
  app.button("Показать ответ").click();
  assert.ok(has(v.de) && has(v.ex), "the word and its case");
  assert.match(v.ex, /Akkusativ|Dativ|Genitiv/);

  s.start("prep", [s.ITEMS.prep.find((x) => x.de === "statt")], "type", null, "err");
  s.answer("anstatt");
  assert.equal(s.round.result.ok, true, "anstatt is accepted for statt");
});

test("nouns: two topics; the article is required, the plural may be typed without die", async () => {
  const app = await loadApp();
  const s = app.scope;
  const has = (t) => app.text().includes(t);
  app.button("Существительные").click();
  assert.equal(s.tab, "noun", "straight to the first topic");
  assert.ok(has("С артиклем") && has("Множественное число"));
  app.button("Множественное число").click();
  assert.equal(s.tab, "plur", "the tabs switch the topic");
  app.button("С артиклем").click();
  assert.equal(s.tab, "noun");
  assert.ok(app.buttons().some((b) => b.title === "Назад: Учить"));

  const tisch = s.ITEMS.noun.find((x) => x.word === "Tisch");
  s.start("noun", [tisch, tisch], "type", null, "err");
  s.answer("Tisch");
  assert.equal(s.round.result, null, "without an article: asked again, not counted");
  s.answer("die Tisch");
  assert.equal(s.round.result.ok, false, "wrong article");
  s.next();
  s.answer("der tisch");
  assert.equal(s.round.result.ok, true);

  const opts = s.options(tisch).map((o) => o.de);
  assert.ok(opts.includes("die Tisch") && opts.includes("das Tisch"), "the other two articles are offered");

  const pl = s.ITEMS.plur.find((x) => x.word === "Apfel");
  s.start("plur", [pl, pl], "type", null, "err");
  s.answer("Äpfel");
  assert.equal(s.round.result.ok, true, "die may be left out");
  s.next();
  s.answer("die Apfel");
  assert.equal(s.round.result.ok, false);
  assert.equal(s.favWords("plur").length, 0);
});

test("adjectives: words and comparison; favourites shared by both topics", async () => {
  const app = await loadApp();
  const s = app.scope;
  const has = (t) => app.text().includes(t);

  app.button("Прилагательные").click();
  assert.equal(s.tab, "adj");
  assert.ok(has("Слова") && has("Сравнение"));
  app.button("Сравнение").click();
  assert.equal(s.tab, "comp");

  const gross = s.ITEMS.comp.find((x) => x.word === "groß");
  assert.equal(gross.de, "größer");
  assert.match(gross.ex, /am größten/);
  const opts = s.options(gross).map((o) => o.de);
  assert.ok(opts.includes("größer") && opts.includes("großer"), "the -er without umlaut is offered");

  s.start("comp", [gross], "type", null, "err");
  s.answer("groesser");
  assert.equal(s.round.result.ok, true, "oe for ö");

  const nass = s.ITEMS.comp.find((x) => x.word === "nass");
  s.start("comp", [nass], "type", null, "err");
  s.answer("nässer");
  assert.equal(s.round.result.ok, true, "both comparatives of nass");

  s.toggleFav(gross.n, "comp");
  assert.deepEqual(
    s.favWords("adj").map((v) => v.de),
    ["groß"],
    "starred in comparison, seen in words",
  );
  assert.equal(s.ITEMS.adj.find((x) => x.de === "rot").ex, "", "colours: no comparison line");
});

test("no umlaut inside eu: neu and teuer get plausible wrong comparatives", async () => {
  const { scope: s } = await loadApp();
  for (const w of ["neu", "teuer"]) {
    const v = s.ITEMS.comp.find((x) => x.word === w);
    for (let i = 0; i < 10; i++)
      assert.ok(!s.options(v).some((o) => o.de.includes("eü")), w + ": " + s.options(v).map((o) => o.de));
  }
  assert.equal(s.umlaut("Haus"), "Häus");
  assert.equal(s.umlaut("neu"), "neu");
});

test("question words: open from Местоимения; synonyms and other forms are accepted", async () => {
  const app = await loadApp();
  const s = app.scope;
  const has = (t) => app.text().includes(t);

  assert.ok(has("20 слов"), "the home card counts the open topic");
  app.button("Местоимения").click();
  assert.equal(s.tab, "wfrag", "straight to the open topic");
  assert.equal(app.button("Вопросительные слова").className, "ttab on");
  assert.ok(app.buttons().some((b) => b.title === "Назад: Учить"));

  const q = (de) => s.ITEMS.wfrag.find((x) => x.de === de);
  s.start("wfrag", [q("warum"), q("welcher"), q("wie viel")], "type", null, "err");
  s.answer("Wieso");
  assert.equal(s.round.result.ok, true, "wieso for warum");
  s.next();
  s.answer("welche");
  assert.equal(s.round.result.ok, true, "welche for welcher");
  s.next();
  s.answer("wie  viel");
  assert.equal(s.round.result.ok, true, "extra spaces do not matter");
  assert.match(q("wem").ex, /Dativ/);
});

test("the modes of the block are one card, found by the page to scroll to it", async () => {
  const app = await loadApp();
  app.scope.go("inf");
  assert.equal(app.byClass("card lst modes").length, 1);
});

test("the level of the word is always on its card", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  assert.deepEqual(
    app.byClass("lvl").map((x) => x.textContent),
    [s.round.list[0].level],
  );
});

test("the level and the star sit in the corner of the word card", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  const card = app.byClass("qrow wcard")[0];
  assert.ok(card, "the word has a card of its own");
  const corner = app.byClass("corner")[0];
  assert.deepEqual(
    corner.kids.map((c) => c.className),
    ["lvl", "star"],
    "the level and the star, in the corner",
  );
  assert.ok(app.byClass("qrow wcard")[0].kids.includes(corner), "the corner is inside the card");
});

test("the levels of every open topic: its own up to B2, or a lock for the one coming next", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  for (const sec of Object.keys(s.SECS).filter((k) => !s.LOCKED[k])) {
    s.go(sec);
    const has = (l) => s.blocksOf(sec).some((b) => b.level === l);
    // a topic open for some levels: the first one not open is coming (Perfekt: B2); the others: B1
    const soon = s.OPEN_LEVELS[sec] ? s.LEVELS.find((l) => !s.OPEN_LEVELS[sec].includes(l)) : "B1";
    const tabs = app.byClass("segc lvseg")[0].kids;
    const locks = app.byClass("lockb");
    assert.equal(locks.length, has(soon) ? 0 : 1, sec + ": a closed tab for " + soon);
    if (!has(soon)) assert.equal(locks[0].getAttribute("aria-label"), "Уровень " + soon + " в разработке");
    const last = has("B2") ? "B2" : has(soon) ? "B1" : soon;
    assert.ok(JSON.stringify(tabs.at(-1).kids.map((k) => k._t)).includes(last), sec + ": the last level tab");
  }
  // the verbs have their B1 and B2 words now, B2 after B1
  const lv = [...new Set(s.blocksOf("inf").map((b) => b.level))];
  assert.deepEqual(lv, ["A1", "A2", "B1", "B2"]);
});

test("visits: each screen has its own path", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("home");
  assert.deepEqual(s.screenOf(), { path: "/", title: "Главная" });
  s.go("stats");
  assert.equal(s.screenOf().path, "/stats");
  s.go("set");
  assert.equal(s.screenOf().path, "/settings");
  s.go("inf");
  assert.equal(s.screenOf().path, "/topic/inf");
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  assert.deepEqual(s.screenOf(), { path: "/round/inf/choice", title: "Глаголы · Инфинитив · Выбор" });
  s.round.i = s.round.list.length;
  assert.equal(s.screenOf().path, "/done/inf/choice");
});

// the page as it is on the site, with a stand-in for <head> that records the scripts added to it
function onSite(app) {
  const added = [];
  globalThis.window.location = {
    protocol: "https:",
    origin: "https://example.github.io",
    pathname: "/wortzack/",
    hostname: "example.github.io",
  };
  globalThis.document.head = { appendChild: (e) => added.push(e) };
  app.scope.gaOn = true;
  return added;
}
const walkText = (node) => [node._t, ...(node.kids || []).map(walkText)].join(" ");

test("statistics: nothing from Google and no question off the site", async () => {
  const app = await loadApp();
  const s = app.scope;
  assert.equal(s.gaOn, false, "tests are not the site; GA_ID empty too");
  s.go("home");
  assert.ok(app.ids.consent.hidden);
  assert.equal(globalThis.window.dataLayer, undefined);
  s.go("set");
  assert.ok(!app.text().includes("Статистика посещений"), "no switch in the settings");
});

test("statistics: asked once with two equal buttons; nothing loads before Разрешить", async () => {
  const app = await loadApp();
  const s = app.scope;
  const added = onSite(app);
  s.go("home");
  const box = app.ids.consent;
  assert.equal(box.hidden, false, "the question is shown");
  assert.match(walkText(box), /Google Analytics/);
  const btns = box.kids.find((k) => k.className === "acts").kids;
  assert.deepEqual(
    btns.map((b) => b.textContent),
    ["Не надо", "Разрешить"],
  );
  assert.equal(btns[0].className, btns[1].className, "the same look");
  assert.equal(added.length, 0, "no script yet");
  assert.equal(globalThis.window.dataLayer, undefined, "no gtag yet");

  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  assert.equal(box.hidden, true, "not over the answers of a round");
  s.round = null;
  s.go("home");

  btns[1].click();
  assert.equal(app.storage.getItem("wortzack.stats"), "1");
  assert.equal(box.hidden, true, "asked once");
  assert.equal(added.length, 1);
  assert.match(added[0].src, /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=/);
  const calls = globalThis.window.dataLayer.map((a) => [...a]);
  const def = calls.find((c) => c[0] === "consent" && c[1] === "default")[2];
  assert.equal(def.ad_storage, "denied", "nothing for ads");
  const cfg = calls.find((c) => c[0] === "config")[2];
  assert.equal(cfg.allow_google_signals, false);
  assert.equal(cfg.send_page_view, false, "screens are sent by the app");
  const views = calls.filter((c) => c[0] === "event" && c[1] === "page_view");
  assert.deepEqual(views.at(-1)[2], {
    page_location: "https://example.github.io/wortzack/",
    page_title: "Главная",
  });

  s.go("inf");
  const last = globalThis.window.dataLayer
    .map((a) => [...a])
    .filter((c) => c[1] === "page_view")
    .at(-1)[2];
  assert.equal(last.page_location, "https://example.github.io/wortzack/topic/inf");
});

test("analytics: a site at the root of its domain reports its screens by their full address", async () => {
  const app = await loadApp();
  const s = app.scope;
  onSite(app);
  globalThis.window.location = {
    protocol: "https:",
    origin: "https://wortzack.github.io",
    pathname: "/",
    hostname: "wortzack.github.io",
  };
  s.go("home");
  app.ids.consent.kids.find((k) => k.className === "acts").kids[1].click();
  const views = () =>
    globalThis.window.dataLayer.map((a) => [...a]).filter((c) => c[0] === "event" && c[1] === "page_view");
  assert.equal(views().at(-1)[2].page_location, "https://wortzack.github.io/");
  s.go("inf");
  assert.equal(views().at(-1)[2].page_location, "https://wortzack.github.io/topic/inf");
});

test("statistics: Не надо is remembered; the switch in the settings turns it on and off", async () => {
  const app = await loadApp();
  const s = app.scope;
  const added = onSite(app);
  s.go("home");
  app.ids.consent.kids.find((k) => k.className === "acts").kids[0].click();
  assert.equal(app.storage.getItem("wortzack.stats"), "0");
  assert.equal(app.ids.consent.hidden, true);
  assert.equal(added.length, 0, "refused: nothing loads");

  s.go("set");
  assert.ok(app.text().includes("Статистика посещений"));
  const sw = app.nodes().find((e) => e.id === "gastats");
  assert.equal(sw.checked, false);
  sw.checked = true;
  sw.onchange();
  assert.equal(app.storage.getItem("wortzack.stats"), "1");
  assert.equal(added.length, 1, "loaded after turning it on");

  // biome-ignore lint/suspicious/noDocumentCookie: the test page is a stand-in, not a browser
  globalThis.document.cookie = "";
  const sw2 = app.nodes().find((e) => e.id === "gastats");
  sw2.checked = false;
  sw2.onchange();
  assert.equal(app.storage.getItem("wortzack.stats"), "0");
  const upd = globalThis.window.dataLayer
    .map((a) => [...a])
    .find((c) => c[0] === "consent" && c[1] === "update");
  assert.deepEqual(upd[2], { analytics_storage: "denied" });
  const n = globalThis.window.dataLayer.length;
  s.go("home");
  assert.equal(globalThis.window.dataLayer.length, n, "no more page views");
});

test("the settings link the word lists the words come from: the official ones, the frequency list for B2", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("set");
  assert.ok(app.text().includes("Источники слов"));
  const hrefs = app
    .nodes()
    .filter((e) => e.tag === "a")
    .map((a) => a.href);
  for (const [name, href] of s.SOURCES) {
    if (name.startsWith("B2")) assert.match(href, /^https:\/\/www\.ids-mannheim\.de\//);
    else assert.match(href, /^https:\/\/www\.goethe\.de\/.+\.pdf$/);
    assert.ok(hrefs.includes(href), href);
  }
  assert.ok(app.text().includes("Официального списка B2 нет"), "B2 says where it comes from");
});

test("statistics has a back arrow to where it was opened, and the button closes it too", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.go("stats");
  const back = app.buttons().find((b) => b.title === "Назад: блоки");
  assert.ok(back, "an arrow back to the blocks");
  back.click();
  assert.equal(s.tab, "inf");
  s.go("stats");
  app.ids["tab-stats"].onclick();
  assert.equal(s.tab, "inf", "the statistics button again returns");
  // settings over statistics: both arrows lead back to the blocks, not to each other
  s.go("stats");
  s.go("set");
  app
    .buttons()
    .find((b) => b.title === "Назад: блоки")
    .click();
  assert.equal(s.tab, "inf");
});

test("home: the part of speech shows how many words are learned, and the share in percent", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  s.go("home");
  assert.ok(app.text().includes("ещё не начато"), "nothing learned yet: said, no empty bar");
  assert.equal(app.byClass("pb").length, 0, "no empty progress bars");
  assert.ok(
    app.text().includes("Выучено — верный ответ в режиме «Написание» без подсказки."),
    "what learned means",
  );
  // three right typed answers in a row make a word learned
  const word = s.ITEMS.inf[0];
  for (let i = 0; i < 3; i++) {
    s.start("inf", [word], "type", 0);
    s.answer(word.de);
    s.round = null;
  }
  s.go("home");
  assert.ok(app.text().includes("выучено 1 (0,1%)"), "tenths of a percent, a comma");
  assert.equal(s.pct(0), "0%");
  assert.equal(s.pct(0.5), "50%");
  assert.equal(s.pct(35 / 275), "12,7%");
});

test("choice: the transcription comes with the answer, in the verdict; no translation repeated there", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  const word = s.round.list[s.round.i];
  assert.ok(word.ipa, "the first word has a transcription");
  assert.equal(app.byClass("ipa").length, 0, "nothing under the Russian word");
  app.firstOption().click();
  assert.equal(app.byClass("ipa").length, 0, "nor after the answer");
  const line = app.byClass("vline")[0];
  const text = (n) => n._t + n.kids.map(text).join("");
  assert.ok(text(line).includes("[" + word.ipa + "]"), "the sound in the verdict");
  assert.ok(text(line).includes(word.show), "with the right word");
  assert.ok(!text(line).includes(word.q.split("\n")[0]), "the translation is not repeated");
  assert.equal(
    text(line).startsWith("Правильно: "),
    !s.round.result.ok,
    "a wrong answer names the right one",
  );
});

test("typing: Проверить is a round arrow inside the field, no big button under it", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", [s.ITEMS.inf[0]], "type", null, "err");
  s.render();
  const go = app.byClass("go");
  assert.equal(go.length, 1, "one arrow");
  assert.equal(go[0].type, "submit");
  assert.equal(go[0].getAttribute("aria-label"), "Проверить");
  assert.ok(!app.buttons().some((b) => b.textContent === "Проверить"), "no big Проверить button");
  const inside = (box, node) => box === node || box.kids.some((k) => inside(k, node));
  const group = app.byClass("wgroup")[0];
  for (const t of ["Подсказка", "Не знаю"])
    assert.ok(inside(group, app.button(t)), t + ": a link under the word");
  app.button("Подсказка").click();
  const note = app.nodes().find((e) => e.id === "note");
  assert.equal(note?.className, "fb mid", "the hint is shown");
  assert.ok(inside(app.byClass("wgroup")[0], note), "under the links");
  s.answer(s.ITEMS.inf[0].de);
  s.render();
  assert.equal(app.byClass("go").length, 0, "after the answer: Дальше instead");
  assert.ok(
    !app.buttons().some((b) => b.textContent === "Пример предложения"),
    "no example, after the answer either",
  );
});

test("the dictionary: finds German and Russian, forms and words typed without umlauts; a word's page", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  const first = (q) => s.searchDict(q)[0];
  assert.equal(first("gehen").head, "gehen");
  assert.equal(first("geht").head, "gehen", "a form of the verb");
  assert.equal(first("gegangen").head, "gehen", "its participle");
  assert.equal(first("ging").head, "gehen", "its Präteritum");
  assert.equal(first("war").head, "sein");
  assert.equal(first("kam").head, "kommen", "kommen before ankommen");
  assert.equal(first("идти").head, "gehen", "Russian");
  assert.equal(first("Vater").head, "der Vater");
  assert.equal(first("der Vater").head, "der Vater", "with its article");
  assert.equal(first("vater").head, "der Vater");
  assert.equal(first("vater").pos, "noun");
  assert.equal(first("Väter").head, "der Vater", "the plural");
  assert.equal(first("schon").pos !== undefined, true);
  assert.ok(
    s.searchDict("schon").some((e) => e.head === "schön"),
    "umlauts may be left out",
  );
  assert.equal(first("freuen").head, "sich freuen", "without sich");
  assert.equal(first("mit").pos, "prep");
  assert.deepEqual(s.searchDict("  "), []);
  assert.deepEqual(s.searchDict("qqqq"), []);

  s.go("dict");
  assert.equal(s.tab, "dict");
  assert.ok(app.text().includes("Словарик"));
  const input = app.byClass("dq")[0];
  input.value = "gehen";
  input.oninput();
  app.button("gehen").click();
  for (const t of [
    "идти",
    "gehen – ging – ist gegangen",
    "Präsens",
    "ich gehe",
    "Präteritum",
    "du gingst",
    "er ist gegangen",
    "движение",
    "Ich gehe nach Hause.",
  ])
    assert.ok(app.text().includes(t), t);
  assert.ok(app.text().includes("Викисловарь"));
  // back: to the list, the query kept; then to where the dictionary was opened
  app.button("←").click();
  assert.equal(s.tab, "dict");
  assert.ok(app.text().includes("идти"), "the list again");
  app.button("←").click();
  assert.equal(s.tab, "home");
});
