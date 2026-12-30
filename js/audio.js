// Speaking a word or an example: the recording, or the device's own voice as a fallback.

import { tr } from "./i18n.js";
import { lineIcon } from "./icons.js";
import { el } from "./util.js";

// the German word read aloud by the device's own voice, where there is one
// the recording of a word: audio/<word>.mp3 (umlauts spelled out, spaces as _); the device's own voice if it fails
const audioName = (de) =>
  de
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
const canSpeak = () =>
  typeof Audio === "function" ||
  (typeof window !== "undefined" &&
    !!window.speechSynthesis &&
    typeof SpeechSynthesisUtterance === "function");
const audioCache = new Map();
/** @type {HTMLAudioElement | null} */
let playing = null;
// The voices, in the order the speaker goes through them: Thorsten in audio/, Kerstin in audio/kerstin/
const VOICES = [
  { dir: "", name: tr("voice.thorsten") },
  { dir: "kerstin/", name: tr("voice.kerstin") },
];
// audio/<word>.mp3, audio/slow/…; the example sentence of the word: audio/ex/<word>.mp3, audio/ex/slow/…;
// the other voices the same under their folder: audio/kerstin/slow/<word>.mp3
const audioUrl = (de, slow, ex, voice = 0) =>
  "audio/" + VOICES[voice].dir + (ex ? "ex/" : "") + (slow ? "slow/" : "") + audioName(de) + ".mp3";
// The other topics say what their answer shows (er hat gemacht, er ging, der Vater, a whole sentence) and the
// example: recorded in audio/say/, named by the text, slow and other voices as above. A1 and A2; the verb
// topics up to B1, as the verbs themselves (the persons: A1, "du gehst")
const SAY = new Set([
  "per",
  "perf",
  "prat",
  "modal",
  "noun",
  "plur",
  "adj",
  "comp",
  "prep",
  "wfrag",
  "num",
  "adv",
  "conj",
]);
const hasSay = (v) =>
  SAY.has(v.sec) &&
  (v.level === "A1" ||
    (v.level === "A2" && v.sec !== "per") ||
    (v.level === "B1" && (v.sec === "perf" || v.sec === "prat")));
// what is said: "er/sie/es ist" as "er ist"
const said = (v) => v.show.replace("er/sie/es ", "er ");
const sayUrl = (text, slow, voice = 0) =>
  "audio/" + VOICES[voice].dir + "say/" + (slow ? "slow/" : "") + audioName(text) + ".mp3";
const warmed = new Set();
// The recordings of a round's words are fetched when it starts: the service worker keeps them,
// so the round can be heard without a network too (about 70 KB a word, in four files a voice).
// Not on a metered connection, and not without the worker: nothing would keep them.
// every file of an item's speakers: both speeds, every voice (the word and its example)
function urlsOf(v) {
  /** @type {((slow: boolean, voice: number) => string)[]} */
  const kinds = hasSay(v)
    ? (v.sde ? [said(v), v.sde] : [said(v)]).map((t) => (slow, voice) => sayUrl(t, slow, voice))
    : v.sec === "inf"
      ? [false, true].map((ex) => (slow, voice) => audioUrl(v.de, slow, ex, voice))
      : [];
  return kinds.flatMap((f) => VOICES.flatMap((_, voice) => [f(false, voice), f(true, voice)]));
}
export function warmAudio(items) {
  const nav = window.navigator;
  if (!nav?.serviceWorker?.controller) return;
  if (nav.onLine === false || nav.connection?.saveData) return;
  for (const url of items.flatMap(urlsOf)) {
    if (warmed.has(url)) continue;
    warmed.add(url);
    fetch(url).catch(() => warmed.delete(url));
  }
}
// a recording as a blob URL, fetched once: a tap and the fetch ahead (preloadWord) share one download.
// Fetched as a whole (not as a media stream): the service worker answers it offline too
/** @type {Map<string, Promise<string>>} */
const loading = new Map();
function load(url) {
  let p = loading.get(url);
  if (!p) {
    try {
      p = fetch(url).then(async (r) => {
        if (!r.ok) throw new Error(url + " " + r.status);
        const src = URL.createObjectURL(await r.blob());
        audioCache.set(url, src);
        return src;
      });
    } catch (e) {
      p = Promise.reject(e); // no fetch at all
    }
    loading.set(url, p);
    p.catch(() => {}).finally(() => loading.delete(url));
  }
  return p;
}
// the latest word asked for: one that comes from the network after a newer one was asked is not played
let playTurn = 0;
async function playUrl(url) {
  const turn = ++playTurn;
  // already here: played at once, still inside the tap
  const src = audioCache.get(url) ?? (await load(url));
  if (turn !== playTurn) return;
  // one element for every word: once a tap has started it, iOS lets it play the next words by itself
  if (!playing) playing = new Audio();
  playing.pause();
  playing.src = src;
  await playing.play();
}
// the first tap of the audio cards ("Слушать"): starts the player and the device's voice inside the tap, so the
// words that follow may sound without one (iOS keeps both silent until a tap has started them)
export function unlockAudio() {
  try {
    if (typeof Audio === "function") {
      if (!playing) playing = new Audio();
      playing.play()?.catch?.(() => {});
    }
    const synth = window.speechSynthesis;
    if (synth && typeof SpeechSynthesisUtterance === "function")
      synth.speak(new SpeechSynthesisUtterance(""));
  } catch {}
}
function speakSynth(text, slow) {
  try {
    const synth = window.speechSynthesis,
      u = new SpeechSynthesisUtterance(text);
    u.lang = "de-DE";
    if (slow) u.rate = 0.6;
    const voice = (synth.getVoices() || []).find((x) => /^de[-_]/i.test(x.lang));
    if (voice) u.voice = voice;
    synth.cancel();
    synth.speak(u);
  } catch {}
}
// the recording of `urlOf(voice)`; another voice than Thorsten falls back to his recording first, and
// without any the device's voice reads `text`
function speakWith(urlOf, text, slow, voice = 0) {
  playUrl(urlOf(voice))
    .catch((e) => {
      if (!voice) throw e;
      return playUrl(urlOf(0));
    })
    .catch(() => speakSynth(text, slow));
}
// `de` names the word; `text` is what the device's voice reads when there is no recording
const speak = (de, slow, ex, text, voice = 0) =>
  speakWith((vc) => audioUrl(de, slow, ex, vc), text || de, slow, voice);
