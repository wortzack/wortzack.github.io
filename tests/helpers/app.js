"use strict";
// Loads the app script from index.html into Node with a minimal DOM stub.
// The returned `scope` reads and writes the app's top-level variables:
//   const app = await loadApp(); app.scope.go("inf"); app.scope.round.i
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const HTML_PATH = path.join(ROOT, "index.html");

function readHtml() {
  return fs.readFileSync(HTML_PATH, "utf8");
}

/** a word list from data/, as the page fetches it */
function readData(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "data", file), "utf8"));
}

const JS_DIR = path.join(ROOT, "js");
const IMPORT = /^import\s*\{[^}]*\}\s*from\s*"\.\/([\w-]+)\.js";?[ \t]*$/gm;

/** the modules reachable from js/main.js, in the order a browser runs them (dependencies first) */
function moduleOrder(entry = "main") {
  const seen = new Set(),
    order = [];
  const visit = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    const text = fs.readFileSync(path.join(JS_DIR, name + ".js"), "utf8");
    for (const m of text.matchAll(IMPORT)) visit(m[1]);
    order.push(name);
  };
  visit(entry);
  return order;
}

/**
 * The app as one script: the modules of js/ joined in running order, imports dropped, `export` removed.
 * Every name is unique across the modules (they used to be one script), so one scope is enough
 * and the tests can read and set the app's variables from outside.
 */
function appSource({ unlock }) {
  let js = moduleOrder()
    .map((name) =>
      fs
        .readFileSync(path.join(JS_DIR, name + ".js"), "utf8")
        .replace(IMPORT, "")
        .replace(/^export (?=(async function|function|const|let|var)\b)/gm, ""),
    )
    .join("\n");
  if (unlock) {
    const locked = /const LOCKED\s*=\s*\{[^}]*\};?/;
    if (!locked.test(js)) throw new Error("js/config.js: LOCKED declaration not found");
    js = js.replace(locked, "const LOCKED = {};");
  }
  return js;
}

class FakeElement {
  constructor(tag) {
    this.tag = tag;
    this.kids = [];
    this.className = "";
    this.attrs = {};
    this.disabled = false;
    this.hidden = false;
    this.value = "";
    this._t = "";
    // like the CSSOM: custom properties are kept as the style attribute reads them
    this.style = {
      setProperty: (k, v) => {
        this.attrs.style = (this.attrs.style || "") + `${k}: ${v};`;
      },
    };
  }
  append(...kids) {
    for (const k of kids) {
      // a browser writes null, undefined or false out as text ("null"): never meant
      if (k === null || k === undefined || k === false) throw new Error("append(" + k + ")");
      this.kids.push(typeof k === "string" ? FakeElement.text(k) : k);
    }
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? "";
  }
  set textContent(v) {
    this._t = String(v);
    this.kids = [];
  }
  get textContent() {
    return this._t;
  }
  focus() {}
  select() {}
  // the field's text: a letter goes in at the end (where the caret is after typing)
  setRangeText(t) {
    this.value = (this.value ?? "") + t;
  }
  click() {
    if (!this.disabled && this.onclick) this.onclick();
  }
  static text(s) {
    const t = new FakeElement("#text");
    t._t = s;
    return t;
  }
}

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

const brokenStorage = {
  getItem() {
    throw new Error("storage blocked");
  },
  setItem() {
    throw new Error("storage blocked");
  },
  removeItem() {},
};

function walk(node, out = []) {
  if (node instanceof FakeElement) {
    out.push(node);
    for (const k of node.kids) walk(k, out);
  }
  return out;
}

/**
 * Puts the page's globals (a minimal DOM, fetch for data/*.json, localStorage) into globalThis
 * and returns the element with id "view" and the table of elements by id.
 */
