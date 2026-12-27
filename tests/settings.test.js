"use strict";
// Display settings: pictures, English line, option numbers, example sentences.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, MemoryStorage } = require("./helpers/app.js");

const checkbox = (app, id) => app.nodes().find((e) => e.tag === "input" && e.id === id);
const pictures = (app) => app.nodes().filter((e) => /(^| )pic( |$)/.test(e.className));

test("settings screen has all switches", async () => {
  const app = await loadApp();
  app.scope.go("set");
  assert.ok(checkbox(app, "auto"), "auto");
  assert.ok(!checkbox(app, "exbtn"), "no switch for the example sentence button");
  assert.ok(!checkbox(app, "ipa"), "no switch for the transcription: it is always shown");
  assert.ok(!checkbox(app, "en"), "no switch for English: it is not shown at all");
  for (const id of ["pics", "num", "lvl", "coolOn"])
    assert.ok(!checkbox(app, id), id + ": always on or gone, no switch");
  assert.ok(!app.text().includes("английск"));
  assert.ok(!checkbox(app, "lvl"), "the level of a word is always shown, there is no switch for it");
});

test("pictures are shown in every mode", async () => {
  const app = await loadApp();
  const s = app.scope;
  for (const sec of ["inf", "per"])
    for (const mode of ["cards", "choice", "type"]) {
      s.go(sec);
      s.start(sec, s.blockItems(sec, 0, mode), mode, 0);
      assert.equal(pictures(app).length, 1, `${sec} ${mode}`);
    }
});

test("pictures made of two emoji get a smaller size", async () => {
  const app = await loadApp();
  const s = app.scope;
  const twoEmoji = s.ITEMS.inf.find((x) => x.de === "finden");
  s.go("inf");
  s.start("inf", [twoEmoji], "cards", 0);
  assert.equal(pictures(app)[0].className, "pic two");
});

test("switches are read back from storage", async () => {
  const storage = new MemoryStorage();
  for (const [k, v] of Object.entries({
    autoNext: "0",
  }))
    storage.setItem(k, v);
  const { scope: s } = await loadApp({ storage });
  assert.equal(s.auto, false);
});

test("English is never shown", async () => {
  const storage = new MemoryStorage();
  storage.setItem("en", "1"); // a switch saved by an older version is no longer read
  const app = await loadApp({ storage });
  const s = app.scope;
  for (const [sec, i] of [
    ["inf", 10],
    ["per", 62],
    ["perf", 10],
    ["comp", 5],
    ["plur", 5],
  ]) {
    const item = s.ITEMS[sec][i];
    assert.ok(item.en, `${sec}: the data keeps English`);
    assert.ok(!item.sub.includes(item.en), `${sec}: no English in the line under the word`);
    for (const mode of ["cards", "choice", "type"]) {
      s.go(sec);
      s.start(sec, [item], mode, 0);
      assert.ok(!app.text().includes("(" + item.en + ")"), `${sec} ${mode}`);
    }
  }
});

test("options are not numbered", async () => {
  const app = await loadApp();
  const s = app.scope;
  s.go("inf");
  s.start("inf", [s.ITEMS.inf[10]], "choice", 0);
  assert.ok(app.byClass("opts")[0].kids.every((b) => !/^\d\. /.test(b.textContent)));
});

test("the example sentence: only in the cards, with the answer; none in choice or typing", async () => {
  const storage = new MemoryStorage();
  storage.setItem("exbtn", "1");
  const app = await loadApp({ storage });
  const s = app.scope;
  const hasEx = () => app.buttons().some((b) => b.textContent.startsWith("Пример"));
  for (const sec of ["inf", "per", "perf"])
    for (const mode of ["cards", "choice", "type"]) {
      s.go(sec);
      s.start(sec, s.blockItems(sec, 0, mode).slice(0, 2), mode, 0);
      assert.ok(!hasEx(), `${sec} ${mode}: before the answer`);
      if (mode === "cards") app.button("Показать").click();
      else if (mode === "choice") app.firstOption().click();
      else s.answer(s.round.list[s.round.i].de);
      const has = mode === "cards" && !!s.round.list[s.round.i].sde;
      assert.equal(hasEx(), has, `${sec} ${mode}: after the answer`);
    }
});

