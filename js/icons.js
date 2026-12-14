// The line icons of the interface, drawn here: one stroke on a 24 grid, round ends, in the colour of the
// text around them (currentColor), so they look the same on every phone and follow the theme. The
// pictures of the words stay emoji: they are the content. null in the test DOM, which has no SVG.

import { svgEl } from "./util.js";

/** @typedef {[string, Record<string, string>]} Shape */
const iconPath = (d) => /** @type {Shape} */ (["path", { d }]);
const iconCircle = (cx, cy, r) =>
  /** @type {Shape} */ (["circle", { cx: String(cx), cy: String(cy), r: String(r) }]);

/** @type {Record<string, Shape[]>} */
const ICON_SHAPES = {
  // the round: leave, right, wrong, check
  x: [iconPath("M6 6l12 12M18 6 6 18")],
  ok: [iconPath("M5 12.5l4.5 4.5L19 7.5")],
  go: [iconPath("M5 12h14M13 6l6 6-6 6")],
  speaker: [
    iconPath("M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"),
    iconPath("M15.5 9a4 4 0 0 1 0 6"),
    iconPath("M18.5 6.5a7.5 7.5 0 0 1 0 11"),
  ],
  back: [iconPath("M19 12H5M11 6l-6 6 6 6")],
  next: [iconPath("m9.5 6 6 6-6 6")],
  prev: [iconPath("m14.5 6-6 6 6 6")],
  external: [
    iconPath("M14 4h6v6M20 4l-9 9"),
    iconPath("M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"),
  ],
  star: [iconPath("M12 3.3l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 17.1l-5.38 2.85 1.03-6L3.3 9.7l6-.9z")],
  lock: [
    ["rect", { x: "5", y: "11", width: "14", height: "9", rx: "2" }],
    iconPath("M8 11V8a4 4 0 0 1 8 0v3"),
  ],
  // the parts of speech
  verbs: [iconPath("M13 3 5 13.5h6L10 21l8-10.5h-6z")],
  nouns: [iconPath("M4 10.5 12 4l8 6.5"), iconPath("M6 9v11h12V9"), iconPath("M10 20v-5h4v5")],
  prep: [iconCircle(12, 12, 9), iconPath("m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z")],
  adj: [
    iconPath(
      "M12 3a9 9 0 0 0 0 18c1.2 0 1.6-.9 1.6-1.6 0-1-.9-1.4-.9-2.3 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z",
    ),
    iconCircle(7.5, 11, 0.6),
    iconCircle(10.5, 7.5, 0.6),
    iconCircle(15, 7.5, 0.6),
  ],
  person: [iconCircle(12, 8, 4), iconPath("M4.5 20.5a7.5 7.5 0 0 1 15 0")],
  num: [iconPath("M5 9h14M5 15h14M10 4 8 20M16 4l-2 16")],
  clock: [iconCircle(12, 12, 9), iconPath("M12 7v5l3.5 2")],
  link: [
    iconPath("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"),
    iconPath("M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"),
  ],
  // the topics
  history: [
    iconPath("M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"),
    iconPath("M3.5 3.5v5h5"),
    iconPath("M12 8v4.5l3 2"),
  ],
  type: [iconPath("M5 7V5h14v2M12 5v14M9 19h6")],
  people: [
    iconCircle(9, 8, 3.5),
    iconPath("M2.5 20a6.5 6.5 0 0 1 13 0"),
    iconPath("M15.5 4.6a3.5 3.5 0 0 1 0 6.8"),
    iconPath("M18 14a6.5 6.5 0 0 1 3.5 6"),
  ],
  tag: [iconPath("M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z"), iconCircle(8, 8, 1.2)],
  trend: [iconPath("M3 17l6-6 4 4 8-8"), iconPath("M15 7h6v6")],
  key: [iconCircle(8, 15, 4), iconPath("M11 12l9-9M16.5 6.5l2.5 2.5M14 9l2 2")],
  hand: [
    iconPath("M8 13V5.5a1.5 1.5 0 0 1 3 0V11"),
    iconPath("M11 10V4.5a1.5 1.5 0 0 1 3 0V11"),
    iconPath(
      "M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a7 7 0 0 1-7 7h-.5a6.5 6.5 0 0 1-5.3-2.8L2.8 15a1.6 1.6 0 0 1 2.6-1.8L8 15.5",
    ),
  ],
  bag: [iconPath("M5 8h14l-1 12.5H6z"), iconPath("M9 8V6.5a3 3 0 0 1 6 0V8")],
  question: [
    iconCircle(12, 12, 9),
    iconPath("M9.5 9.3a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.4"),
    iconPath("M12 17h.01"),
  ],
};

/**
 * @param {string} name one of ICON_SHAPES
 * @param {number} [size] px
 * @param {number} [width] the stroke
 * @param {boolean} [filled] the shape filled in the same colour (a star that is on)
 */
export const lineIcon = (name, size = 24, width = 2, filled = false) =>
  svgEl(
    {
      viewBox: "0 0 24 24",
      width: String(size),
      height: String(size),
      fill: filled ? "currentColor" : "none",
      stroke: "currentColor",
      "stroke-width": String(width),
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    ICON_SHAPES[name] ?? [],
  );

/**
 * The icon in place of the text of a node (a button keeps its text in the test DOM, where there is no SVG)
 * @template {HTMLElement} T
 * @param {T} node
 * @param {string} name
 * @param {number} [size]
 * @param {number} [width]
 * @returns {T}
 */
export function withIcon(node, name, size, width) {
  const i = lineIcon(name, size, width);
  if (i) node.replaceChildren(i);
  return node;
}

// the stars of the favourites: ☆ an outline, ★ filled, ★★ two smaller filled ones in the room of one;
// null in the test DOM
/**
 * @param {number} level 0, 1 or 2
 * @param {number} [size] px of one star
 */
export function starIcons(level, size = 24) {
  if (level < 2) {
    const one = lineIcon("star", size, 1.6, level === 1);
    return one ? [one] : null;
  }
  const a = lineIcon("star", Math.round(size * 0.68), 1.6, true),
    b = lineIcon("star", Math.round(size * 0.68), 1.6, true);
  return a && b ? [a, b] : null;
}

// the stars written in text ("★ Все · 56", "★★ werden", "звёздочкой ☆"): each one becomes our star icon, as
// big as the letters around it, so every star of the app is the same. Run on what was just drawn; the
// test DOM (no SVG, no TreeWalker) keeps the characters
const STAR_PART = /(★★|★|☆)/;
/** @param {Node | null | undefined} root */
export function starify(root) {
  if (!root || typeof document.createTreeWalker !== "function" || !lineIcon("star")) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  /** @type {Text[]} */
  const hits = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    if (/[★☆]/.test(n.nodeValue ?? "")) hits.push(/** @type {Text} */ (n));
  for (const t of hits)
    t.replaceWith(
      ...(t.nodeValue ?? "")
        .split(STAR_PART)
        .filter(Boolean)
        .map((part) => {
          const level = ["☆", "★", "★★"].indexOf(part);
          if (level < 0) return part;
          const span = document.createElement("span");
          span.className = "istar" + (level === 2 ? " two" : "");
          span.append(...(starIcons(level, 16) ?? []));
          return span;
        }),
    );
}
