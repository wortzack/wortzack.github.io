"use strict";
// Favourite words and rounds made of them.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cmp, loadApp, playRound } = require("./helpers/app.js");

const MODES = { cards: "Карточки", choice: "Выбор", type: "Написание" };
// the mode buttons of the favourites card, under the block
const favButton = (app, mode) => {
  const card = app.nodes().find((e) => e.className === "card favc");
  return app
    .buttons()
    .filter((b) => b.textContent === MODES[mode] && app.nodes().includes(b) && isIn(card, b))
    .pop();
};
const isIn = (box, node) => !!box && (box === node || box.kids.some((k) => isIn(k, node)));

test("toggling favourites", async () => {
  const { scope: s } = await loadApp();
  s.toggleFav(3);
  s.toggleFav(7);
  s.toggleFav(7);
  s.toggleFav(11);
  assert.deepEqual([...s.favSet()], [3, 11]);
  const { u, ...fav } = JSON.parse(JSON.stringify(s.rounds.favorites));
  assert.deepEqual(fav, { section: "fav", list: [3, 11] });
  assert.ok(u > 0, "the time of the change, for syncing devices");
});

test("the block screen lists favourites and starts rounds from them", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  assert.equal(favButton(app, "cards"), undefined, "no favourite rounds while the list is empty");
  s.toggleFav(3);
  s.toggleFav(11);
  s.render();
  assert.ok(app.text().includes("2 слова"));
  // the training first, the words after it: a long list must not push the buttons out of sight
  const card = app.nodes().find((e) => e.className === "card favc");
  const kinds = card.kids.map((k) => k.className);
  const [modes, chips] = [kinds.indexOf("acts fmodes"), kinds.indexOf("chips")];
  assert.ok(modes >= 0 && chips > modes, kinds.join(" | "));

  for (const mode of Object.keys(MODES)) {
    s.render();
    favButton(app, mode).click();
    assert.equal(s.round.kind, "fav");
    assert.deepEqual(s.round.list.map((v) => v.de).sort(), ["gehen", "werden"]);
    playRound(app);
    s.render();
    assert.ok(app.button("Ещё раз"), "result screen offers another round");
    const saved = s.rounds[s.round.id];
    assert.equal(saved.kind, "fav");
    assert.equal(saved.block, null);
    s.round = null;
  }
});

test("persons: every favourite verb is asked in two random persons", async () => {
  const app = await loadApp();
  const s = app.scope;
  for (const n of [1, 2, 3]) s.toggleFav(n);
  s.go("per");
  s.render();
  favButton(app, "type").click();
  assert.equal(s.round.list.length, 6);
  assert.deepEqual([...new Set(s.round.list.map((v) => v.vn))].sort(cmp), [1, 2, 3]);
});

test("the favourites round asks all of them, not a part, in a random order", async () => {
  const app = await loadApp();
  const s = app.scope;
  const marked = Array.from({ length: 30 }, (_, i) => i + 1);
  for (const n of marked) s.toggleFav(n);
  const list = s.favList("inf");
  assert.equal(list.length, 30, "all thirty, not twenty");
  assert.deepEqual(list.map((v) => v.n).sort(cmp), marked, "each of them once");
  assert.notDeepEqual(
    list.map((v) => v.n),
    marked,
    "not in the order they were marked",
  );
  assert.equal(
    s.favList("per").length,
    60,
    "conjugation (the same favourites): every verb twice, all of them",
  );
});

test("unfinished favourite round is listed under «Ещё»", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.toggleFav(3);
  s.toggleFav(5);
  s.go("inf");
  s.start("inf", s.favList("inf"), "cards", null, "fav");
  playRound(app, { limit: 1 });
  s.round = null;
  s.render();
  assert.ok(app.text().includes("★ Избранное · Карточки"));
});

test("statistics marks favourites", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.toggleFav(1);
  s.go("stats");
  assert.ok(
    app.nodes().some((e) => e.className.startsWith("sq") && e.className.includes("fav") && e._t === "★"),
  );
});

test("block words are a list of their own; favourites have their own section under the block", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  const t = app.text();
  assert.ok(t.includes("Слова блока"));
  assert.ok(t.includes("★ Избранное"));
  assert.ok(t.includes("Отмечайте трудные слова"), "an empty list says how to fill it");
  const stars = app.buttons().filter((b) => b.className === "star");
  assert.equal(stars.length, s.blockWords("inf", 0).length, "a star by every word of the block");
  stars[1].click();
  assert.deepEqual([...s.favSet()], [s.blockWords("inf", 0)[1].n]);
  assert.ok(app.text().includes("1 слово"), "the favourites card follows the star at once");
});

test("a guest has favourites too: stars in the block and in a round, kept in the browser", async () => {
  const app = await loadApp({ signedIn: false });
  const s = app.scope;
  s.go("inf");
  assert.ok(!app.text().includes("после входа"), "no sign-in asked for");
  const stars = app.buttons().filter((b) => b.className === "star");
  assert.equal(stars.length, s.blockWords("inf", 0).length, "a star by every word of the block");
  stars[0].click();
  assert.deepEqual([...s.favSet()], [s.blockWords("inf", 0)[0].n]);
  assert.equal(s.rounds.favorites.g, 1, "marked as starred without signing in");
  assert.ok(app.text().includes("1 слово"));
  s.start("inf", s.blockItems("inf", 0, "choice"), "choice", 0);
  s.render();
  assert.equal(app.buttons().filter((b) => b.className === "star").length, 1, "a star in a round");
});

