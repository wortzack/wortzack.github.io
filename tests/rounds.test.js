"use strict";
// Playing rounds: modes, passes, answers checking, resuming an unfinished round.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cmp, loadApp, playRound } = require("./helpers/app.js");

const CORE = ["cards", "choice", "type"];

test("a full pass in each mode counts once (infinitive and persons)", async () => {
  const app = await loadApp();
  const s = app.scope;
  for (const sec of ["inf", "per"]) {
    s.go(sec);
    for (const mode of CORE) {
      s.start(sec, s.shuffle(s.blockItems(sec, 0, mode)), mode, 0);
      const size = s.round.list.length;
      assert.equal(size, sec === "per" ? 20 : 10);
      playRound(app, { typed: (item) => (sec === "per" ? "ich " : "") + item.de });
      assert.equal(s.round.results.length, size);
      assert.equal(s.passes(sec, 0, mode), 1, `${sec} ${mode}`);
      s.round = null;
    }
  }
});

test("persons: first pass asks ich and du", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("per");
  s.start("per", s.blockItems("per", 0, "type"), "type", 0);
  playRound(app);
  const persons = new Set(s.rounds[s.round.id].answers.map((a) => a.p));
  assert.deepEqual([...persons].sort(cmp), [0, 1]);
});

test("record without list still counts as a pass; one from before the levels does not", async () => {
  const { scope: s } = await loadApp();
  s.rounds.r_old = {
    section: "inf",
    mode: "choice",
    block: 0,
    lv: 2,
    at: 1,
    answers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ n, ok: true, m: "choice", t: 1 })),
  };
  assert.equal(s.passes("inf", 0, "choice"), 1);
  s.rounds.r_old.answers.length = 5;
  assert.equal(s.passes("inf", 0, "choice"), 0, "half a pass is not a pass");
  s.rounds.r_old.answers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ n, ok: true, m: "choice", t: 1 }));
  delete s.rounds.r_old.lv;
  assert.equal(s.passes("inf", 0, "choice"), 0, "blocks had other words before the levels");
});

test("typed answers in every block and section are accepted", async () => {
  const app = await loadApp();
  const s = app.scope;
  for (const sec of ["inf", "per", "perf", "prep", "noun", "plur", "adj", "comp", "wfrag"])
    for (let b = 0; b < s.nBlocks(sec); b++) {
      s.go(sec);
      s.start(sec, s.blockItems(sec, b, "type"), "type", b);
      playRound(app, {
        typed: (item) =>
          ["inf", "prep", "noun", "plur", "adj", "comp", "wfrag"].includes(sec)
            ? item.de
            : sec === "per"
              ? item.show
              : "er " + item.de,
      });
      const wrong = s.round.results.filter((r) => !r.ok).map((r) => r.v.q + " = " + r.v.de);
      assert.deepEqual(wrong, [], `${sec} block ${b}`);
      s.render();
      s.round = null;
      s.render();
    }
});

test("Perfekt: auxiliary is checked, southern sein is accepted", async () => {
  const { scope: s } = await loadApp();
  const perf = (d) => s.ITEMS.perf.find((x) => x.q === "Perfekt: " + d);
  s.go("perf");
  s.start("perf", [perf("stehen"), perf("gehen"), perf("gehen")], "type", 0);
  s.answer("ist gestanden");
  assert.equal(s.round.result.ok, true, "stehen with ist");
  s.next();
  s.answer("hat gegangen");
  assert.equal(s.round.result.ok, false, "gehen with hat");
  s.next();
  s.answer("Ist Gegangen");
  assert.equal(s.round.result.ok, true, "case does not matter");
});

