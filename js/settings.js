// The settings screen: moving progress, sources.

import { LEVELS } from "./config.js";
import { gaOn, statsToggle } from "./analytics.js";
import { accountCard, cloudUser } from "./cloud.js";
import { POS, pageTop } from "./home.js";
import { LANG, tr, trNodes, docPage } from "./i18n.js";
import { go, render } from "./main.js";
import { toggles } from "./prefs.js";
import { backFromSet, local, round, rounds } from "./state.js";
import { exportData, importData } from "./store.js";
import { withIcon } from "./icons.js";
import { btn, el } from "./util.js";

// ---- moving progress: clipboard (two taps), a file, or text by hand
// on the iPhone the home screen app and Safari keep separate storage
const standalone = () =>
  !!(window.matchMedia?.("(display-mode: standalone)").matches || window.navigator?.standalone);
function importText(text, say) {
  const n = importData(String(text || "").trim());
  if (n < 0) return say(tr("move.import.bad"));
  if (!n) return say(tr("move.import.empty"));
  say(tr("move.import.done", { n }));
  if (typeof render === "function") setTimeout(render, 900);
}
function dataCard() {
  const msg = el("div", { className: "m", role: "status" });
  const say = (t) => {
    msg.textContent = t;
  };
  const ta = el("textarea", {
    className: "dbox",
    rows: 5,
    placeholder: tr("move.field"),
    spellcheck: false,
  });
  const hand = el("details", { className: "more" }),
    handSum = el("summary", {}, el("span", { textContent: tr("move.byHand") }));
  hand.append(
    handSum,
    el(
      "div",
      {},
      ta,
      el(
        "div",
        { className: "acts" },
        btn(tr("move.load"), () => importText(ta.value, say)),
      ),
    ),
  );
  const byHand = (text, note) => {
    hand.open = true;
    if (text) {
      ta.value = text;
      ta.select?.();
    } else ta.focus?.();
    say(note);
  };
  const clip = window.navigator?.clipboard;
  const copy = btn(
    tr("move.copy"),
    () => {
      const text = exportData();
      if (!clip?.writeText) return byHand(text, tr("move.copy.failed"));
      clip.writeText(text).then(
        () => say(tr("move.copy.done")),
        () => byHand(text, tr("move.copy.failed")),
      );
    },
    "primary",
  );
  const paste = btn(tr("move.paste"), () => {
    if (!clip?.readText) return byHand("", tr("move.paste.byHand"));
    clip.readText().then(
      (t) => importText(t, say),
      () => byHand("", tr("move.paste.byHand")),
    );
  });
  const name = () => "wortzack-" + new Date().toISOString().slice(0, 10) + ".json";
  const save = btn(tr("move.save"), () => {
    const text = exportData();
    try {
      const file = new File([text], name(), { type: "application/json" });
      const nav = window.navigator;
      // phones: the share sheet (Files, AirDrop, messengers); computers: a download
      if (nav?.canShare?.({ files: [file] }))
        return nav.share({ files: [file], title: tr("move.save.title") }).catch(() => {});
      const a = el("a", { href: URL.createObjectURL(file), download: name() });
      document.body.append(a);
      a.click();
      a.remove();
      say(tr("move.save.done"));
    } catch {
      byHand(text, tr("move.save.failed"));
    }
  });
  const pick = el("input", {
    type: "file",
    accept: ".json,application/json,text/plain",
    className: "sr",
    tabIndex: -1,
  });
  pick.setAttribute?.("aria-hidden", "true");
  pick.onchange = () => {
    const f = pick.files?.[0];
    if (f)
      f.text().then(
        (t) => importText(t, say),
        () => say(tr("move.open.failed")),
      );
    pick.value = "";
  };
  const open = btn(tr("move.open"), () => pick.click());
  return el(
    "div",
    { className: "card dcard" },
    el("div", {
      className: "m",
      textContent: cloudUser
        ? tr("move.where.cloud")
        : local
          ? tr("move.where.local")
          : tr("move.where.host"),
    }),
    el("div", { className: "acts" }, copy, paste),
    el("div", { className: "acts" }, save, open),
    pick,
    msg,
    hand,
  );
}
// first start of the installed app with no progress: offer to bring it over from the browser
export function moveHint() {
  let off = false;
  try {
    off = localStorage.getItem("moveHint") === "off";
  } catch {}
  if (!local || off || !standalone() || Object.keys(rounds).length) return null;
  return el(
    "div",
    { className: "card cont hint" },
    el("div", { className: "t", textContent: tr("move.hint.title") }),
    el("div", {
      className: "s",
      textContent: tr("move.hint.text"),
    }),
    el(
      "div",
      { className: "acts" },
      btn(tr("move.hint.go"), () => go("set")),
      btn(
        tr("move.hint.new"),
        () => {
          try {
            localStorage.setItem("moveHint", "off");
          } catch {}
          render();
        },
        "link",
      ),
    ),
  );
}
// where the back arrow of settings and statistics leads, in words
export const backName = (to) =>
  round
    ? tr("back.round")
    : to === "home"
      ? tr("back.home")
      : to === "set"
        ? tr("back.set")
        : to === "stats"
          ? tr("back.stats")
          : String(to).startsWith("pos:")
            ? (POS.find((p) => "pos:" + p.id === to) || POS[0]).name
            : tr("back.blocks");
