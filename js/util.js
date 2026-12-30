// Small helpers: DOM, text normalisation, the status line.

/**
 * An element of the page by its id; `$("x")` is typed as HTMLElement, cast it where more is known.
 * @param {string} id
 * @returns {HTMLElement}
 */
export const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/**
 * A text field by its id; null when it is not on the screen.
 * @param {string} id
 * @returns {HTMLInputElement | null}
 */
export const field = (id) => /** @type {HTMLInputElement | null} */ (document.getElementById(id));
/**
 * An element with properties (assigned as they are) and children (nothing for null, undefined, false).
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, any> | null} [props]
 * @param {...(Node | string | null | undefined | false)} kids
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  Object.assign(e, props || {});
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}
// focus on the redrawn screen, given only once it is finished (classes, scroll): a focus() while it is
// being built can make the browser paint it half-done, and it did, as a blink on every answer
/** @type {[HTMLElement, FocusOptions | undefined] | null} */
let focusNext = null;
export const focusLater = (e, opts) => {
  focusNext = e ? [e, opts] : null;
};
export function takeFocus() {
  const f = focusNext;
  focusNext = null;
  f?.[0].focus?.(f[1]);
}
// the colour of a noun's gender, as a class: der blue, die red, das green. Only a singular with its article
// gets one (a plural is always die, whatever the gender); none before the answer, where it would tell it
export const genderClass = (art) => (art === "der" || art === "die" || art === "das" ? "g-" + art : "");
/** the gender class of a round's item: the nouns of "С артиклем" */
export const genderOf = (v) => (v?.sec === "noun" ? genderClass(v.art) : "");
export const btn = (text, fn, cls) =>
  el("button", { type: "button", textContent: text, onclick: fn, className: cls || "" });
export const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
export const plain = (s) =>
  norm(s).replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
// in "Лица" a leading pronoun is allowed: "ich gehe" counts as "gehe"
export const strip = (v, t) =>
  v.sec === "plur"
    ? norm(t).replace(/^(die\s+)?/, "die ")
    : v.sec === "per" || v.sec === "perf" || v.sec === "prat"
      ? norm(t).replace(/^(ich|du|er\/sie\/es|er|sie|es|wir|ihr)\s+/, "")
      : norm(t);
export function setStatus(t) {
  const e = $("status");
  const msg = t === "Статистика сохраняется." ? "" : t;
  e.textContent = msg;
  e.hidden = !msg;
  e.className = "fb mid";
}
// An SVG drawn with DOM calls, not parsed from text: no HTML is ever built from strings.
// `shapes` are [tag, attributes] pairs. Without createElementNS (the stand-in DOM of the tests): null.
export function svgEl(attrs, shapes) {
  if (!document.createElementNS) return null;
  const node = (tag, a) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(a)) n.setAttribute(k, v);
    return n;
  };
  const svg = node("svg", attrs);
  for (const [tag, a] of shapes) svg.append(node(tag, a));
  return svg;
}
// the order of .sort() without an argument (by UTF-16 code), said out loud: numbers and strings alike
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