test("umlaut may be typed as ae/oe/ue, but then it is marked as inexact", async () => {
  const { scope: s } = await loadApp();
  s.go("inf");
  const hoeren = s.ITEMS.inf.find((x) => x.de === "hören");
  s.start("inf", [hoeren, hoeren], "type", 0);
  s.answer("hoeren");
  assert.deepEqual([s.round.result.ok, s.round.result.exact], [true, false]);
  s.next();
  s.answer("hören");
  assert.deepEqual([s.round.result.ok, s.round.result.exact], [true, true]);
});

test("ß may be typed as ss", async () => {
  const { scope: s } = await loadApp();
  s.go("inf");
  const heissen = s.ITEMS.inf.find((x) => x.de === "heißen");
  s.start("inf", [heissen], "type", 0);
  s.answer("heissen");
  assert.deepEqual([s.round.result.ok, s.round.result.exact], [true, false]);
});

test("a word is learned after a typed answer without a hint", async () => {
  const { scope: s } = await loadApp();
  const word = s.ITEMS.inf[0];
  const status = () => s.state(s.stats("inf")[word.key]);
  assert.equal(status(), "new");
  s.go("inf");
  s.start("inf", [word, word, word, word, word], "type", 0);
  s.answer("falsch");
  s.next();
  assert.equal(status(), "bad");
  s.answer(word.de);
  s.next();
  assert.equal(status(), "good", "one right answer");
  s.round.hint = true;
  s.answer(word.de);
  s.next();
  assert.equal(status(), "mid", "an answer with a hint is not enough: not learned again");
  s.answer("falsch");
  s.next();
  assert.equal(status(), "bad", "a wrong one: not learned");
});

test("a close synonym is not graded, the user may try again", async () => {
  const { scope: s } = await loadApp();
  s.go("inf");
  const open = s.ITEMS.inf.find((x) => x.de === "aufmachen");
  s.start("inf", [open], "type", 0);
  s.answer("öffnen");
  assert.equal(s.round.result, null);
  assert.equal(s.$("note").className, "fb mid");
});

for (const [sec, mode] of [
  ["inf", "type"],
  ["per", "choice"],
  ["perf", "cards"],
]) {
  test(`unfinished ${sec}/${mode} round is shown and can be resumed`, async () => {
    const app = await loadApp();
    const s = app.scope;
    s.go(sec);
    s.start(sec, s.shuffle(s.blockItems(sec, 0, mode)), mode, 0);
    const id = s.round.id;
    const keys = s.round.list.map((v) => v.key);
    playRound(app, { limit: 4 });
    s.round = null;
    s.render();
    assert.ok(app.text().includes(`Не закончен: 4 из ${keys.length}`));
    assert.match(
      JSON.stringify(app.nodes().map((e) => e.attrs.style)),
      /--fill: [1-9]\d*%/,
      "block shows progress",
    );
    assert.equal(JSON.parse(JSON.stringify(s.rounds[id])).list.length, keys.length, "question list saved");

    app.button("Продолжить").click();
    assert.equal(s.round.id, id);
    assert.equal(s.round.i, 4);
    assert.equal(s.round.results.length, 4);
    assert.deepEqual(
      s.round.list.map((v) => v.key),
      keys,
      "same order",
    );

    playRound(app);
    assert.equal(s.rounds[id].answers.length, keys.length, "no duplicate answers");
    assert.equal(s.passes(sec, 0, mode), 1);
    s.round = null;
    s.render();
    assert.ok(!app.text().includes("Не закончен"));
  });
}

test("starting a block again abandons its unfinished round", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  app.firstOption().click();
  const old = s.round.id;
  s.round = null;
  s.render();
  app.button("Заново").click();
  assert.equal(s.rounds[old].abandoned, true);
  s.round = null;
  s.render();
  assert.ok(!app.text().includes("Не закончен"));
});

test("mistakes from all blocks can be repeated", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "type"), "type", 0);
  playRound(app, { typed: () => "falsch" });
  s.round = null;
  s.render();
  assert.equal(s.badItems("inf").length, 10);
  assert.ok(app.text().includes("10 слов"));
  app.button("Повторить").click();
  assert.equal(s.round.kind, "err");
  assert.equal(s.round.list.length, 10);
});

