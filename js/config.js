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
};
// closed for now, shown with a lock. Verbs first: they are being completed to the whole A1 and A2 lists
// (Goethe/telc); nouns, prepositions, adjectives and pronouns wait until then. Saved progress stays.
export const LOCKED = {
  per: true,
  perf: true,
  modal: true,
  ppers: true,
  pposs: true,
  noun: true,
  plur: true,
  prep: true,
  adj: true,
  comp: true,
  wfrag: true,
};
export const ROUND = 10;
// recog goes the other way: the German word, Russian options. It comes first, as the easiest step, and is
// not needed to finish a block (CORE): its passes count, the block is done by the other three
export const MODES = {
  recog: tr("mode.recog"),
  cards: tr("mode.cards"),
  choice: tr("mode.choice"),
  type: tr("mode.type"),
};
// what a mode asks of you: said under its name in a block's card
export const MODE_HINT = {
  recog: tr("mode.recog.hint"),
  cards: tr("mode.cards.hint"),
  choice: tr("mode.choice.hint"),
  type: tr("mode.type.hint"),
};
export const CORE = ["cards", "choice", "type"];
// recog asks for the meaning, so only the topics whose answer is a translation have it (not a form of the word)
const RECOG = ["inf", "noun", "adj", "wfrag"];
export const modesOf = (sec) => Object.keys(MODES).filter((m) => m !== "recog" || RECOG.includes(sec));
export const PASSES = 3;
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
