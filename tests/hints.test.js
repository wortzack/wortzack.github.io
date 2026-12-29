"use strict";
// "Моя подсказка": the learner's own cue for a word, written in its card, shown in a round.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app.js");

const verb = (s, de) => s.ITEMS.inf.find((x) => x.de === de);

test("a cue is kept as a record of its own, one a word, shared by a verb's sections", async () => {
  const { scope: s } = await loadApp();
  const v = verb(s, "gehen");
  assert.equal(s.ownHint(v.n), "");
  s.setOwnHint(v.n, "inf", "  гей, иду!  ");
  assert.equal(s.ownHint(v.n), "гей, иду!");
  assert.equal(s.ownHint(v.n, "per"), "гей, иду!", "the verb's other sections have the same cue");
  const { u, ...rec } = JSON.parse(JSON.stringify(s.rounds["favorites_h" + v.n]));
  assert.deepEqual(rec, { section: "hint", list: [v.n], text: "гей, иду!" });
  assert.ok(u > 0, "the time of the change, for syncing devices");
  // taken away: an empty text with its time, so the other devices take it away too
  s.setOwnHint(v.n, "inf", "");
  assert.equal(s.ownHint(v.n), "");
  assert.equal(s.rounds["favorites_h" + v.n].text, "");
  // too long: cut
  s.setOwnHint(v.n, "inf", "а".repeat(500));
  assert.equal(s.ownHint(v.n).length, s.HINT_MAX);
});

test("a cue does not count as a round or change the statistics", async () => {
  const { scope: s } = await loadApp();
  const v = verb(s, "gehen");
  s.setOwnHint(v.n, "inf", "иду");
  assert.equal(s.stats("inf")[v.key].seen, 0);
  assert.equal(s.openRounds("inf").length, 0);
  assert.equal(s.passes("inf", 0, "type"), 0);
});

test("cues move between devices with the progress; a broken one is not let in", async () => {
  const { scope: s } = await loadApp();
  const ok = { section: "hint", list: [5], text: "кот", u: 1 };
  const n = s.importData(
    JSON.stringify({
      rounds: {
        favorites_h5: ok,
        favorites_h6: { section: "hint", list: [6], text: "я".repeat(1000), u: 1 },
        favorites_h7: { section: "hint", list: [7, 8], text: "x", u: 1 },
        favorites_h9: { section: "hint", list: [9], text: { html: "<b>" }, u: 1 },
      },
    }),
  );
  assert.equal(n, 1);
  assert.equal(s.ownHint(5), "кот");
  assert.equal(s.rounds.favorites_h6, undefined);
});

test("the word's card has a field for the cue; it is saved when the field is left and when the card closes", async () => {
  const app = await loadApp();
  const s = app.scope;
  const v = verb(s, "gehen");
  s.setFav(v.n, "inf", 1);
  s.openWordSheet(v, "inf", () => {});
  const area = app.within(app.ids.wsheet, "textarea")[0];
  assert.ok(area, "a field in the card");
  assert.equal(area.value, "");
  assert.ok(app.textOf(app.ids.wsheet).includes("Моя подсказка"));
  area.value = "гей, иду";
  area.onchange();
  assert.equal(s.ownHint(v.n), "гей, иду");
  // typed, then the card closed before the pause ran out: saved all the same
  s.openWordSheet(v, "inf", () => {});
  const again = app.within(app.ids.wsheet, "textarea")[0];
  assert.equal(again.value, "гей, иду", "the card shows the saved cue");
  again.value = "иду гулять";
  again.oninput();
  s.closeWordSheet();
  assert.equal(s.ownHint(v.n), "иду гулять");
});

test("typing: the cue opens under the word, keeps the letters typed and counts as a hint", async () => {
  const app = await loadApp();
  const s = app.scope;
  const v = verb(s, "gehen");
  s.go("inf");
  s.start("inf", [v, verb(s, "kommen")], "type", 0);
  assert.equal(app.button("Моя подсказка"), undefined, "no link without a cue");
  s.next();
  s.round.i = 0;
  s.setOwnHint(v.n, "inf", "гей, иду");
  s.render();
  assert.ok(!app.text().includes("гей, иду"), "hidden until asked for");
  // the field as drawn; the stub DOM hands the one found by its id to the code that puts the letters back
  app.within(app.view, "input")[0].value = "ge";
  app.button("Моя подсказка").click();
  assert.ok(app.text().includes("гей, иду"));
  assert.equal(s.field("answer").value, "ge", "the letters typed stay");
  assert.equal(app.button("Моя подсказка"), undefined, "the link gives its place to the cue");
  s.answer("gehen");
  assert.equal(s.round.result.ok, true);
  assert.equal(s.stats("inf")[v.key].streak, 0, "with the cue the word is not learned yet");
  s.next();
  assert.equal(s.round.own, false, "the next word starts without it");
});

test("a wrong answer shows the cue by itself; choice too, recog never", async () => {
  const app = await loadApp();
  const s = app.scope;
  const v = verb(s, "gehen");
  s.setOwnHint(v.n, "inf", "гей, иду");
  s.go("inf");
  s.start("inf", [v], "type", 0);
  s.answer("gexen");
  assert.equal(s.round.result.ok, false);
  assert.ok(app.text().includes("гей, иду"), "typing: after a wrong answer");

  s.start("inf", [v], "choice", 0);
  assert.ok(app.button("Моя подсказка"), "choice: the link before the answer");
  const wrong = s.round.options.find((o) => o.de !== v.de);
  app
    .buttons()
    .find((b) => b.textContent === wrong.de)
    .click();
  assert.ok(app.text().includes("гей, иду"), "choice: after a wrong answer");

  s.start("inf", [v], "recog", 0);
  assert.equal(app.button("Моя подсказка"), undefined, "recog asks the meaning: the cue would give it away");
});

test("cards: the link before the answer, the cue with it", async () => {
  const app = await loadApp();
  const s = app.scope;
  const v = verb(s, "gehen");
  s.setOwnHint(v.n, "inf", "гей, иду");
  s.go("inf");
  s.start("inf", [v], "cards", 0);
  assert.ok(app.button("Моя подсказка"));
  assert.ok(!app.text().includes("гей, иду"));
  app.button("Показать").click();
  assert.ok(app.text().includes("гей, иду"), "shown with the answer");
});