function installGlobals({ storage = new MemoryStorage(), serve = (_file, data) => data } = {}) {
  const ids = {};
  const view = new FakeElement("div");
  ids.view = view;
  // the listeners of the page: a test can fire them (popstate: the browser's back)
  globalThis.window = {
    _on: {},
    addEventListener(t, f) {
      if (!this._on[t]) this._on[t] = [];
      this._on[t].push(f);
    },
  };
  globalThis.document = {
    createElement: (t) => new FakeElement(t),
    getElementById: (id) => {
      if (!ids[id]) ids[id] = new FakeElement("x");
      return ids[id];
    },
    addEventListener() {},
    querySelectorAll: () => [],
  };
  // the page fetches data/*.json; here they are read from disk
  // `serve` can change what a fetch returns, as an old cached copy would
  globalThis.fetch = async (url, opts = {}) => {
    const file = path.join(ROOT, String(url));
    if (!fs.existsSync(file)) return { ok: false, status: 404 };
    return {
      ok: true,
      status: 200,
      json: async () => serve(String(url), JSON.parse(fs.readFileSync(file, "utf8")), opts.cache),
    };
  };
  if (storage) globalThis.localStorage = storage;
  else delete globalThis.localStorage;
  return { ids, view };
}

/**
 * @param {object} [opts]
 * @param {boolean} [opts.unlock=true]  open the sections hidden behind LOCKED
 * @param {object|null} [opts.storage]  localStorage stand-in; null = no storage at all
 * @param {boolean} [opts.signedIn=true]  act as a signed-in user (favourites are only for them)
 */
async function loadApp({
  unlock = true,
  signedIn = true,
  storage = new MemoryStorage(),
  serve = (_file, data) => data,
} = {}) {
  const { ids, view } = installGlobals({ storage, serve });

  // eval inside the function body sees the app's top-level const/let
  // the page is a module that waits for its data at the top level: run it as an async function
  const AsyncFunction = (async () => {}).constructor;
  const run = await new AsyncFunction(
    '"use strict";\n' + appSource({ unlock }) + "\n;return (code) => eval(code);",
  )();
  const scope = new Proxy(
    {},
    {
      get: (_, name) => run(name),
      set: (_, name, value) => {
        run(`(v) => { ${name} = v; }`)(value);
        return true;
      },
    },
  );
  await new Promise((r) => setTimeout(r, 0));
  if (signedIn) scope.cloudUser = { uid: "test-user", name: "", email: "" };

  const nodes = () => walk(view);
  const buttons = () => nodes().filter((e) => e.tag === "button");
  return {
    run,
    scope,
    ids,
    view,
    storage,
    nodes,
    buttons,
    /** all text on screen, joined */
    text: () =>
      nodes()
        .map((e) => e._t)
        .join(" | "),
    /** first button whose own text, or the text of a child, starts with `prefix` */
    button: (prefix) => buttons().find((b) => walk(b).some((e) => e._t.startsWith(prefix))),
    byClass: (cls) => nodes().filter((e) => e.className === cls),
    /** the text and the elements of a part of the page outside the view (a sheet over it) */
    textOf: (node) =>
      walk(node)
        .map((e) => e._t)
        .join(" | "),
    within: (node, cls) => walk(node).filter((e) => e.className === cls || e.tag === cls),
    /** first option button in a choice/spelling round */
    firstOption: () => nodes().find((e) => /^opts\b/.test(e.className)).kids[0],
  };
}

/**
 * Answers the current round to the end, always correctly unless `typed` says otherwise.
 * `typed(item)` returns the text to type in the "type" mode (default: the right answer).
 * `limit` stops after that many questions.
 */
function playRound(app, { typed = (item) => item.de, limit = Infinity } = {}) {
  const s = app.scope;
  let count = 0;
  while (s.round.i < s.round.list.length && count < limit) {
    const mode = s.round.mode;
    if (mode === "audio") {
      if (app.buttons().some((b) => b.textContent === "Слушать")) app.button("Слушать").click();
      app
        .buttons()
        .find((b) => b.textContent === "Знаю")
        .click();
      app.button("Дальше").click();
    } else if (mode === "cards") {
      app.button("Показать").click();
      app.button("Знал").click();
    } else if (mode === "choice" || mode === "recog") {
      app.firstOption().click();
      app.button("Дальше").click();
    } else {
      s.answer(typed(s.round.list[s.round.i]));
      s.next();
    }
    count++;
  }
}

// the order of .sort() without an argument, said out loud
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
module.exports = {
  cmp,
  readHtml,
  readData,
  moduleOrder,
  installGlobals,
  loadApp,
  playRound,
  MemoryStorage,
  brokenStorage,
  walk,
};
