"use strict";
// Built-in word data: every item is complete and every question gets 4 distinct options.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { cmp, loadApp, readData } = require("./helpers/app.js");

const DATA = path.join(__dirname, "..", "data");

const SECTIONS = ["inf", "per", "perf", "prep", "noun", "plur", "adj", "comp", "wfrag", "num", "adv", "conj"];

// ---- the translations: data/<language>/, one record a word, in the order of data/
const LISTS = fs.readdirSync(path.join(DATA, ".")).filter((f) => f.endsWith(".json"));
const LANGS = JSON.parse(
  fs
    .readFileSync(path.join(DATA, "..", "js", "i18n.js"), "utf8")
    .match(/export const LANGS = (\[[^\]]*\])/)[1],
);
// the languages offered before their translation is finished
const UNFINISHED = JSON.parse(
  fs
    .readFileSync(path.join(DATA, "..", "js", "i18n.js"), "utf8")
    .match(/export const UNFINISHED = (\[[^\]]*\])/)[1],
);
const FINISHED = LANGS.filter((c) => !UNFINISHED.includes(c));
const translated = fs.readdirSync(DATA).filter((d) => fs.statSync(path.join(DATA, d)).isDirectory());

test("data/<language>/: the records are of the words of data/, in their order", () => {
  for (const code of translated)
    for (const f of fs.readdirSync(path.join(DATA, code)))
      assert.deepEqual(
        readData(`${code}/${f}`).map((t) => t.de),
        readData(f).map((d) => d.de),
        `data/${code}/${f}`,
      );
});

test("data/<language>/: a language of the app has every list, with every text of its words", () => {
  for (const code of FINISHED)
    for (const f of LISTS) {
      const words = readData(f),
        texts = readData(`${code}/${f}`);
      words.forEach((d, i) => {
        const t = texts[i],
          where = `data/${code}/${f}: ${d.de}`;
        const want = ["de", "tr", "example", "perfektExample"].filter(
          (k) => k === "de" || k === "tr" || (k === "example" ? d.example : d.perfekt),
        );
        const got = keysOf(t).filter((k) => k !== "note" && k !== "perfektNote");
        assert.deepEqual(got, want.sort(cmp), `${where}: fields`);
        for (const k of keysOf(t)) assert.ok(nonEmpty(t[k]), `${where}: ${k}`);
      });
    }
});

// a language not finished yet is filled word by word: a word has its short meaning, or all its texts
test("data/<language>/: a word of a draft is a bare meaning or whole", () => {
  for (const code of translated.filter((c) => !FINISHED.includes(c)))
    for (const f of fs.readdirSync(path.join(DATA, code))) {
      const words = readData(f);
      readData(`${code}/${f}`).forEach((t, i) => {
        const d = words[i],
          where = `data/${code}/${f}: ${d.de}`;
        for (const k of keysOf(t)) assert.ok(nonEmpty(t[k]), `${where}: ${k}`);
        if (keysOf(t).length === 2) return;
        assert.ok(!d.example || t.example, `${where}: example`);
        assert.ok(!d.perfekt || t.perfektExample, `${where}: perfektExample`);
      });
    }
});

// ---- the verbs-data block itself
const VERB_DATA = readData("verbs.json");
const nonEmpty = (x) => typeof x === "string" && x.trim() === x && x.length > 0;
const keysOf = (o) => Object.keys(o).sort(cmp);

