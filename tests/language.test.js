"use strict";
// Which language the app speaks, the switch in the settings, and the cues each language keeps.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, MemoryStorage } = require("./helpers/app.js");

test("the language: the chosen one, else Russian for who has progress or Russian on the device", async () => {
  const { scope: s } = await loadApp();
  const pick = (saved, played, wanted) => s.pickLang(["ru", "en"], saved, played, wanted);
  assert.equal(pick("en", true, ["ru-RU"]), "en", "the choice before everything");
  assert.equal(pick("ru", false, ["en-GB"]), "ru");
  assert.equal(pick("xx", false, ["en-GB"]), "en", "an unknown choice is none");
  assert.equal(pick(null, true, ["de-DE", "en"]), "ru", "who learned before the language could be chosen");
  assert.equal(pick(null, false, ["de-DE", "ru-RU"]), "ru");
  assert.equal(pick(null, false, ["en-US"]), "en");
  assert.equal(pick(null, false, ["de-DE"]), "en", "neither: English");
  assert.equal(pick(null, false, []), "en");
  assert.equal(s.pickLang(["ru"], null, false, ["en-US"]), "ru", "one language: that one");
});

test("the progress pickLang looks for is where the app keeps it", async () => {
  const { scope: s } = await loadApp();
  assert.equal(s.LSKEY, "wortzack.rounds.v1");
});

test("English is offered but not finished: Russian until it is chosen, the switch in the settings", async () => {
  const storage = new MemoryStorage();
  const app = await loadApp({ storage });
  const s = app.scope;
  assert.equal(s.LANG, "ru", "whatever the languages of the device");
  assert.equal(storage.getItem("lang"), null, "nothing is chosen for the learner");
  s.go("set");
  assert.ok(app.text().includes("Language"));
  let reloads = 0;
  globalThis.location = { reload: () => reloads++ };
  try {
    const [ru, en] = app.within(s.langCard(["ru", "en"]), "button");
    assert.deepEqual([app.textOf(ru), app.textOf(en)], ["Русский", "English"]);
    assert.equal(ru.attrs["aria-pressed"], "true");
    ru.click();
    assert.equal(reloads, 0);
    en.click();
    assert.equal(reloads, 1);
    assert.equal(storage.getItem("lang"), "en");
  } finally {
    delete globalThis.location;
  }
});

test("every language has cues of its own; the Russian ones keep their names", async () => {
  const { scope: s } = await loadApp();
  assert.equal(s.hintId(5, "inf"), "favorites_h5");
  assert.equal(s.hintId(5, "noun", "ru"), "favnoun_h5");
  assert.equal(s.hintId(5, "inf", "en"), "favorites_h5_en");
  s.setOwnHint(5, "inf", "кот");
  // an English cue of the same word, as another device sends it: taken in, and not shown in Russian
  const en = { section: "hint", list: [5], text: "cat", u: 2 };
  assert.equal(s.importData(JSON.stringify({ rounds: { favorites_h5_en: en } })), 1);
  assert.equal(s.ownHint(5), "кот");
});

test("English: the A1 verbs in English, what is not translated yet in Russian", async () => {
  const storage = new MemoryStorage();
  storage.setItem("lang", "en");
  const app = await loadApp({ storage });
  const s = app.scope;
  assert.equal(s.LANG, "en");
  assert.equal(s.tr("mode.cards"), "Cards");
  const word = (sec, de) => s.ITEMS[sec].find((x) => x.de === de);
  assert.equal(word("inf", "gehen").mean, "to go, to walk");
  assert.equal(word("inf", "gehen").smean, "I'm going home.");
  const b1 = s.ITEMS.inf.find((x) => x.level === "B1");
  assert.ok(b1.mean && b1.smean, "a short meaning, the example still in Russian");
  assert.ok(
    s.ITEMS.num.every((x) => x.mean),
    "a list with no English file at all",
  );
  assert.equal(s.docPage("privacy.html"), "en/privacy.html");
  // the dictionary: "to", "the" and "a" before an English word change nothing; the word meaning just this is first
  const first = (q) => s.searchDict(q)[0].word;
  assert.equal(first("to go"), "gehen");
  assert.equal(first("go"), "gehen");
  assert.equal(first("to die"), "sterben");
  assert.equal(first("the house"), "Haus");
  assert.equal(first("a table"), "Tisch");
  assert.equal(first("gehen"), "gehen");
});
