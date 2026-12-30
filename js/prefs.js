// Display and behaviour settings (saved in localStorage) and their cards in the settings.

import { LANG, LANGS, LANG_KEY, tr } from "./i18n.js";
import { render } from "./main.js";
import { btn, el, svgEl } from "./util.js";

export let updFavCard = () => {};
export function setUpdFavCard(v) {
  updFavCard = v;
}

export const selected = {
  inf: null,
  per: null,
  prat: null,
  perf: null,
  prep: null,
  noun: null,
  plur: null,
  adj: null,
  comp: null,
  modal: null,
  ppers: null,
  pposs: null,
  wfrag: null,
  num: null,
  adv: null,
  conj: null,
};
export let auto = true;
try {
  auto = localStorage.getItem("autoNext") !== "0";
} catch {}
function autoToggle() {
  const box = el("input", { type: "checkbox", id: "auto", checked: auto });
  box.onchange = () => {
    auto = box.checked;
    try {
      localStorage.setItem("autoNext", auto ? "1" : "0");
    } catch {}
  };
  return el("label", { className: "auto" }, box, el("span", { textContent: tr("prefs.autoNext") }));
}
// the pronunciation (IPA) of the German word: always shown (there used to be a switch; a saved "off" is
// no longer read)
export const ipaOf = (v) => (v.ipa ? "[" + v.ipa + "]" : "");
export const ipaEl = (v) => (ipaOf(v) ? el("div", { className: "ipa", textContent: ipaOf(v) }) : null);
// text size in rounds: the word and the answers (options, field, umlaut keys) together
/** @type {[string, string, number, number][]} key, name, size of the word, size of the answer */
const SIZES = [
  ["xxs", tr("prefs.size.xxs"), 18, 12],
  ["xxs2", tr("prefs.size.xxs2"), 20, 14],
  ["xs", tr("prefs.size.xs"), 22, 16],
  ["sm", tr("prefs.size.sm"), 25, 18],
  ["s", tr("prefs.size.s"), 28, 20],
  ["m", tr("prefs.size.m"), 32, 24],
  ["l", tr("prefs.size.l"), 36, 28],
];
/** @type {string} */
let size = "s";
try {
  size = localStorage.getItem("size") || "s";
} catch {}
// the chosen size; the usual one when nothing (or something unknown) is saved
const sizeOf = () => SIZES.find((x) => x[0] === size) || SIZES.find((x) => x[0] === "s") || SIZES[0];
function applySize() {
  const z = sizeOf();
  const st = document.documentElement?.style;
  if (!st?.setProperty) return;
  st.setProperty("--fs-word", z[2] + "px");
  st.setProperty("--fs-answer", z[3] + "px");
}
applySize();
function sizeSetting() {
  const row = el("div", { className: "segc" });
  // seven steps do not fit as words on a phone: each button is "Aa" in its own size
  SIZES.forEach(([k, t], i) => {
    const x = btn(tr("prefs.size.sample"), () => {
      size = k;
      try {
        localStorage.setItem("size", k);
      } catch {}
      applySize();
      render();
    });
    x.setAttribute("aria-pressed", String(size === k));
    x.setAttribute("aria-label", t);
    x.title = t;
    x.style.fontSize = 12 + i * 2 + "px";
    row.append(x);
  });
  const z = sizeOf();
  return el(
    "div",
    { className: "sizes" },
    el(
      "span",
      {},
      tr("prefs.size"),
      el("small", {
        className: "mute",
        textContent: tr("prefs.size.px", { name: z[1], word: z[2], answer: z[3] }),
      }),
    ),
    row,
  );
}
// a small flag by each language, drawn here: Windows shows no flag emoji. 18 × 12; English has the British one
/** @type {Record<string, [string, Record<string, string>][]>} */
const FLAGS = {
  ru: [
    ["path", { d: "M0 0h18v4H0z", fill: "#fff" }],
    ["path", { d: "M0 4h18v4H0z", fill: "#0039a6" }],
    ["path", { d: "M0 8h18v4H0z", fill: "#d52b1e" }],
  ],
  en: [
    ["path", { d: "M0 0h18v12H0z", fill: "#012169" }],
    ["path", { d: "M0 0l18 12M18 0L0 12", stroke: "#fff", "stroke-width": "2.6" }],
    ["path", { d: "M0 0l18 12M18 0L0 12", stroke: "#c8102e", "stroke-width": "1" }],
    ["path", { d: "M9 0v12M0 6h18", stroke: "#fff", "stroke-width": "4" }],
    ["path", { d: "M9 0v12M0 6h18", stroke: "#c8102e", "stroke-width": "2.2" }],
  ],
};
const flag = (code) =>
  FLAGS[code] ? svgEl({ class: "flag", viewBox: "0 0 18 12", "aria-hidden": "true" }, FLAGS[code]) : null;
// the language of the interface and of the translations, each named in itself; the page loads anew in it
export function langCard(langs = LANGS) {
  const row = el("div", { className: "segc" });
  for (const code of langs) {
    const name = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
    const x = btn(name.charAt(0).toLocaleUpperCase(code) + name.slice(1), () => {
      if (code === LANG) return;
      try {
        localStorage.setItem(LANG_KEY, code);
      } catch {
        return; // nothing can be saved: the page would come back as it is
      }
      location.reload();
    });
    x.lang = code;
    const f = flag(code);
    if (f) x.prepend(f);
    x.setAttribute("aria-pressed", String(code === LANG));
    row.append(x);
  }
  return el("div", { className: "card lst" }, el("div", { className: "sizes" }, row));
}
export const toggles = () =>
  el(
    "div",
    { className: "setts" },
    // only when there is a language to choose
    ...(LANGS.length > 1
      ? [el("div", { className: "sec", textContent: tr("prefs.language") }), langCard()]
      : []),
    el("div", { className: "sec", textContent: tr("prefs.text") }),
    el("div", { className: "card lst" }, sizeSetting()),
    el("div", { className: "sec", textContent: tr("prefs.training") }),
    el("div", { className: "card lst" }, autoToggle()),
  );
