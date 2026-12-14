// Display and behaviour settings (saved in localStorage) and their cards in the settings.

import { render } from "./main.js";
import { round } from "./state.js";
import { btn, el, field } from "./util.js";

export let updFavCard = () => {};
export function setUpdFavCard(v) {
  updFavCard = v;
}

export const selected = {
  inf: null,
  per: null,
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
  return el(
    "label",
    { className: "auto" },
    box,
    el("span", { textContent: "Сразу дальше, если ответ верный" }),
  );
}
let showEn = false;
try {
  showEn = localStorage.getItem("en") === "1";
} catch {}
function enToggle() {
  const box = el("input", { type: "checkbox", id: "en", checked: showEn });
  box.onchange = () => {
    showEn = box.checked;
    try {
      localStorage.setItem("en", showEn ? "1" : "0");
    } catch {}
    const a = field("answer"),
      t = a ? a.value : "";
    render();
    const b = field("answer");
    if (b && t && !round?.result) b.value = t;
  };
  return el(
    "label",
    { className: "auto" },
    box,
    el("span", { textContent: "Показывать английский перевод" }),
  );
}
// the pronunciation (IPA) of the German word: always shown (there used to be a switch; a saved "off" is
// no longer read)
export const ipaOf = (v) => (v.ipa ? "[" + v.ipa + "]" : "");
export const ipaEl = (v) => (ipaOf(v) ? el("div", { className: "ipa", textContent: ipaOf(v) }) : null);
// line under the Russian word: English only when switched on
export const subText = (v) =>
  ["inf", "prep", "noun", "adj", "wfrag"].includes(v.sec)
    ? showEn
      ? v.en
      : ""
    : showEn
      ? v.sub
      : v.sub.replace(" (" + v.en + ")", "");
export let showExBtn = false;
try {
  showExBtn = localStorage.getItem("exbtn") === "1";
} catch {}
function exToggle() {
  const box = el("input", { type: "checkbox", id: "exbtn", checked: showExBtn });
  box.onchange = () => {
    showExBtn = box.checked;
    try {
      localStorage.setItem("exbtn", showExBtn ? "1" : "0");
    } catch {}
    const a = field("answer"),
      t = a && round && !round.result ? a.value : "";
    render();
    const b = field("answer");
    if (b && t) b.value = t;
  };
  return el("label", { className: "auto" }, box, el("span", { textContent: "Кнопка «Пример предложения»" }));
}
// text size in rounds: the word and the answers (options, field, umlaut keys) together
/** @type {[string, string, number, number][]} key, name, size of the word, size of the answer */
const SIZES = [
  ["xxs", "Крошечный", 18, 12],
  ["xxs2", "Очень мелкий", 20, 14],
  ["xs", "Мелкий", 22, 16],
  ["sm", "Мельче", 25, 18],
  ["s", "Обычный", 28, 20],
  ["m", "Крупнее", 32, 24],
  ["l", "Крупный", 36, 28],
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
  // seven steps do not fit as words on a phone: each button is "Аа" in its own size
  SIZES.forEach(([k, t], i) => {
    const x = btn("Аа", () => {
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
      "Размер текста в упражнениях",
      el("small", {
        className: "mute",
        textContent: z[1] + ": слово " + z[2] + " px, ответы " + z[3] + " px",
      }),
    ),
    row,
  );
}
export const toggles = () =>
  el(
    "div",
    { className: "setts" },
    el("div", { className: "sec", textContent: "Текст" }),
    el("div", { className: "card lst" }, sizeSetting()),
    el("div", { className: "sec", textContent: "Тренировка" }),
    el("div", { className: "card lst" }, autoToggle(), enToggle()),
    el("div", { className: "sec", textContent: "Примеры" }),
    el("div", { className: "card lst" }, exToggle()),
  );
