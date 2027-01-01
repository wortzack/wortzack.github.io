// Names and fixed settings: sections, modes, which sections are still locked.
// The names are in lang/<code>.json; i18n.js imports nothing, so this module still depends on no other.

import { tr } from "./i18n.js";

export const PERSONS = [
  ["ich", tr("person.ich")],
  ["du", tr("person.du")],
  ["er/sie/es", tr("person.er")],
  ["wir", tr("person.wir")],
  ["ihr", tr("person.ihr")],
  ["sie", tr("person.sie")],
];
export const SECS = {
  inf: tr("sec.inf"),
  per: tr("sec.per"),
  prat: tr("sec.prat"),
  perf: tr("sec.perf"),
  modal: tr("sec.modal"),
  prep: tr("sec.prep"),
  noun: tr("sec.noun"),
  plur: tr("sec.plur"),
  adj: tr("sec.adj"),
  comp: tr("sec.comp"),
  ppers: tr("sec.ppers"),
  pposs: tr("sec.pposs"),
  wfrag: tr("sec.wfrag"),
  num: tr("sec.num"),
  adv: tr("sec.adv"),
  conj: tr("sec.conj"),
};
// closed for now, shown with a lock. Verbs first: they are being completed to the whole A1 and A2 lists
// (Goethe/telc); nouns, prepositions, adjectives and pronouns wait until then. Saved progress stays.
export const LOCKED = {
  ppers: true,
  pposs: true,
};
// the levels the app shows. The data also has B2 verbs (with translations and, later, recordings): they are
// hidden everywhere, their numbers stay theirs. The site builders read this line (tools/site-texts.js)
export const LEVELS = ["A1", "A2", "B1"];
// a topic open only for some levels (the others come later): Perfekt and Präteritum up to B1, the others A1
/** @type {Record<string, string[]>} */
export const OPEN_LEVELS = {
  prat: ["A1", "A2", "B1"],
  perf: ["A1", "A2", "B1"],
  per: ["A1"],
  noun: ["A1", "A2"],
  plur: ["A1", "A2"],
  prep: ["A1", "A2"],
  adj: ["A1", "A2"],
  comp: ["A1", "A2"],
  wfrag: ["A1", "A2"],
  num: ["A1"],
  adv: ["A1"],
  conj: ["A1", "A2"],
};
export const levelOpen = (sec, level) =>
  LEVELS.includes(level) && (!OPEN_LEVELS[sec] || OPEN_LEVELS[sec].includes(level));
export const ROUND = 10;
// recog goes the other way: the German word, Russian options. It comes first, as the easiest step, and is
// not needed to finish a block (CORE): its passes count, the block is done by the other three
// audio: the German word is only heard; "I know" or "Don't know", then the word, its sound and meaning. Like
// recog it is not needed, and more: its answers are kept nowhere (no passes, no "learned", no mistakes)
// art: the noun without its article, three buttons der, die, das. Like recog it is not needed to finish a block
export const MODES = {
  recog: tr("mode.recog"),
  audio: tr("mode.audio"),
  art: tr("mode.art"),
  cards: tr("mode.cards"),
  choice: tr("mode.choice"),
  type: tr("mode.type"),
};
// what a mode asks of you: said under its name in a block's card
export const MODE_HINT = {
  recog: tr("mode.recog.hint"),
  audio: tr("mode.audio.hint"),
  art: tr("mode.art.hint"),
  cards: tr("mode.cards.hint"),
  choice: tr("mode.choice.hint"),
  type: tr("mode.type.hint"),
};
export const CORE = ["cards", "choice", "type"];
// recog asks for the meaning, so only the topics whose answer is a translation have it (not a form of the word)
const RECOG = ["inf", "noun", "adj", "wfrag", "num", "adv", "conj"];
// audio: the verbs, they have the recordings
const AUDIO = ["inf"];
// art: the nouns
const ART = ["noun"];
export const modesOf = (sec) =>
  Object.keys(MODES).filter(
    (m) =>
      (m !== "recog" || RECOG.includes(sec)) &&
      (m !== "audio" || AUDIO.includes(sec)) &&
      (m !== "art" || ART.includes(sec)),
  );
export const ARTICLES = ["der", "die", "das"];
export const PASSES = 3;
// a word is learned after this many right answers in a row in "Spelling" without a hint (it was 3; one for now)
export const LEARN = 1;
// "My hint": the longest cue a learner may write for a word
export const HINT_MAX = 200;
// the rule said in words, under the home screen and the statistics
export const LEARN_RULE = LEARN === 1 ? tr("learn.rule.one") : tr("learn.rule.more", { n: LEARN });
export const PAIRS = [
  [0, 1],
  [2, 3],
  [4, 5],
];
export const PREP_CASE = {
  A: tr("prep.case.A"),
  D: tr("prep.case.D"),
  W: tr("prep.case.W"),
  G: tr("prep.case.G"),
};

// the Firebase project (the key is public by design: access is set by the Firestore rules) and the SDK version
export const FB_VER = "13.4.0";
export const FB_CONFIG = {
  apiKey: "AIzaSyBnqI_tTsfAqM6nJTwetgopJE_LJA_FJLE",
  authDomain: "wortzack.firebaseapp.com",
  projectId: "wortzack",
  storageBucket: "wortzack.firebasestorage.app",
  messagingSenderId: "255318842478",
  appId: "1:255318842478:web:f3872b6a8cf5341c90da7f",
};