test("pronunciation (IPA): always shown, under the answer", async () => {
  const app = await loadApp();
  const s = app.scope;
  const v = s.ITEMS.inf.find((x) => x.de === "wollen");
  assert.equal(v.ipa, "ˈvɔlən");
  s.go("inf");
  s.start("inf", [v], "cards", 0);
  // before the answer its place is kept, but it cannot be seen
  assert.match(app.byClass("fb ans")[0].attrs.style ?? "", /visibility:\s*hidden/, "not before the answer");
  app.button("Показать ответ").click();
  assert.ok(app.text().includes("[ˈvɔlən]"), "under the answer");
  assert.doesNotMatch(app.byClass("fb ans")[0].attrs.style ?? "", /visibility/, "visible once shown");
  const reflexive = s.ITEMS.inf.find((x) => x.de === "sich freuen");
  assert.ok(reflexive.ipa.startsWith("zɪç "), "the pronoun of a reflexive verb is part of it");
});

test("pronunciation (IPA): a switch saved off before is not read any more", async () => {
  const storage = new MemoryStorage();
  storage.setItem("ipa", "0");
  const app = await loadApp({ storage });
  const s = app.scope;
  s.go("inf");
  s.start("inf", [s.ITEMS.inf.find((x) => x.de === "wollen")], "cards", 0);
  app.button("Показать ответ").click();
  assert.ok(app.text().includes("[ˈvɔlən]"));
});

test("pronunciation (IPA): after a choice answer and in the block word list", async () => {
  const app = await loadApp();
  const s = app.scope;
  const v = s.ITEMS.inf.find((x) => x.de === "wollen");
  s.go("inf");
  s.start("inf", [v], "choice", 0);
  assert.equal(app.byClass("verdict slot").length, 1, "before the answer the verdict (with it) is not shown");
  app
    .buttons()
    .find((b) => b.textContent === "wollen")
    .click();
  assert.ok(app.text().includes("[ˈvɔlən]"), "with the answer");
  s.round = null;
  s.render();
  assert.ok(app.text().includes("["), "the word list shows it");
});

// the pill with the speaker: a recording from audio/, the device's own voice when there is none
async function withSound(run) {
  const played = [],
    spoken = [],
    fetched = [];
  const saved = { fetch: globalThis.fetch, createObjectURL: URL.createObjectURL };
  const app = await loadApp();
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    fetched.push(String(url));
    return real(url, opts);
  };
  globalThis.window.speechSynthesis = {
    getVoices: () => [{ lang: "en-US" }, { lang: "de-DE", name: "German" }],
    cancel: () => {},
    speak: (u) => spoken.push(u),
  };
  globalThis.SpeechSynthesisUtterance = function (text) {
    this.text = text;
  };
  globalThis.Audio = function (src) {
    this.src = src;
    this.pause = () => {};
    this.play = async () => played.push(this.src);
  };
  URL.createObjectURL = (b) => "blob:" + b.tag;
  try {
    await run(app, { played, spoken, fetched, real });
  } finally {
    globalThis.fetch = saved.fetch;
    URL.createObjectURL = saved.createObjectURL;
    delete globalThis.window.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.Audio;
  }
}
const pillOf = (app) => app.byClass("cspeak")[0];
const openAnswer = (app, de) => {
  const s = app.scope;
  s.go("inf");
  s.start("inf", [s.ITEMS.inf.find((x) => x.de === de)], "cards", 0);
  app.button("Показать ответ").click();
};
const settle = () => new Promise((r) => setTimeout(r, 20));