test("verbs-data: every record has the expected shape", () => {
  for (const v of VERB_DATA) {
    const where = v.de;
    const extra = keysOf(v).filter(
      (k) =>
        !["de", "level", "ipa", "pic", "example", "present", "praeteritum", "perfekt", "synonyms"].includes(
          k,
        ),
    );
    assert.deepEqual(extra, [], `${where}: unknown fields`);
    for (const f of ["de", "pic"]) assert.ok(nonEmpty(v[f]), `${where}: ${f}`);
    // IPA from Wiktionary: stressed, no brackets; a space only after the pronoun of a reflexive verb
    // and between the words of a verb of two words (stehen bleiben)
    assert.ok(nonEmpty(v.ipa), `${where}: ipa`);
    const words = v.de.replace(/^sich /, "").split(" ").length;
    const parts = (v.de.startsWith("sich ") ? v.ipa.replace(/^zɪç /, "") : v.ipa).split(" ");
    assert.equal(parts.length, words, `${where}: ipa words ${v.ipa}`);
    const body = parts.join("");
    assert.ok(!/[\s[\]/]/.test(body), `${where}: ipa ${v.ipa}`);
    assert.ok(/ˈ|^[\u032f\u0329\u0361a-zçʁɪʊɛɔœøʏəɐŋʃʒɡːɑ]+$/.test(body), `${where}: ipa letters ${v.ipa}`);
    assert.deepEqual(keysOf(v.example), ["de"], `${where}: example`);
    assert.ok(nonEmpty(v.example.de), `${where}: example text`);
    assert.equal(v.present.length, 6, `${where}: six present forms`);
    assert.ok(v.present.every(nonEmpty), `${where}: present forms`);
    // Präteritum: six forms; what follows the verb (its particle, sich, a second word) is as in Präsens;
    // ich and er the same form, wir and sie too
    const pr = v.praeteritum;
    assert.equal(pr?.length, 6, `${where}: six Präteritum forms`);
    assert.ok(pr.every(nonEmpty), `${where}: Präteritum forms`);
    const rest = (f) => f.split(" ").slice(1).join(" ");
    assert.deepEqual(
      pr.map(rest),
      v.present.map(rest),
      `${where}: Präteritum keeps the words after the verb`,
    );
    const verb = (f) => f.split(" ")[0];
    assert.equal(verb(pr[0]), verb(pr[2]), `${where}: ich and er`);
    assert.equal(verb(pr[3]), verb(pr[5]), `${where}: wir and sie`);
    const stem = pr[2].split(" ")[0];
    assert.ok(
      pr[1].split(" ")[0].startsWith(stem) && pr[3].split(" ")[0].startsWith(stem),
      `${where}: one stem`,
    );
    // a verb with a weak participle has a weak Präteritum (-te), but for the few irregular ones (brachte, hatte)
    if (/t$/.test(v.perfekt.participle)) assert.ok(/te$/.test(stem), `${where}: weak, ${stem}`);

    const p = v.perfekt;
    const extraP = keysOf(p).filter(
      (k) => !["aux", "participle", "reason", "alsoAux", "example"].includes(k),
    );
    assert.deepEqual(extraP, [], `${where}: unknown perfekt fields`);
    assert.ok(["hat", "ist"].includes(p.aux), `${where}: aux`);
    assert.ok(nonEmpty(p.participle), `${where}: participle`);
    if (p.aux === "ist")
      assert.ok(["motion", "change", "exception", "event"].includes(p.reason), `${where}: reason for sein`);
    else assert.equal(p.reason, undefined, `${where}: reason only for sein`);
    if (p.alsoAux !== undefined) assert.notEqual(p.alsoAux, p.aux, `${where}: alsoAux differs from aux`);
    assert.ok(nonEmpty(p.example.de), `${where}: perfekt example`);
    assert.ok(p.example.de.includes(p.participle), `${where}: perfekt example uses the participle`);
  }
});

test("verbs-data: infinitives are unique, synonyms exist and go both ways", () => {
  const names = VERB_DATA.map((v) => v.de);
  assert.equal(new Set(names).size, names.length, "duplicate infinitive");
  const byName = Object.fromEntries(VERB_DATA.map((v) => [v.de, v]));
  for (const v of VERB_DATA)
    for (const s of v.synonyms || []) {
      assert.ok(byName[s], `${v.de}: synonym ${s} is not in the list`);
      assert.ok((byName[s].synonyms || []).includes(v.de), `${s} should list ${v.de} back`);
    }
});

test("verbs-data: reflexive verbs keep sich in every form", () => {
  for (const v of VERB_DATA.filter((x) => x.de.startsWith("sich ")))
    assert.ok(
      v.present.every((f) => / (mich|dich|sich|uns|euch)( [a-zäöü]+)?$/.test(f)),
      `${v.de}: ${v.present}`,
    );
});