export function renderSettings(view) {
  const parts = [
    pageTop(tr("settings.title"), "", backFromSet, backName(backFromSet)),
    // the cloud: only on the site, not inside Claude (which keeps its own database)
    local ? el("div", { className: "sec", textContent: tr("settings.account") }) : null,
    local ? accountCard() : null,
    toggles(),
    el("div", { className: "sec", textContent: tr("settings.data") }),
    gaOn ? el("div", { className: "card lst" }, statsToggle()) : null,
    dataCard(),
    el("div", { className: "sec", textContent: tr("settings.sources") }),
    sourcesCard(),
  ];
  // append() would print a null as the text "null"
  view.append(...parts.filter(Boolean));
}
// the word lists the words and their levels come from: the official exam lists, and a frequency list for B2
const SOURCES = [
  [tr("source.a1"), "https://www.goethe.de/pro/relaunch/prf/de/A1_SD1_Wortliste_02.pdf"],
  [tr("source.a2"), "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_A2_Wortliste.pdf"],
  [tr("source.b1"), "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_B1_Wortliste.pdf"],
  [tr("source.dtz"), "https://www.goethe.de/resources/files/pdf209/dtz_wortliste.pdf"],
  // B2 has no official word list: the most frequent verbs, checked against the model tests of Goethe and telc
  ...(LEVELS.includes("B2")
    ? [
        [
          tr("source.b2"),
          "https://www.ids-mannheim.de/en/s/corpus-linguistics/projects/methods-of-analysis/corpus-based-lemma-and-word-form-lists/",
          tr("source.b2.hint"),
        ],
      ]
    : []),
];
function sourcesCard() {
  return el(
    "div",
    { className: "card lst srcs" },
    ...SOURCES.map(([name, href, hint = tr("source.hint")]) =>
      el(
        "a",
        { href, target: "_blank", rel: "noopener" },
        el("span", {}, name, el("small", { className: "hint" }, hint)),
        withIcon(el("i", { ariaHidden: "true", textContent: "↗" }), "external", 18),
      ),
    ),
    el(
      "p",
      { className: "hint" },
      ...trNodes("source.note", {
        wiki: el(
          "a",
          { href: "https://de.wiktionary.org/", target: "_blank", rel: "noopener" },
          tr("source.wiki"),
        ),
        license: el(
          "a",
          // the deed of the license in the language of the page (it has ru, en, de and more)
          {
            href: "https://creativecommons.org/licenses/by-sa/4.0/deed." + LANG,
            target: "_blank",
            rel: "noopener",
          },
          "CC BY-SA 4.0",
        ),
        all: el("a", { href: docPage("licenses.html") }, tr("source.all")),
      }),
    ),
  );
}
