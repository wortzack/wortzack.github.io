"use strict";
// Passes of a block follow one another at once: there is no rest between them.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app.js");

const finishPass = (s, block, mode) => {
  s.start("inf", s.blockItems("inf", block, mode), mode, block);
  for (const v of s.round.list) s.save(v, true, "");
};

test("a finished pass does not lock its block: every mode can be started again at once", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  finishPass(s, 0, "cards");
  s.round = null;
  s.render();
  const buttons = app.buttons().filter((b) => /^(Прогон|Ещё раз) \d?/.test(b.textContent));
  assert.ok(buttons.length >= 3, "a button for every mode");
  assert.ok(
    buttons.every((b) => !b.disabled),
    "none of them waits",
  );
  assert.ok(!app.byClass("cooling").length);
  assert.ok(!app.text().includes("Через "));
});

test("the result screen offers the next pass of the same block", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  finishPass(s, 0, "cards");
  s.round.i = s.round.list.length;
  s.render();
  const next = app.button("Дальше:");
  assert.match(next.textContent, /^Дальше: Карточки · прогон 2$/, "the next pass of the same block, at once");
});

test("an unfinished round can be continued", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  finishPass(s, 2, "choice");
  s.start("inf", s.blockItems("inf", 2, "cards"), "cards", 2);
  s.save(s.round.list[0], true, "");
  s.round = null;
  s.selected.inf = 2;
  s.render();
  assert.equal(app.button("Продолжить").disabled, false);
});

test("the tick of a block: every word learned, not every pass done", async () => {
  const app = await loadApp();
  const s = app.scope;
  const pass = (mode, ok) => {
    s.start("inf", s.blockItems("inf", 0, mode), mode, 0);
    for (const v of s.round.list) s.save(v, ok, ok ? v.de : "x");
    s.round = null;
  };
  const tile = () => {
    s.go("inf");
    s.render();
    return app.byClass("blocks")[0].kids[0];
  };
  const ticked = (x) => x.kids.some((k) => k.tag === "small");
  for (const mode of ["cards", "choice", "type"]) for (let k = 0; k < 3; k++) pass(mode, mode !== "type");
  let t = tile();
  assert.equal(t.className, "done", "every pass done: the tile is filled");
  assert.ok(!ticked(t), "but the words were typed wrong: no tick");
  for (let k = 0; k < 3; k++) pass("type", true);
  t = tile();
  assert.ok(ticked(t), "3 correct in a row for every word: the tick");
  assert.match(t.getAttribute("aria-label"), /все слова выучены/);
  assert.match(app.byClass("segc lvseg")[0].kids[0].getAttribute("aria-label"), /выучено 1$/);
});