test("item counts", async () => {
  const { scope: s } = await loadApp();
  assert.equal(s.VERBS.length, 865);
  assert.equal(s.ITEMS.inf.length, 865);
  // the persons: the A1 verbs for now, six forms each
  assert.equal(s.ITEMS.per.length, 6 * s.VERBS.filter((v) => v.level === "A1").length);
  assert.equal(s.ITEMS.per.length, 894);
  // Perfekt and Präteritum are open up to B1 for now
  assert.equal(s.ITEMS.perf.length, s.VERBS.filter((v) => v.level !== "B2").length);
  assert.equal(s.ITEMS.perf.length, 670);
  assert.equal(s.ITEMS.prat.length, 670);
  assert.equal(s.TOPIC_SUB.inf, "865 слов", "the topic card counts from the data");
  for (const sec of ["inf", "prep", "noun", "adj", "comp", "wfrag"]) {
    const words = s.blocksOf(sec).flatMap((b) => b.words);
    assert.equal(words.length, s.pool(sec).length, sec + ": blocks cover every word once");
    assert.equal(new Set(words).size, words.length, sec + ": no word twice");
    for (const b of s.blocksOf(sec))
      assert.ok(b.words.length >= 5 && b.words.length < 15, sec + " block size");
  }
  assert.deepEqual(
    s.blocksOf("inf").map((b) => s.blockName("inf", s.blocksOf("inf").indexOf(b))),
    [
      ...[
        "1–10",
        "11–20",
        "21–30",
        "31–40",
        "41–50",
        "51–60",
        "61–70",
        "71–80",
        "81–90",
        "91–100",
        "101–110",
        "111–120",
        "121–130",
        "131–140",
        "141–149",
      ].map((r, i) => "A1 · " + (i + 1) + " (" + r + ")"),
      ...[
        "1–10",
        "11–20",
        "21–30",
        "31–40",
        "41–50",
        "51–60",
        "61–70",
        "71–80",
        "81–90",
        "91–100",
        "101–110",
        "111–120",
        "121–126",
      ].map((r, i) => "A2 · " + (i + 1) + " (" + r + ")"),
      // B1: 395 words, the tail of 5 is half a block and stays one
      ...Array.from(
        { length: 40 },
        (_, i) => "B1 · " + (i + 1) + " (" + (i * 10 + 1) + "–" + Math.min(i * 10 + 10, 395) + ")",
      ),
      // B2: 195 words, the tail of 5 stays a block too
      ...Array.from(
        { length: 20 },
        (_, i) => "B2 · " + (i + 1) + " (" + (i * 10 + 1) + "–" + Math.min(i * 10 + 10, 195) + ")",
      ),
    ],
    "A1 blocks first, then A2, B1, B2; a short tail joins the block before it",
  );
  // the prepositions, the nouns and the adjectives are open up to A2, the other topics for A1 (the
  // dictionary has all the words)
  assert.equal(s.ITEMS.prep.length, 27);
  assert.equal(s.RAW.preps.length, 30);
  assert.equal(s.nBlocks("prep"), 3);
  assert.equal(s.nBlocks("wfrag"), 2);
  assert.equal(s.ITEMS.noun.length, 147);
  assert.equal(s.ITEMS.plur.length, 147);
  assert.equal(s.nBlocks("noun"), 15);
  assert.equal(s.RAW.nouns.length, 150);
  assert.equal(s.nBlocks("adj"), 9);
  assert.equal(s.ITEMS.adj.length, 92);
  assert.equal(s.ITEMS.comp.length, 77, "colours and a few others have no comparative");
  assert.equal(s.nBlocks("comp"), 8);
  for (const sec of ["noun", "plur", "prep", "adj", "comp"])
    assert.ok(!s.ITEMS[sec].some((v) => v.level === "B1"), sec + ": B1 not open yet");
  assert.equal(s.ITEMS.wfrag.length, 20);
  for (const v of s.ITEMS.noun) assert.match(v.de, /^(der|die|das) [A-ZÄÖÜ]/, v.de);
  for (const v of s.ITEMS.plur) assert.match(v.de, /^die [A-ZÄÖÜ]/, v.de);
});

test("every verb has conjugation, picture and examples", async () => {
  const { scope: s } = await loadApp();
  for (const v of s.VERBS) {
    assert.equal(s.CONJ[v.de]?.length, 6, `conjugation of ${v.de}`);
    assert.ok(s.PIC[v.de], `picture for ${v.de}`);
    assert.ok(s.EXS[v.de], `examples for ${v.de}`);
  }
  for (const sec of SECTIONS)
    for (const item of s.ITEMS[sec])
      assert.ok(item.sde && item.smean, `example sentence for ${sec}: ${item.q}`);
});

test("options: 4 distinct, one correct, no accepted alternative among wrong ones", async () => {
  const { scope: s } = await loadApp();
  for (const sec of SECTIONS)
    for (const item of s.ITEMS[sec])
      for (let i = 0; i < 5; i++) {
        const de = s.options(item).map((o) => o.de);
        assert.equal(new Set(de).size, 4, `${sec} ${item.q}: ${de}`);
        assert.ok(de.includes(item.de), `${sec} ${item.q}: right answer missing in ${de}`);
        for (const also of item.also || [])
          assert.ok(!de.includes(also), `${item.q}: accepted form ${also} offered as wrong`);
      }
});