test("words added to A1 move the A2 block numbers; an earlier pass stays with its words", async () => {
  const before = await loadApp();
  const b0 = before.scope.blocksOf("inf").findIndex((x) => x.level === "A2");
  const words = before.scope.blocksOf("inf")[b0].words.map((v) => v.n);
  const pass = {
    section: "inf",
    mode: "choice",
    block: b0,
    kind: "block",
    lv: 2,
    size: words.length,
    list: words,
    at: 1,
    answers: words.map((n) => ({ n, ok: true, m: "choice", t: 1 })),
  };
  // 20 more A1 verbs at the end of the list: two more A1 blocks before the first A2 one
  const more = (file, data) =>
    file.endsWith("verbs.json") // the words and their translations grow together
      ? [...data, ...data.slice(0, 20).map((v, i) => ({ ...v, de: v.de + "x" + i, level: "A1" }))]
      : data;
  const after = await loadApp({ serve: more });
  const s = after.scope;
  const b1 = s.blocksOf("inf").findIndex((x) => x.level === "A2");
  assert.ok(b1 > b0, "the first A2 block has a higher number now");
  s.rounds.r_old = pass;
  assert.equal(s.passes("inf", b1, "choice"), 1, "the pass counts for the block with its words");
  assert.equal(s.passes("inf", b0, "choice"), 0, "and not for the block that has its old number");
  // the last A1 block got new words: a pass of its old words no longer makes a block
  const lastA1 = before.scope.blocksOf("inf")[b0 - 1].words.map((v) => v.n);
  s.rounds.r_tail = {
    ...pass,
    block: b0 - 1,
    list: lastA1,
    answers: lastA1.map((n) => ({ n, ok: true, t: 1 })),
  };
  assert.equal(s.roundBlock(s.rounds.r_tail), -1);
  // new passes are saved with today's numbering
  s.go("inf");
  s.start("inf", s.blockItems("inf", b1, "choice"), "choice", b1);
  s.answer(s.round.list[0].de);
  assert.equal(s.rounds[s.round.id].lv, s.BLOCK_V);
  assert.equal(s.rounds[s.round.id].block, b1);
});

test("B1 became a level of its own: a pass saved with the numbering before it stays with its words", async () => {
  const { scope: s } = await loadApp();
  const list = s.blocksOf("inf");
  const b = list.findIndex((x) => x.level === "B1");
  assert.ok(b > 0, "the verbs have B1 blocks");
  const words = list[b].words.map((v) => v.n);
  s.rounds.r_v3 = {
    section: "inf",
    mode: "choice",
    block: b - 1,
    kind: "block",
    lv: 3,
    size: words.length,
    list: words,
    at: 1,
    answers: words.map((n) => ({ n, ok: true, m: "choice", t: 1 })),
  };
  assert.equal(s.roundBlock(s.rounds.r_v3), b);
  assert.equal(s.passes("inf", b, "choice"), 1);
  assert.equal(s.passes("inf", b - 1, "choice"), 0);
  assert.equal(s.BLOCK_V, 4);
});