test("pronunciation: taps go Thorsten, Thorsten slow, Kerstin, Kerstin slow, and round again", async () => {
  await withSound(async (app, { played, spoken, fetched }) => {
    globalThis.fetch = async (url) => {
      fetched.push(String(url));
      return { ok: true, status: 200, blob: async () => ({ tag: String(url) }) };
    };
    openAnswer(app, "wollen");
    const pill = pillOf(app);
    assert.ok(pill, "the speaker in the corner of the card is a button");
    assert.equal(pill.textContent, "");
    pill.click();
    await settle();
    assert.deepEqual(played, ["blob:audio/wollen.mp3"], "first tap: normal");
    assert.equal(pill.textContent, "½", "next tap: slow");
    pill.click();
    await settle();
    assert.deepEqual(played.slice(1), ["blob:audio/slow/wollen.mp3"], "second tap: slow");
    assert.equal(pill.textContent, "");
    assert.match(pill.getAttribute("aria-label"), /Керстин/, "next tap: Kerstin");
    pill.click();
    await settle();
    assert.equal(played[2], "blob:audio/kerstin/wollen.mp3", "third tap: Kerstin");
    assert.equal(pill.textContent, "½");
    pill.click();
    await settle();
    assert.equal(played[3], "blob:audio/kerstin/slow/wollen.mp3", "fourth tap: Kerstin slow");
    assert.match(pill.getAttribute("aria-label"), /Торстен/);
    pill.click();
    await settle();
    assert.equal(played[4], "blob:audio/wollen.mp3", "fifth tap: Thorsten again");
    assert.deepEqual(
      fetched.filter((u) => u.startsWith("audio/")),
      [
        "audio/wollen.mp3",
        "audio/slow/wollen.mp3",
        "audio/kerstin/wollen.mp3",
        "audio/kerstin/slow/wollen.mp3",
      ],
      "each file is fetched once",
    );
    assert.equal(spoken.length, 0, "no synthetic voice when there is a recording");
  });
});

test("the speaker in the corner of the card comes with the answer, in every mode", async () => {
  const app = await loadApp();
  const s = app.scope;
  globalThis.Audio = () => {};
  try {
    s.go("inf");
    const word = s.ITEMS.inf.find((x) => x.de === "wollen");
    s.start("inf", [word], "cards", 0);
    const hidden = () => /visibility:\s*hidden/.test(app.byClass("cspeak")[0].attrs.style ?? "");
    assert.equal(app.byClass("cspeak").length, 1, "its room is there from the start");
    assert.ok(hidden(), "cards: invisible before the answer is shown");
    app.button("Показать ответ").click();
    assert.ok(!hidden(), "cards: visible after it");
    s.start("inf", [word], "type", 0);
    assert.ok(hidden(), "type: invisible before the answer");
    s.round.result = { ok: true, text: "wollen" };
    s.render();
    assert.ok(!hidden(), "type: visible after it");
    // choice: no speaker on the card; it comes with the answer, in the top right corner of the verdict
    s.start("inf", [word], "choice", 0);
    assert.equal(app.byClass("cspeak").length, 0, "choice: none before the answer");
    assert.equal(app.byClass("qrow wcard").length, 1, "and no room kept for it over the options");
    app.firstOption().click();
    const head = app.byClass("vhead")[0];
    assert.equal(head.kids.at(-1).className, "cspeak", "choice: in the corner of the verdict");
    assert.ok(!app.text().includes("подряд"), "no streak");
  } finally {
    delete globalThis.Audio;
  }
});
test("pronunciation: no recording of Kerstin means Thorsten's", async () => {
  await withSound(async (app, { played, spoken }) => {
    globalThis.fetch = async (url) =>
      String(url).startsWith("audio/kerstin/")
        ? { ok: false, status: 404 }
        : { ok: true, status: 200, blob: async () => ({ tag: String(url) }) };
    openAnswer(app, "wollen");
    for (let i = 0; i < 4; i++) {
      pillOf(app).click();
      await settle();
    }
    assert.deepEqual(played, [
      "blob:audio/wollen.mp3",
      "blob:audio/slow/wollen.mp3",
      "blob:audio/wollen.mp3",
      "blob:audio/slow/wollen.mp3",
    ]);
    assert.equal(spoken.length, 0);
  });
});