const speakSay = (text, slow, voice = 0) => speakWith((vc) => sayUrl(text, slow, vc), text, slow, voice);
// the speaker: a line icon like the cross, the tick and the arrow of the round (an emoji looked different on
// every phone); null in the test DOM, which keeps only the ½ of slow
const speakerIcon = () => lineIcon("speaker", 24, 1.5);
// one button for both speeds and every voice: Thorsten, Thorsten slow, Kerstin, Kerstin slow, and round again.
// A tap plays what its icon shows (the speaker; with ½: slow), then the icon turns to the next one
function speedBtn(className, label, play, text) {
  let step = 0;
  const b = el("button", { type: "button", className });
  const paint = () => {
    const slow = step % 2 === 1,
      voice = VOICES[step >> 1];
    const ico = speakerIcon();
    if (ico) {
      // slow: the same speaker with a small ½ by it
      b.replaceChildren(ico, ...(slow ? [el("i", { className: "sb", textContent: "½" })] : []));
      if (text) b.append(" " + text);
    } else b.textContent = (slow ? "½" : "") + (text ? " " + text : "");
    const named = { label, voice: voice.name };
    b.setAttribute("aria-label", slow ? tr("audio.button.slow", named) : tr("audio.button", named));
  };
  b.onclick = () => {
    play(step % 2 === 1, step >> 1);
    step = (step + 1) % (VOICES.length * 2);
    paint();
  };
  paint();
  return b;
}
// The speaker's files of a word (both speeds, every voice) fetched ahead, when the word comes up: a tap then
// plays at once, inside the tap. Fetched only on the tap, the sound started after the download, outside it,
// and iOS kept it silent: the slow repeat (the second tap) was not heard
function preloadWord(de) {
  for (let voice = 0; voice < VOICES.length; voice++)
    for (const slow of [false, true]) {
      const url = audioUrl(de, slow, false, voice);
      if (!audioCache.has(url)) load(url).catch(() => {});
    }
}
// the word said once on its own, when it is the question (recog: verbs only, they have the recordings)
export const sayWord = (v) => {
  if (canSpeak() && v.sec === "inf") speak(v.de, false, false);
};
// the speaker in the corner of the word card: a tap plays the German word (verbs only: they have the recordings)
export function cardSpeak(v) {
  if (!canSpeak()) return null;
  if (hasSay(v)) {
    for (let voice = 0; voice < VOICES.length; voice++)
      for (const slow of [false, true]) {
        const url = sayUrl(said(v), slow, voice);
        if (!audioCache.has(url)) load(url).catch(() => {});
      }
    return speedBtn("cspeak", tr("audio.say", { word: v.show }), (slow, voice) =>
      speakSay(said(v), slow, voice),
    );
  }
  if (v.sec !== "inf") return null;
  preloadWord(v.de);
  return speedBtn("cspeak", tr("audio.say", { word: v.de }), (slow, voice) =>
    speak(v.de, slow, false, undefined, voice),
  );
}
// the word read aloud in the list of a block (verbs only: they have the recordings)
export const wordSpeak = (sec, v) =>
  !canSpeak()
    ? null
    : hasSay(v)
      ? speedBtn("wspeak", tr("audio.say", { word: v.show }), (slow, voice) => speakSay(said(v), slow, voice))
      : sec === "inf"
        ? speedBtn("wspeak", tr("audio.say", { word: v.de }), (slow, voice) =>
            speak(v.de, slow, false, undefined, voice),
          )
        : null;
// the example sentence read aloud (verbs only: they have the recordings)
export const exSpeak = (v) =>
  !canSpeak() || !v.sde
    ? null
    : hasSay(v)
      ? speedBtn("exspeak", tr("audio.sayExample"), (slow, voice) => speakSay(v.sde, slow, voice))
      : v.sec === "inf"
        ? speedBtn("exspeak", tr("audio.sayExample"), (slow, voice) => speak(v.de, slow, true, v.sde, voice))
        : null;
// the audio cards: the word said when it comes up, and again by the speaker (a second tap: slow). B2 has no
// recordings yet: the device's own voice reads it straight away
const noRecording = (v) => v.sec !== "inf" || v.level === "B2";
export const sayAudio = (v, slow = false, voice = 0) =>
  noRecording(v) ? speakSynth(v.de, slow) : speak(v.de, slow, false, undefined, voice);
export function audioSpeak(v) {
  if (!canSpeak()) return null;
  if (!noRecording(v)) preloadWord(v.de);
  return speedBtn("cspeak", tr("audio.repeat"), (slow, voice) => sayAudio(v, slow, voice));
}
