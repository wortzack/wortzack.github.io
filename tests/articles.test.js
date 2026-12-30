"use strict";
// "Артикль": the noun without its article, three buttons der, die, das.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app.js");

const noun = (s, word) => s.ITEMS.noun.find((x) => x.word === word);
const arts = (app) => app.nodes().find((e) => e.className === "opts arts");

test("only the nouns have it, and it is not needed to finish a block", async () => {
  const { scope: s } = await loadApp();
  assert.ok(s.modesOf("noun").includes("art"));
  for (const sec of ["inf", "plur", "prep", "adj"]) assert.ok(!s.modesOf(sec).includes("art"), sec);
  assert.ok(!s.CORE.includes("art"));
});

test("the noun is asked without its article; the three articles are always der, die, das", async () => {
  const app = await loadApp();
  const s = app.scope;
  const v = noun(s, "Frau");
  s.go("noun");
  s.start("noun", [v, noun(s, "Kind")], "art", 0);
  const t = app.text();
  assert.ok(t.includes("Frau") && !t.includes("die Frau"), "the word, without its article");
  assert.ok(t.includes(v.q), "and its meaning");
  assert.deepEqual(
    arts(app).kids.map((b) => b.textContent),
    ["der", "die", "das"],
  );
  arts(app).kids[0].click();
  assert.equal(s.round.result.ok, false, "der Frau: wrong");
  assert.ok(app.text().includes("die Frau"), "the answer shows the noun whole");
  assert.equal(arts(app).kids[1].className, "good", "the right article is marked");
  assert.equal(arts(app).kids[0].className, "bad");
  s.next();
  arts(app).kids[2].click();
  assert.equal(s.round.result.ok, true, "das Kind");
});

test("its answers are kept: a pass counts, a wrong article is a mistake, typing stays what learns the word", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("noun");
  const list = s.blockItems("noun", 0, "art");
  s.start("noun", list, "art", 0);
  const pick = (a) => arts(app).kids.find((b) => b.textContent === a);
  const first = s.round.list[0];
  pick(["der", "die", "das"].find((a) => a !== first.art)).click();
  s.next();
  while (s.round.i < s.round.list.length) {
    pick(s.round.list[s.round.i].art).click();
    s.next();
  }
  assert.equal(s.passes("noun", 0, "art"), 1);
  const st = s.stats("noun");
  assert.equal(s.state(st[first.key]), "bad", "a wrong article goes to the mistakes");
  assert.equal(st[s.round.list[1].key].streak, 0, "the article alone does not make the word learned");
  assert.equal(s.total("noun", 0), 0, "nor does it count towards the block");
});

test("favourites can be trained by article too", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.setFav(noun(s, "Mann").n, "noun", 1);
  s.go("noun");
  const fav = app.nodes().find((e) => e.className === "card favc");
  const walk = (n) => [n, ...n.kids.flatMap(walk)];
  const b = walk(fav).find((x) => x.tag === "button" && x.textContent === "Артикль");
  assert.ok(b, "an article button among the favourites' modes");
  b.click();
  assert.equal(s.round.mode, "art");
  assert.equal(s.round.kind, "fav");
  assert.ok(arts(app));
});

// ---- the colours of the genders: der blue, die red, das green, once the article is known
const genderNodes = (app, node) => {
  const walk = (n) => [n, ...n.kids.flatMap(walk)];
  return walk(node ?? app.view).filter((e) => /\bg-(der|die|das)\b/.test(e.className));
};

test("Артикль: the word is plain before the answer and takes its gender's colour with it", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("noun");
  s.start("noun", [noun(s, "Frau")], "art", 0);
  assert.equal(genderNodes(app).length, 0, "no colour before the answer: it would tell the article");
  arts(app).kids[0].click();
  const g = genderNodes(app);
  assert.ok(g.length >= 2, "the word and the noun in the panel");
  assert.ok(g.every((e) => /\bg-die\b/.test(e.className)));
});

test("cards and typing show the noun in its colour; the plural never gets one", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("noun");
  s.start("noun", [noun(s, "Tisch")], "cards", 0);
  // before the answer the card keeps its room, invisible, with the answer in it: the colour is there too, unseen
  app.button("Показать").click();
  assert.deepEqual(
    genderNodes(app).map((e) => e.className),
    ["g-der"],
  );
  s.start("noun", [noun(s, "Kind")], "type", 0);
  s.answer("das Kind");
  assert.equal(s.round.result.ok, true);
  assert.ok(
    genderNodes(app).some((e) => /g-das/.test(e.className)),
    "a right answer shows the word too",
  );
  s.go("plur");
  s.start("plur", [s.ITEMS.plur.find((x) => x.word === "Kind")], "cards", 0);
  app.button("Показать").click();
  assert.equal(genderNodes(app).length, 0, "die Kinder: a plural, not the feminine");
});

test("the block's word list and the dictionary colour the nouns, not the other words", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("noun");
  const list = genderNodes(app);
  assert.equal(list.length, s.blockWords("noun", 0).length, "every noun of the block");
  s.go("inf");
  assert.equal(genderNodes(app).length, 0, "verbs have no gender");
  assert.equal(s.genderClass("der"), "g-der");
  assert.equal(s.genderClass("die"), "g-die");
  assert.equal(s.genderClass("Tisch"), "");
});
