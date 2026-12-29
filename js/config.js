// Names and fixed settings: sections, modes, which sections are still locked.

export const PERSONS = [
  ["ich", "я"],
  ["du", "ты"],
  ["er/sie/es", "он, она, оно"],
  ["wir", "мы"],
  ["ihr", "вы"],
  ["sie", "они"],
];
export const SECS = {
  inf: "Инфинитив",
  per: "Лица",
  prat: "Präteritum",
  perf: "Perfekt",
  modal: "Модальные глаголы",
  prep: "Предлоги",
  noun: "С артиклем",
  plur: "Множественное число",
  adj: "Слова",
  comp: "Сравнение",
  ppers: "Личные местоимения",
  pposs: "Притяжательные",
  wfrag: "Вопросительные слова",
  num: "Числительные",
  adv: "Наречия",
  conj: "Союзы",
};
// разделы в разработке: поставить false, чтобы открыть
// closed for now, shown with a lock. Verbs first: they are being completed to the whole A1 and A2 lists
// (Goethe/telc); nouns, prepositions, adjectives and pronouns wait until then. Saved progress stays.
export const LOCKED = {
  ppers: true,
  pposs: true,
};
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
export const levelOpen = (sec, level) => !OPEN_LEVELS[sec] || OPEN_LEVELS[sec].includes(level);
export const ROUND = 10;
// recog goes the other way: the German word, Russian options. It comes first, as the easiest step, and is
// not needed to finish a block (CORE): its passes count, the block is done by the other three
// audio: the German word is only heard; "Знаю" or "Не знаю", then the word, its sound and meaning. Like
// recog it is not needed, and more: its answers are kept nowhere (no passes, no "выучено", no mistakes)
// art: the noun without its article, three buttons der, die, das. Like recog it is not needed to finish a block
export const MODES = {
  recog: "Узнавание",
  audio: "Аудиокарточки",
  art: "Артикль",
  cards: "Карточки",
  choice: "Выбор",
  type: "Написание",
};
// what a mode asks of you: said under its name in a block's card
export const MODE_HINT = {
  recog: "узнай слово · по желанию",
  audio: "услышь и вспомни · по желанию",
  art: "der, die или das · по желанию",
  cards: "вспомни перевод",
  choice: "выбери из вариантов",
  type: "напечатай слово сам",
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
// a word is learned after this many right answers in a row in "Написание" without a hint (it was 3; one for now)
export const LEARN = 1;
// "Моя подсказка": the longest cue a learner may write for a word
export const HINT_MAX = 200;
// the rule said in words, under the home screen and the statistics
export const LEARN_RULE =
  (LEARN === 1 ? "верный ответ" : LEARN + " верных ответа подряд") + " в режиме «Написание» без подсказки";
export const PAIRS = [
  [0, 1],
  [2, 3],
  [4, 5],
];
export const PREP_CASE = {
  A: "+ Akkusativ, всегда",
  D: "+ Dativ, всегда",
  W: "где? + Dativ · куда? + Akkusativ",
  G: "+ Genitiv (в разговоре часто Dativ)",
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