test("recog: the German word asks, four Russian meanings answer, none of them shares a word with the right one", async () => {
  const { scope: s } = await loadApp();
  const words = (ru) =>
    ru
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .split(/[^а-яё-]+/)
      .filter((w) => w.length > 2 && !/-то$|^себ|^для$|^при$/.test(w));
  for (const sec of ["inf", "wfrag"])
    for (const v of s.ITEMS[sec]) {
      const o = s.recogOptions(v);
      assert.equal(o.length, 4, v.de);
      assert.equal(o.filter((x) => x.key === v.key).length, 1, v.de + ": one right answer");
      assert.equal(new Set(o.map((x) => x.label)).size, 4, v.de + ": four different meanings");
      const mine = new Set(words(v.mean));
      for (const x of o.filter((y) => y.key !== v.key)) {
        assert.ok(
          !words(s.ITEMS[sec].find((w) => w.key === x.key).mean).some((w) => mine.has(w)),
          v.de + " / " + x.de,
        );
        assert.ok(!v.alt.includes(x.de), v.de + ": not a synonym");
      }
    }
  // the same meaning never stands twice: bekommen is not asked with erhalten
  const bekommen = s.ITEMS.inf.find((v) => v.de === "bekommen");
  for (let i = 0; i < 50; i++) assert.ok(!s.recogOptions(bekommen).some((x) => x.de === "erhalten"));
  assert.equal(s.firstMeaning("мочь, уметь"), "мочь");
  assert.equal(s.firstMeaning("быть должным (необходимость)"), "быть должным (необходимость)");
  // the others are of its own level, while it has enough of them
  const a1 = s.ITEMS.inf.find((v) => v.level === "A1");
  for (let i = 0; i < 20; i++)
    assert.ok(s.recogOptions(a1).every((x) => s.ITEMS.inf.find((w) => w.key === x.key).level === "A1"));
});

test("recog: first in the block of a translation topic, counted, but not needed for the block", async () => {
  const app = await loadApp();
  const s = app.scope;
  assert.deepEqual(s.modesOf("inf"), ["recog", "audio", "cards", "choice", "type"]);
  for (const sec of ["per", "perf", "prep", "plur", "comp"]) {
    assert.ok(!s.modesOf(sec).includes("recog"), sec);
    assert.ok(!s.modesOf(sec).includes("audio"), sec + ": the audio cards are for the verbs");
  }
  s.go("inf");
  const stages = app.byClass("stage");
  assert.equal(stages.length, 5);
  assert.ok(app.text().includes("1. Узнавание") && app.text().includes("5. Написание"));
  s.go("perf");
  assert.equal(app.byClass("stage").length, 3, "Perfekt has no recog");
  // a pass of recog: the options are the Russian meanings, the word is German
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "recog"), "recog", 0);
  const v = s.round.list[0];
  assert.ok(app.text().includes(v.de));
  const opts = app.nodes().find((e) => /^opts\b/.test(e.className)).kids;
  const right = s.round.options.findIndex((o) => o.key === v.key);
  assert.ok(opts[right].textContent.startsWith(s.firstMeaning(v.mean).replace(/\s*\(.*$/, "")));
  assert.ok(!opts.some((b) => b.textContent === v.de), "no German options");
  opts[right].click();
  assert.equal(s.round.result.ok, true);
  app.button("Дальше").click();
  playRound(app);
  assert.equal(s.passes("inf", 0, "recog"), 1, "the pass counts");
  assert.equal(s.total("inf", 0), 0, "but not for the block");
  assert.equal(s.nextMode("inf", 0), "cards", "the next step is still the cards");
  // right answers in recog do not make a word learned: only typing does
  const st = s.stats("inf");
  assert.equal(s.state(st[v.key]), "mid");
});

