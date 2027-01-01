// The card of one favourite word: a sheet from the bottom with its meaning, example and progress,
// and its stars, to change or take away without opening its block.

import { tr } from "./i18n.js";
import { cardSpeak, exSpeak } from "./audio.js";
import { HINT_MAX, LEARN } from "./config.js";
import { ITEMS } from "./data.js";
import { ipaOf } from "./prefs.js";
import { favLevel, ownHint, setFav, setOwnHint, stats } from "./progress.js";
import { lineIcon, starIcons, withIcon } from "./icons.js";
import { $, el, genderOf } from "./util.js";

// the sections made of verbs keep one list of favourites and their numbers in "inf"
const VERB_SECS = new Set(["inf", "per", "prat", "perf"]);
const STARS = [
  [tr("wordsheet.star.none"), tr("star.remove")],
  ["★", tr("wordsheet.star.one")],
  ["★★", tr("wordsheet.star.two")],
];
/** @type {HTMLElement | null} */
let back = null;
let backN = 0;
/** @type {((e: KeyboardEvent) => void) | null} */
let onKey = null;
/** @type {(() => void) | null} saves the cue being typed, if it has not been saved yet */
let hintPending = null;

export function closeWordSheet() {
  const host = $("wsheet");
  if (!host || host.hidden) return;
  hintPending?.();
  hintPending = null;
  host.hidden = true;
  host.textContent = "";
  if (onKey) document.removeEventListener?.("keydown", onKey);
  onKey = null;
  // the word's button, or the one that took its place when the list was drawn anew with new stars
  let b = back;
  // (or, when it is no longer shown, the list itself)
  if (b && b.isConnected === false)
    b =
      document.querySelector?.(`.fchip[data-n="${backN}"]`) ??
      document.querySelector?.(".favc button") ??
      null;
  back = null;
  b?.focus?.();
}

// learned: LEARN correct answers in a row in "Spelling"; until then how many of them (one: what is needed)
function progressLine(sec, key) {
  const x = stats(sec)[key];
  if (!x?.seen) return el("p", { className: "wsprog mute", textContent: tr("wordsheet.never") });
  if (x.streak >= LEARN)
    return el("p", { className: "wsprog good" }, lineIcon("ok", 18, 2.6) || "", tr("wordsheet.learned"));
  if (LEARN === 1)
    return el("p", {
      className: "wsprog mute",
      textContent: tr("wordsheet.notLearned"),
    });
  const dots = Array.from({ length: LEARN }, (_, i) => i).map((i) =>
    el("i", { className: i < x.streak ? "f" : "" }),
  );
  const p = el(
    "p",
    { className: "wsprog mute" },
    el("span", { className: "wsdots", ariaHidden: "true" }, ...dots),
    tr("wordsheet.streak", { n: x.streak, all: LEARN }),
  );
  return p;
}

// "My hint": the learner's own cue for the word; saved a moment after the typing stops, when the field
// is left and when the card closes. In a round it opens under the word, on "My hint"
function hintBox(n, sec) {
  const area = el("textarea", {
    id: "wshint",
    className: "wshint",
    rows: 2,
    maxLength: HINT_MAX,
    placeholder: tr("own.placeholder"),
    value: ownHint(n, sec),
  });
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const keep = () => {
    clearTimeout(timer);
    hintPending = null;
    setOwnHint(n, sec, area.value);
  };
  area.oninput = () => {
    clearTimeout(timer);
    hintPending = keep;
    timer = setTimeout(keep, 800);
  };
  area.onchange = keep;
  return el(
    "div",
    { className: "wshintbox" },
    el("label", { htmlFor: "wshint", textContent: tr("own.title") }),
    area,
    el("small", {
      className: "mute",
      textContent: tr("own.why"),
    }),
  );
}

/**
 * @param {Item} w the word as its favourites list has it
 * @param {string} sec the section the list belongs to
 * @param {() => void} changed after the stars change: redraws the list
 */
export function openWordSheet(w, sec, changed) {
  const host = $("wsheet");
  if (!host) return;
  hintPending?.();
  hintPending = null;
  const verb = VERB_SECS.has(sec);
  // a word of a block or a favourite: always one of those shown
  const v = verb ? /** @type {Item} */ (ITEMS.inf.find((x) => x.n === w.n)) : w;
  const statSec = verb ? "inf" : sec;
  back = /** @type {HTMLElement | null} */ (document.activeElement);
  backN = w.n;
  const close = withIcon(
    el("button", { type: "button", className: "wsclose", textContent: "✕" }),
    "x",
    20,
    2.4,
  );
  close.setAttribute("aria-label", tr("wordsheet.close"));
  close.onclick = closeWordSheet;
  const btns = STARS.map(([text, label], i) => {
    const b = el("button", { type: "button", textContent: text });
    const ico = starIcons(i, 17);
    if (ico) b.replaceChildren(...ico, ...(i === 0 ? [" " + tr("wordsheet.star.noneWord")] : []));
    b.setAttribute("aria-label", label);
    b.onclick = () => {
      setFav(w.n, sec, i);
      paint();
      changed();
    };
    return b;
  });
  const paint = () => {
    const k = favLevel(w.n, sec);
    btns.forEach((b, i) => {
      b.className = i === k ? "on" : "";
      b.setAttribute("aria-pressed", String(i === k));
    });
  };
  const stars = el("div", { className: "wsstars" }, ...btns);
  paint();
  const title = el("h2", { id: "wstitle", lang: "de", className: genderOf(v), textContent: v.de });
  const sheet = el(
    "div",
    { className: "wsheet" },
    el(
      "div",
      { className: "wshead" },
      el("div", { className: "pic", ariaHidden: "true", textContent: v.pic || "🙂" }),
      el(
        "div",
        { className: "wsword" },
        title,
        ipaOf(v) ? el("small", { className: "ipa", textContent: ipaOf(v) }) : null,
      ),
      cardSpeak(v),
      close,
    ),
    el("p", { className: "wsru", textContent: v.mean }),
    v.sde
      ? el(
          "div",
          { className: "wsex" },
          el(
            "div",
            {},
            el("p", { lang: "de", textContent: v.sde }),
            el("p", { className: "mute", textContent: v.smean }),
          ),
          exSpeak(v),
        )
      : null,
    progressLine(statSec, v.key),
    hintBox(w.n, sec),
    stars,
  );
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "wstitle");
  const dim = el("div", { className: "wsdim" });
  dim.onclick = closeWordSheet;
  host.textContent = "";
  host.append(dim, sheet);
  host.hidden = false;
  onKey = (e) => {
    if (e.key === "Escape") closeWordSheet();
  };
  document.addEventListener("keydown", onKey);
  close.focus?.();
}