test("signing in joins the guest's stars with the account's, then the later edit wins again", async () => {
  const { scope: s } = await loadApp({ signedIn: false });
  const guest = { section: "fav", list: [1, 2], u: 200, g: 1 };
  const cloud = { section: "fav", list: [2, 5], u: 100 };
  const joined = s.pickDoc(guest, cloud);
  assert.deepEqual(joined.list, [1, 2, 5]);
  assert.equal(joined.g, undefined, "joined once: the mark goes");
  assert.equal(joined.u, 200);
  assert.deepEqual(s.pickDoc(cloud, guest).list, [1, 2, 5], "either way round");
  // both edited while signed in: the later one, a removed star stays removed
  assert.deepEqual(s.pickDoc({ section: "fav", list: [1], u: 300 }, cloud).list, [1]);
  // a star set while signed in carries no mark
  s.cloudUser = { uid: "u1" };
  s.toggleFav(3);
  assert.equal(s.rounds.favorites.g, undefined);
});

test("inside Claude, where there is no sign-in, favourites stay open", async () => {
  const app = await loadApp({ signedIn: false });
  const s = app.scope;
  s.local = false;
  s.go("inf");
  assert.ok(app.buttons().some((b) => b.className === "star"));
});

test("the star goes round: ☆ → ★ → ★★ → ☆, and ★★ words are favourites too", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  const n = s.blockWords("inf", 0)[0].n;
  const star = () => app.buttons().filter((b) => /^star/.test(b.className))[0];
  assert.equal(star().textContent, "☆");
  star().click();
  assert.equal(star().textContent, "★");
  assert.equal(s.favLevel(n), 1);
  assert.equal(app.ids.toast.textContent, "★ В избранном", "the tap is said");
  star().click();
  assert.equal(star().textContent, "★★");
  assert.equal(star().className, "star two");
  assert.equal(s.favLevel(n), 2);
  assert.ok(s.favSet().has(n) && s.superSet().has(n), "in both lists");
  assert.equal(app.ids.toast.textContent, "★★ В супер-избранном");
  star().click();
  assert.equal(star().textContent, "☆");
  assert.ok(!s.favSet().has(n) && !s.superSet().has(n), "out of both");
  assert.equal(app.ids.toast.textContent, "Убрано из избранного");
  // a ★★ list synced without its favourite does not count
  s.rounds.favorites2 = { section: "fav", list: [n], u: 1 };
  assert.equal(s.favLevel(n), 0);
  assert.deepEqual(s.favWords("inf", true), []);
});

test("favourites with ★★ words: two lists to train, all of them or only the hardest", async () => {
  const app = await loadApp();
  const s = app.scope;
  const [a, b, c] = s.blockWords("inf", 0).map((w) => w.n);
  s.toggleFav(a);
  s.toggleFav(b);
  s.go("inf");
  assert.ok(app.text().includes("оно станет ★★"), "how to get the second star, said while there are none");
  assert.equal(app.byClass("seg").length + app.byClass("seg on").length, 0, "one list: no switch");
  s.setFav(c, "inf", 2);
  s.go("inf");
  assert.ok(app.text().includes("★ Все · 3") && app.text().includes("★★ Трудные · 1"));
  app.button("★★ Трудные · 1").click();
  assert.equal(app.byClass("seg on")[0].textContent, "★★ Трудные · 1");
  app.button("Карточки").click();
  assert.equal(s.round.kind, "fav2");
  assert.deepEqual(
    s.round.list.map((v) => v.n),
    [c],
    "only the ★★ word",
  );
  assert.ok(app.text().includes("Самые трудные · Карточки"));
  s.round = null;
  s.go("inf");
  app.button("★ Все · 3").click();
  app.button("Карточки").click();
  assert.equal(s.round.kind, "fav");
  assert.equal(s.round.list.length, 3);
  // the statistics show the second star
  s.round = null;
  s.go("stats");
  assert.ok(app.nodes().some((e) => e.className === "sq new fav two" && e._t === "★★"));
});

test("a long list of favourites: its first 12 words, the ★★ ones first, and a button for the rest", async () => {
  const app = await loadApp();
  const s = app.scope;
  const chips = () => app.byClass("fchip").map((c) => c.textContent);
  // 15 words are shown whole: a button for three more is not worth it
  for (let n = 1; n <= 15; n++) s.toggleFav(n);
  s.go("inf");
  assert.equal(chips().length, 15);
  assert.ok(!app.buttons().some((b) => /^Показать все/.test(b.textContent)), "no button");
  for (let n = 16; n <= 20; n++) s.toggleFav(n);
  s.setFav(20, "inf", 2);
  s.go("inf");
  assert.equal(chips().length, 12, "the first 12");
  assert.match(chips()[0], /^★★ /, "the ★★ word first");
  const more = app.button("Показать все 20");
  assert.equal(more.getAttribute("aria-expanded"), "false");
  more.click();
  assert.equal(chips().length, 20, "all of them");
  app.button("Свернуть").click();
  assert.equal(chips().length, 12, "folded again");
  app.button("Карточки").click();
  assert.equal(s.round.list.length, 20, "the round takes every favourite, not only the ones shown");
});