test("audio cards: heard, not seen; Знаю or Не знаю; nothing is kept", async () => {
  const app = await loadApp();
  const s = app.scope;
  // what is played: the recordings, as blob URLs of what was fetched
  const played = [];
  const saved = { fetch: globalThis.fetch, url: URL.createObjectURL };
  globalThis.fetch = async (url) => ({ ok: true, status: 200, blob: async () => ({ tag: String(url) }) });
  URL.createObjectURL = (b) => "blob:" + b.tag;
  globalThis.Audio = function () {
    this.pause = () => {};
    this.play = async () => played.push(this.src);
  };
  // a wait lets the sound come; it also lets the timers of the tests before this one fire ("Сразу дальше"),
  // which draw their own app into the shared page: this app draws itself again after it
  const settle = async () => {
    await new Promise((r) => setTimeout(r, 20));
    s.render();
  };
  const file = (v, slow) => "blob:audio/" + (slow ? "slow/" : "") + s.audioName(v.de) + ".mp3";
  try {
    s.go("inf");
    assert.ok(app.text().includes("2. Аудиокарточки"));
    const kept = JSON.stringify(s.rounds);
    const stats = JSON.stringify(s.stats("inf"));
    app.button("Начать").click();
    assert.equal(s.round.mode, "audio");
    const list = s.round.list;
    // before the first word: one big "Слушать", so that iOS lets the sound play; nothing is said yet
    await settle();
    assert.equal(played.filter(Boolean).length, 0, "nothing played");
    assert.ok(!app.text().includes(list[0].de), "the word is not on the screen");
    assert.ok(!app.text().includes(list[0].q.split(/[,;\n]/)[0]), "nor its meaning");
    assert.equal(app.byClass("ru anum")[0].textContent, "1", "only its number");
    app.button("Слушать").click();
    await settle();
    assert.deepEqual(played.filter(Boolean), [file(list[0])], "the word is said");
    assert.ok(!app.text().includes(list[0].de), "still not on the screen");
    // the speaker: a tap repeats it, the second tap slow; both play at once, inside the tap (iOS)
    const sp = app.byClass("cspeak")[0];
    sp.click();
    assert.equal(played.at(-1), file(list[0]), "first tap: again, at once");
    sp.click();
    assert.equal(played.at(-1), file(list[0], true), "second tap: slow, at once");
    app.button("Знаю").click();
    assert.ok(app.text().includes(list[0].show), "then the word");
    assert.ok(app.text().includes("[" + list[0].ipa + "]"), "its sound");
    assert.ok(app.byClass("amean")[0].textContent.length > 1, "and its meaning");
    // "Сразу дальше" is on by default, but this round waits for "Дальше" in the test: the timer is not run
    app.button("Дальше").click();
    await settle();
    assert.equal(played.at(-1), file(list[1]), "the next word is said by itself");
    assert.equal(app.byClass("ru anum")[0].textContent, "2");
    app.button("Не знаю").click();
    assert.ok(app.text().includes(list[1].show));
    app.button("Дальше").click();
    while (s.round.i < list.length) {
      app.button("Знаю").click();
      app.button("Дальше").click();
    }
    assert.equal(JSON.stringify(s.rounds), kept, "no round is kept");
    assert.equal(JSON.stringify(s.stats("inf")), stats, "no answer counts");
    assert.equal(s.passes("inf", 0, "audio"), 0);
    assert.ok(app.button("Ещё раз"), "the summary offers it again");
    assert.ok(app.button("Повторить 1 слово"), "and the unknown word");
    // a new round of it starts with the word said: the sound is already allowed
    app.button("Ещё раз").click();
    await settle();
    assert.equal(played.at(-1), file(s.round.list[0]));
    assert.ok(app.button("Знаю"));
  } finally {
    globalThis.fetch = saved.fetch;
    URL.createObjectURL = saved.url;
    delete globalThis.Audio;
  }
});

test("audio cards: a B2 word is read by the device's voice, no recording is asked for", async () => {
  const app = await loadApp();
  const s = app.scope;
  const fetched = [],
    spoken = [];
  const saved = globalThis.fetch;
  globalThis.fetch = (url) => {
    fetched.push(String(url));
    return new Promise(() => {});
  };
  globalThis.window.speechSynthesis = { getVoices: () => [], cancel: () => {}, speak: (u) => spoken.push(u) };
  globalThis.SpeechSynthesisUtterance = function (text) {
    this.text = text;
  };
  try {
    const v = s.ITEMS.inf.find((x) => x.level === "B2");
    s.sayAudio(v);
    assert.deepEqual(
      spoken.map((u) => u.text),
      [v.de],
    );
    assert.equal(fetched.length, 0);
    s.sayAudio(v, true);
    assert.equal(spoken[1].rate, 0.6, "the second tap: slow");
  } finally {
    globalThis.fetch = saved;
    delete globalThis.window.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
  }
});