test("pronunciation: no recording means the device's own voice", async () => {
  await withSound(async (app, { played, spoken }) => {
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    openAnswer(app, "wollen");
    pillOf(app).click();
    await settle();
    assert.equal(played.length, 0);
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].text, "wollen");
    assert.equal(spoken[0].lang, "de-DE");
    assert.equal(spoken[0].voice.name, "German");
    assert.equal(spoken[0].rate, undefined, "normal speed first");
    pillOf(app).click();
    await settle();
    assert.equal(spoken[1].rate, 0.6, "then slow");
  });
});

test("pronunciation of the example sentence: the speaker alternates, files are audio/ex", async () => {
  await withSound(async (app, { played, spoken, fetched }) => {
    globalThis.fetch = async (url) => {
      fetched.push(String(url));
      return { ok: true, status: 200, blob: async () => ({ tag: String(url) }) };
    };
    const s = app.scope;
    const v = s.ITEMS.inf.find((x) => x.de === "sich freuen");
    s.openWordSheet(v, "inf", () => {});
    const btn = app.within(app.ids.wsheet, "exspeak")[0];
    assert.equal(btn.textContent, "");
    btn.click();
    await settle();
    assert.equal(btn.textContent, "½");
    btn.click();
    await settle();
    assert.deepEqual(played, ["blob:audio/ex/sich_freuen.mp3", "blob:audio/ex/slow/sich_freuen.mp3"]);
    assert.equal(spoken.length, 0);
  });
});

test("pronunciation of the example sentence: no recording means the device reads the sentence", async () => {
  await withSound(async (app, { spoken }) => {
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    const s = app.scope;
    const v = s.ITEMS.inf.find((x) => x.de === "wollen");
    s.openWordSheet(v, "inf", () => {});
    app.within(app.ids.wsheet, "exspeak")[0].click();
    await settle();
    assert.equal(spoken[0].text, v.sde);
    assert.ok(v.sde.length > 5);
  });
});

test("pronunciation: every verb up to B1 has a recording and the file names agree with the page", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { scope: s } = await loadApp();
  // B2 has no recordings yet: the device's own voice reads it
  const names = s.VERBS.filter((v) => v.level !== "B2").map((v) => s.audioName(v.de));
  assert.equal(new Set(names).size, names.length, "no two words share a file");
  const DIRS = ["audio", "audio/kerstin"].flatMap((d) => [d, d + "/slow", d + "/ex", d + "/ex/slow"]);
  for (const n of names)
    for (const dir of DIRS) {
      const file = path.join(__dirname, "..", dir, n + ".mp3");
      assert.ok(fs.existsSync(file) && fs.statSync(file).size > 1000, dir + "/" + n);
    }
  assert.equal(s.audioName("sich ärgern"), "sich_aergern");
  assert.equal(s.audioName("schließen"), "schliessen");
  for (const dir of DIRS)
    assert.equal(
      fs.readdirSync(path.join(__dirname, "..", dir)).filter((f) => f.endsWith(".mp3")).length,
      names.length,
      dir + ": no stray files",
    );
});

test("pronunciation: the word list of a block has a speaker for each word, alternating the speed", async () => {
  await withSound(async (app, { played, fetched }) => {
    globalThis.fetch = async (url) => {
      fetched.push(String(url));
      return { ok: true, status: 200, blob: async () => ({ tag: String(url) }) };
    };
    const s = app.scope;
    s.go("inf");
    s.render();
    const rows = app.byClass("wrow");
    assert.ok(rows.length >= 5);
    const speakers = app.byClass("wspeak");
    assert.equal(speakers.length, rows.length, "one speaker per word");
    const first = s.blockWords("inf", s.selected.inf ?? s.firstOpen("inf"))[0];
    speakers[0].click();
    await settle();
    assert.equal(speakers[0].textContent, "½");
    speakers[0].click();
    await settle();
    const name = s.audioName(first.de);
    assert.deepEqual(played, [`blob:audio/${name}.mp3`, `blob:audio/slow/${name}.mp3`]);
  });
});

