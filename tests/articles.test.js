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