test("reflexive and separable Perfekt forms", async () => {
  const { scope: s } = await loadApp();
  const freuen = s.ITEMS.perf.find((x) => x.q === "Perfekt: sich freuen");
  assert.equal(freuen.de, "hat sich gefreut");
  assert.ok(
    s.options(freuen).every((o) => o.de.includes("sich")),
    "reflexive options keep sich",
  );
  const teil = s.ITEMS.perf.find((x) => x.q === "Perfekt: teilnehmen");
  assert.equal(teil.de, "hat teilgenommen");
  assert.ok(s.ITEMS.perf.filter((x) => x.mid).length >= 8, "reflexive verbs present");
});

test("pronoun is optional in the persons section", async () => {
  const { scope: s } = await loadApp();
  const refl = s.BYKEY.per[s.VERBS.find((v) => v.de === "sich freuen").n * 10];
  assert.equal(s.strip(refl, "ich freue mich"), "freue mich");
  assert.equal(s.strip(refl, "freue mich"), "freue mich");
  const geht = s.BYKEY.per[11 * 10 + 2];
  assert.equal(s.strip(geht, "Er geht"), "geht");
  const lachen =
    s.VERBS.find((v) => v.de === "lachen" && v.level === "A1") ?? s.VERBS.find((v) => v.level === "A1");
  assert.equal(s.strip(s.BYKEY.per[lachen.n * 10 + 5], "sie " + s.CONJ[lachen.de][5]), s.CONJ[lachen.de][5]);
});

test("every word has a level and every item carries it", async () => {
  for (const f of ["verbs.json", "nouns.json", "adjs.json", "preps.json", "questions.json"])
    for (const d of readData(f)) assert.ok(["A1", "A2", "B1", "B2"].includes(d.level), f + ": " + d.de);
  const { scope: s } = await loadApp();
  for (const sec of SECTIONS) for (const v of s.ITEMS[sec]) assert.ok(v.level, sec + ": " + v.de);
});

const stripLevels = (l) => l.map(({ level, ...d }) => d);

test("a word list without levels is an old copy: it is fetched again past the cache", async () => {
  const asked = [];
  const { scope: s } = await loadApp({
    serve: (file, data, cache) => {
      asked.push(file + " " + cache);
      return file.endsWith("preps.json") && cache !== "reload" ? stripLevels(data) : data;
    },
  });
  assert.ok(asked.includes("data/preps.json reload"));
  assert.ok(!asked.includes("data/verbs.json reload"), "complete lists are fetched once");
  assert.deepEqual(
    s.blocksOf("prep").map((b) => b.level),
    ["A1", "A1", "A2"],
    "the prepositions are open up to A2 for now",
  );
});

test("words without a level are not shown at all", async () => {
  await assert.rejects(
    loadApp({ serve: (file, data) => (file.endsWith("preps.json") ? stripLevels(data) : data) }),
    /without a level/,
  );
});

test("verbs-data: Präteritum of some verbs everybody knows", () => {
  const er = (de) => VERB_DATA.find((v) => v.de === de).praeteritum[2];
  const want = {
    sein: "war",
    haben: "hatte",
    werden: "wurde",
    gehen: "ging",
    kommen: "kam",
    ankommen: "kam an",
    "sich freuen": "freute sich",
    arbeiten: "arbeitete",
    öffnen: "öffnete",
    denken: "dachte",
    können: "konnte",
    möchten: "wollte",
    verstehen: "verstand",
    tun: "tat",
    "spazieren gehen": "ging spazieren",
  };
  for (const [de, f] of Object.entries(want)) assert.equal(er(de), f, de);
  assert.deepEqual(VERB_DATA.find((v) => v.de === "finden").praeteritum, [
    "fand",
    "fandest",
    "fand",
    "fanden",
    "fandet",
    "fanden",
  ]);
});

// a translation file that does not fit its words is an old copy
test("translations of other words are fetched again past the cache", async () => {
  const asked = [];
  await loadApp({
    serve: (file, data, cache) => {
      asked.push(file + " " + cache);
      return file === "data/ru/preps.json" && cache !== "reload" ? data.slice(1) : data;
    },
  });
  assert.ok(asked.includes("data/ru/preps.json reload"));
  assert.ok(!asked.includes("data/ru/verbs.json reload"), "matching lists are fetched once");
});