test("pronunciation: every answer and example of the other topics, A1 and A2 (verbs to B1), has its recordings", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { scope: s } = await loadApp();
  // the verb topics as their rounds ask; the words of the dictionary (and of their topics) from the data
  const recorded = (v) =>
    ["A1", "A2"].includes(v.level) || (v.level === "B1" && ["perf", "prat"].includes(v.sec));
  // the persons (open for A1) are said as "er ist", not "er/sie/es ist"
  const items = ["per", "perf", "prat", "modal"].flatMap((sec) => s.ITEMS[sec]).filter(recorded);
  const texts = new Set(items.flatMap((v) => [s.said(v), v.sde]).filter(Boolean));
  for (const [list, word] of [
    [s.RAW.nouns, (d) => [d.art + " " + d.de, "die " + d.pl]],
    [s.RAW.adjs, (d) => (d.comp ? [d.de, d.comp] : [d.de])],
    [s.RAW.preps, (d) => [d.de]],
    [s.RAW.qs, (d) => [d.de]],
    [s.RAW.nums, (d) => [d.de]],
    [s.RAW.advs, (d) => [d.de]],
    [s.RAW.conjs, (d) => [d.de]],
  ])
    for (const d of list)
      if (["A1", "A2"].includes(d.level)) for (const x of [...word(d), d.example.de]) texts.add(x);
  assert.ok(texts.size > 3800, String(texts.size));
  const names = new Set([...texts].map((t) => s.audioName(t)));
  assert.equal(names.size, texts.size, "no two texts share a file");
  const DIRS = ["audio/say", "audio/say/slow", "audio/kerstin/say", "audio/kerstin/say/slow"];
  for (const dir of DIRS) {
    for (const n of names) {
      const file = path.join(__dirname, "..", dir, n + ".mp3");
      assert.ok(fs.existsSync(file) && fs.statSync(file).size > 1000, dir + "/" + n);
    }
    const files = fs.readdirSync(path.join(__dirname, "..", dir)).filter((f) => f.endsWith(".mp3"));
    assert.equal(files.length, names.size, dir + ": no stray files");
  }
});

test("pronunciation: the other topics' speakers play their own recordings, B1 has none", async () => {
  const app = await loadApp();
  const s = app.scope;
  const urls = [];
  const saved = globalThis.fetch;
  globalThis.fetch = (u) => {
    urls.push(String(u));
    return Promise.reject(new Error("offline"));
  };
  globalThis.Audio = function () {};
  try {
    const perf = s.ITEMS.perf.find((x) => x.q === "Perfekt: machen");
    assert.ok(s.cardSpeak(perf), "a speaker for the answer");
    assert.ok(urls.includes("audio/say/er_hat_gemacht.mp3"), urls.join(" "));
    assert.ok(urls.includes("audio/kerstin/say/slow/er_hat_gemacht.mp3"));
    assert.ok(s.exSpeak(perf), "and for its example");
    const noun = s.ITEMS.noun.find((x) => x.de === "der Vater");
    assert.ok(s.cardSpeak(noun));
    assert.ok(urls.includes("audio/say/der_vater.mp3"));
    const plur = s.ITEMS.plur.find((x) => x.de === "die Väter");
    assert.ok(s.cardSpeak(plur));
    assert.ok(urls.includes("audio/say/die_vaeter.mp3"), "the plural");
    const geht = s.ITEMS.per.find((x) => x.show === "er/sie/es geht");
    assert.ok(s.cardSpeak(geht));
    assert.ok(urls.includes("audio/say/er_geht.mp3"), "the persons: er/sie/es said as er");
    const comp = s.ITEMS.comp.find((x) => x.de === "größer");
    assert.ok(s.cardSpeak(comp));
    assert.ok(urls.includes("audio/say/groesser.mp3"), "the comparative");
    const b1 = s.ITEMS.inf.find((x) => x.level === "B1");
    assert.equal(s.cardSpeak({ ...b1, sec: "adj" }), null, "no recording, no speaker");
  } finally {
    globalThis.fetch = saved;
    delete globalThis.Audio;
  }
});
