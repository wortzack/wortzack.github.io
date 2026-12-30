// The shapes the modules pass around. Ambient, so any file can name them in JSDoc.

/** one question (data.js builds them all): what is asked, the answer, the line under it */
interface Item {
  sec: string;
  /** the word's number in its list (1-based) */
  n: number;
  /** the number statistics are kept under */
  key: number;
  /** a verb's number, for the sections made of verbs */
  vn?: number;
  level: string;
  de: string;
  /** the translation, in the language of the page */
  mean: string;
  /** what is asked */
  q: string;
  sub: string;
  /** the answer, with its pronoun or article */
  show: string;
  /** the line under the answer */
  ex: string;
  sde: string;
  smean: string;
  pic: string;
  /** synonyms: typing one of them is not a mistake, but not the answer either */
  alt: string[];
  /** other forms that are also right */
  also?: string[];
  /** the person, in the conjugation section */
  p?: number;
  aux?: string;
  part?: string;
  mid?: string;
  /** Präteritum: the er form of the present, for the wrong options */
  pres?: string;
  word?: string;
  ipa?: string;
  /** adjectives: the superlative */
  sup?: string;
  /** nouns: the article and the plural */
  art?: string;
  pl?: string;
}

interface RoundResult {
  ok: boolean;
  exact?: boolean;
  text: string;
}

/** the round on the screen */
interface Round {
  id: string;
  at: number;
  sec: string;
  list: Item[];
  mode: string;
  block: number | null;
  kind: string;
  i: number;
  result: RoundResult | null;
  hint: boolean;
  open: boolean;
  options: Item[] | null;
  results: { v: Item; ok: boolean; text: string }[];
  /** set by an answer: the next screen plays the answer's motion once */
  anim?: boolean;
  /** cards: the example sentence is open */
  ex?: boolean;
  /** "Моя подсказка" is open under the word */
  own?: boolean;
  /** the index of the word already said (recog, audio) */
  said?: number;
}

interface StoredAnswer {
  n: number;
  vn?: number;
  p?: number;
  de: string;
  m: string;
  a: string;
  ok: boolean;
  hint: boolean;
  t: number;
}

/** a record as it is kept and sent to the cloud: a round, the favourites (section "fav": only a list), or the
 * learner's own cue for a word (section "hint": the word in list, the cue in text) */
interface StoredRound {
  section: string;
  list: number[];
  /** when the last answer came */
  u?: number;
  mode?: string;
  block?: number | null;
  kind?: string;
  lv?: number;
  size?: number;
  at?: number;
  answers?: StoredAnswer[];
  /** set when the round was dropped before its end */
  abandoned?: boolean;
  /** favourites: starred without signing in, so on sign-in they join the account's instead of replacing them */
  g?: number;
  /** "Моя подсказка": the cue */
  text?: string;
}

// biome-ignore lint/suspicious/noExplicitAny: the Firebase SDK is loaded from a CDN, without types
type FirebaseModule = any;
/** the Firebase SDK once it has loaded: its modules, the Firestore and the sign-in */
interface Firebase {
  au: FirebaseModule;
  fs: FirebaseModule;
  store: FirebaseModule;
  auth: FirebaseModule;
}