test("cards: with the answer a Пример link opens the example sentence; the next word starts closed", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  const words = s
    .blockItems("inf", 0, "cards")
    .filter((v) => v.sde)
    .slice(0, 2);
  s.start("inf", words, "cards", 0);
  const link = () => app.buttons().find((b) => /^(Пример|Скрыть пример)$/.test(b.textContent));
  assert.equal(link(), undefined, "not before the answer");
  app.button("Показать ответ").click();
  assert.equal(link().textContent, "Пример", "with the answer");
  assert.ok(!app.text().includes(words[0].sde), "closed at first");
  link().click();
  assert.ok(
    app.text().includes(words[0].sde) && app.text().includes(words[0].smean),
    "the sentence and its translation",
  );
  assert.equal(link().textContent, "Скрыть пример");
  assert.equal(link().getAttribute("aria-expanded"), "true");
  link().click();
  assert.ok(!app.text().includes(words[0].sde), "closed again");
  link().click();
  app.button("Знал").click();
  app.button("Показать ответ").click();
  assert.equal(link().textContent, "Пример", "the next word: closed");
  assert.ok(!app.text().includes(words[1].sde));
});

test("Perfekt: open up to B1; B2 is coming, a starred B2 verb is not asked there", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  assert.equal(s.LOCKED.perf, undefined, "open");
  s.go("perf");
  const tabs = app.byClass("segc lvseg")[0].kids;
  assert.deepEqual(
    tabs.map((x) => x.kids[0]._t),
    ["A1", "A2", "B1", "B2"],
  );
  assert.equal(app.byClass("lockb")[0].getAttribute("aria-label"), "Уровень B2 в разработке");
  assert.ok(s.blocksOf("perf").every((b) => ["A1", "A2", "B1"].includes(b.level)));
  assert.ok(s.blocksOf("perf").some((b) => b.level === "B1"));
  assert.deepEqual(s.modesOf("perf"), ["cards", "choice", "type"]);
  const b1 = s.VERBS.find((v) => v.level === "B2");
  const a1 = s.VERBS.find((v) => v.level === "A1");
  s.toggleFav(b1.n);
  s.toggleFav(a1.n);
  assert.deepEqual(
    s.favList("perf").map((v) => v.de),
    [s.BYKEY.perf[a1.n].de],
  );
  // a pass: the answer is the auxiliary and the participle
  s.start("perf", s.blockItems("perf", 0, "type"), "type", 0);
  const first = s.round.list[0];
  s.answer("er " + first.de);
  assert.equal(s.round.result.ok, true, "the pronoun may be typed too");
});

test("modal verbs: the form for the gap of a sentence; choice offers other persons and other verbs", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  assert.equal(s.ITEMS.modal.length, 42, "7 verbs × 6 persons");
  const pairs = new Set(s.ITEMS.modal.map((x) => x.word + x.p));
  assert.equal(pairs.size, 42, "each verb in each person once");
  for (const x of s.ITEMS.modal) {
    assert.equal(x.de, s.CONJ[x.word][x.p], x.q + ": the form of the data");
    assert.equal((x.q.match(/___/g) || []).length, 1, x.q + ": one gap");
    assert.equal(x.show.toLowerCase(), x.q.replace("___", x.de).toLowerCase());
  }
  // every block has several verbs
  for (const b of s.blocksOf("modal")) assert.ok(new Set(b.words.map((w) => w.word)).size >= 5);
  s.go("modal");
  assert.deepEqual(s.modesOf("modal"), ["cards", "choice", "type"]);
  const v = s.ITEMS.modal.find((x) => x.q === "Ich ___ heute lange arbeiten.");
  s.start("modal", [v], "choice", 0);
  assert.ok(app.text().includes("Ich ___ heute lange arbeiten."));
  assert.ok(app.text().includes("müssen · Мне сегодня надо долго работать."));
  const opts = s.round.options.map((o) => o.de);
  assert.equal(new Set(opts).size, 4, opts.join(", "));
  assert.ok(opts.includes("muss"));
  assert.ok(
    opts.some((o) => ["musst", "müssen", "müsst"].includes(o)),
    "another person: " + opts,
  );
  assert.ok(
    opts.some((o) => ["kann", "will", "soll", "darf", "mag", "möchte"].includes(o)),
    "another verb",
  );
  // typing: capital letters do not matter; the whole sentence comes with the answer
  const k = s.ITEMS.modal.find((x) => x.q === "___ du mir helfen?");
  s.start("modal", [k], "type", 0);
  s.answer("Kannst");
  assert.equal(s.round.result.ok, true);
  assert.ok(app.text().includes("Kannst du mir helfen?"));
  // a star here is not a star on the verb
  s.toggleFav(k.n, "modal");
  assert.ok(!s.favSet("inf").has(k.n), "the favourites of the modal sentences are their own");
});

