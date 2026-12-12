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

test("a word is learned after 3 typed answers in a row without a hint", async () => {
  const { scope: s } = await loadApp();
  const word = s.ITEMS.inf[0];
  const status = () => s.state(s.stats("inf")[word.key]);
  assert.equal(status(), "new");
  s.go("inf");
  s.start("inf", [word, word, word, word, word], "type", 0);
  s.answer("falsch");
  s.next();
  assert.equal(status(), "bad");
  for (let i = 1; i <= 3; i++) {
    s.answer(word.de);
    s.next();
    assert.equal(status(), i < 3 ? "mid" : "good", `after ${i} right answers`);
  }
  s.round.hint = true;
  s.answer(word.de);
  assert.equal(status(), "mid", "an answer with a hint resets the streak");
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
    file === "data/verbs.json"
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
