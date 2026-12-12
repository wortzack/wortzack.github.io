// Speaking a word or an example: the recording, or the device's own voice as a fallback.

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
// audio/<word>.mp3, audio/slow/…; the example sentence of the word: audio/ex/<word>.mp3, audio/ex/slow/…
const audioUrl = (de, slow, ex) =>
  "audio/" + (ex ? "ex/" : "") + (slow ? "slow/" : "") + audioName(de) + ".mp3";
const warmed = new Set();
// The recordings of a round's words are fetched when it starts: the service worker keeps them,
// so the round can be heard without a network too (about 30 KB a word, in four files).
// Not on a metered connection, and not without the worker: nothing would keep them.
export function warmAudio(items) {
  const nav = window.navigator;
  if (!nav?.serviceWorker?.controller) return;
  if (nav.onLine === false || nav.connection?.saveData) return;
  for (const v of items)
    if (v.sec === "inf")
      for (const [slow, ex] of [
        [false, false],
        [false, true],
        [true, false],
        [true, true],
      ]) {
        const url = audioUrl(v.de, slow, ex);
        if (warmed.has(url)) continue;
        warmed.add(url);
        fetch(url).catch(() => warmed.delete(url));
      }
}
async function playWord(de, slow, ex) {
  const url = audioUrl(de, slow, ex);
  let src = audioCache.get(url);
  if (!src) {
    // fetched as a whole (not as a media stream): the service worker answers it offline too
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + " " + r.status);
    src = URL.createObjectURL(await r.blob());
    audioCache.set(url, src);
  }
  if (playing) playing.pause();
  playing = new Audio(src);
  await playing.play();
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
// `de` names the word; `text` is what the device's voice reads when there is no recording
function speak(de, slow, ex, text) {
  playWord(de, slow, ex).catch(() => speakSynth(text || de, slow));
}
// one button for both speeds: a tap plays at the speed its icon shows, then the icon turns to the other one
function speedBtn(className, label, play, text) {
  let slow = false;
  const b = el("button", { type: "button", className });
  const paint = () => {
    b.textContent = (slow ? "🐢" : "🔊") + (text ? " " + text : "");
    b.setAttribute("aria-label", slow ? label + " медленно" : label);
  };
  b.onclick = () => {
    play(slow);
    slow = !slow;
    paint();
  };
  paint();
  return b;
}
// the word said once on its own, when it is the question (recog: verbs only, they have the recordings)
export const sayWord = (v) => {
  if (canSpeak() && v.sec === "inf") speak(v.de, false, false);
};
// the speaker in the corner of the word card: a tap plays the German word (verbs only: they have the recordings)
export const cardSpeak = (v) =>
  canSpeak() && v.sec === "inf"
    ? speedBtn("cspeak", "Произнести: " + v.de, (slow) => speak(v.de, slow, false))
    : null;
// the word read aloud in the list of a block (verbs only: they have the recordings)
export const wordSpeak = (sec, v) =>
  canSpeak() && sec === "inf"
    ? speedBtn("wspeak", "Произнести: " + v.de, (slow) => speak(v.de, slow, false))
    : null;
// the example sentence read aloud (verbs only: they have the recordings)
export const exSpeak = (v) =>
  canSpeak() && v.sec === "inf"
    ? speedBtn("exspeak", "Произнести пример", (slow) => speak(v.de, slow, true, v.sde))
    : null;