test("Präteritum: the er form of the verbs up to B1, the three forms with the answer, wrong options", async () => {
  const app = await loadApp({ unlock: false });
  const s = app.scope;
  const a12 = s.VERBS.filter((v) => ["A1", "A2", "B1"].includes(v.level)).length;
  assert.equal(s.ITEMS.prat.length, a12);
  assert.ok(s.blocksOf("prat").every((b) => ["A1", "A2", "B1"].includes(b.level)));
  assert.deepEqual(s.modesOf("prat"), ["cards", "choice", "type"]);
  const prat = (de) => s.ITEMS.prat.find((x) => x.q === "Präteritum: " + de);
  assert.equal(prat("gehen").de, "ging");
  assert.equal(prat("ankommen").de, "kam an");
  assert.ok(prat("gehen").ex.startsWith("gehen – ging – ist gegangen. Сильный"));
  assert.ok(prat("machen").ex.includes("Правильный"));
  assert.ok(prat("bringen").ex.includes("Неправильный"));
  // the options: right one and three typical mistakes, all different
  for (const [de, wrong] of [
    ["gehen", ["gehte", "gegangen", "geht"]],
    ["machen", ["machete", "gemacht", "macht"]],
    ["bringen", ["bringte", "gebracht", "bringt"]],
  ]) {
    const opts = s.options(prat(de)).map((o) => o.de);
    assert.deepEqual(new Set(opts), new Set([prat(de).de, ...wrong]), de);
  }
  // typing: with or without the pronoun
  s.go("prat");
  s.start("prat", [prat("gehen")], "type", 0);
  s.answer("er ging");
  assert.equal(s.round.result.ok, true);
  assert.ok(app.text().includes("gehen – ging – ist gegangen"));
  // the star is the verb's own: starred here, it is starred in the infinitive too
  s.toggleFav(prat("gehen").vn, "prat");
  assert.ok(s.favSet("inf").has(prat("gehen").vn));
});

test("umlaut keys: the letter goes in as the finger touches the key, once; Enter on the key types it too", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("noun");
  s.start("noun", s.blockItems("noun", 0, "type"), "type", 0);
  const field = app.within(app.view, "input")[0];
  field.value = "M";
  const key = (c) => app.button(c);
  let prevented = 0;
  key("ü").onpointerdown({ preventDefault: () => prevented++ });
  assert.equal(field.value, "Mü", "on the touch, not on the click");
  assert.equal(prevented, 1, "the field keeps the focus: the keyboard stays up");
  key("ü").onclick({ detail: 1 });
  assert.equal(field.value, "Mü", "the click after the touch types nothing more");
  key("ß").onclick({ detail: 0 });
  assert.equal(field.value, "Müß", "a click from the keyboard or a screen reader types the letter");
});
