// Google Analytics 4, only with consent, and the screen names it gets.

import { MODES } from "./config.js";
import { dictPage } from "./dict.js";
import { tr, docPage } from "./i18n.js";
import { POS, secLabel } from "./home.js";
import { render } from "./main.js";
import { round, tab } from "./state.js";
import { $, btn, el } from "./util.js";

// ---- visits: Google Analytics 4, only with consent (GDPR). Only on the site, not inside Claude,
// not on localhost or from a file, and only once GA_ID is set. Until the visitor taps "Allow"
// nothing of Google loads and no cookie is set; "No, thanks" or the switch in the settings stops it.
// The page is one screen that redraws itself, so each screen is sent as a page of its own:
// /, /pos/verb, /topic/inf, /round/inf/choice, /done/inf/choice, /dict, /dict/word …
const GA_ID = "G-VW0WXZRD6B"; // from analytics.google.com: the web stream of wortzack.github.io
const CONSENT_KEY = "wortzack.stats"; // "1" allowed, "0" refused, nothing: not asked yet
// not const: the tests switch it on
// biome-ignore lint/style/useConst: assigned from outside by the tests
export let gaOn = (() => {
  const l = window.location;
  return !!GA_ID && !!l && l.protocol === "https:" && !window.claude;
})();
let gaLoaded = false;
/** @type {string | null} */
let gaLast = null;
const consent = () => {
  try {
    return localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
};
function loadGA() {
  if (gaLoaded) return;
  gaLoaded = true;
  window["ga-disable-" + GA_ID] = false;
  window.dataLayer = window.dataLayer || [];
  // gtag.js reads an arguments object, not an array: `...args` would not be understood
  window.gtag = function () {
    // biome-ignore lint/complexity/noArguments: the form gtag.js requires
    window.dataLayer?.push(arguments);
  };
  // statistics only: nothing for ads, no Google signals
  window.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const sc = document.createElement("script");
  sc.async = true;
  sc.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
  document.head.appendChild(sc);
}
function setConsent(yes) {
  try {
    localStorage.setItem(CONSENT_KEY, yes ? "1" : "0");
  } catch {}
  if (!yes && gaLoaded) {
    window.gtag?.("consent", "update", { analytics_storage: "denied" });
    window["ga-disable-" + GA_ID] = true;
    // the cookies GA has set: _ga, _ga_<id>
    const host = window.location.hostname;
    for (const n of String(document.cookie || "")
      .split(";")
      .map((c) => c.split("=")[0].trim())
      .filter((name) => name === "_ga" || name.startsWith("_ga_"))) {
      const gone = n + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
      // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in Firefox and old Safari
      document.cookie = gone;
      // biome-ignore lint/suspicious/noDocumentCookie: the same
      document.cookie = gone + "; domain=" + host;
    }
    gaLoaded = false;
  }
  gaLast = null;
  render();
}
// the question, once: a sheet at the bottom of every screen but a round (it would cover the answers)
export function renderConsent(inRound) {
  const box = $("consent");
  box.textContent = "";
  const ask = gaOn && consent() === null && !inRound;
  box.hidden = !ask;
  if (!ask) return;
  box.append(
    el("h2", { textContent: tr("ga.title") }),
    el("p", {
      textContent: tr("ga.ask"),
    }),
    el(
      "div",
      { className: "acts" },
      btn(tr("ga.no"), () => setConsent(false)),
      btn(tr("ga.yes"), () => setConsent(true)),
    ),
    el("a", { href: docPage("privacy.html"), textContent: tr("ga.privacy") }),
  );
}
export function statsToggle() {
  const box = el("input", { type: "checkbox", id: "gastats", checked: consent() === "1" });
  box.onchange = () => setConsent(box.checked);
  const more = el("a", { href: docPage("privacy.html"), textContent: tr("ga.more") });
  return el(
    "label",
    { className: "auto" },
    box,
    el("span", {}, tr("ga.title"), el("small", { className: "hint" }, tr("ga.note") + " ", more)),
  );
}
function screenOf() {
  // before the round: the dictionary keeps it open. Neither the word nor what was typed is sent
  if (tab === "dict")
    return { path: dictPage() === "dict" ? "/dict" : "/dict/word", title: tr("dict.title") };
  if (tab === "stats") return { path: "/stats", title: tr("stats.title") };
  if (tab === "set") return { path: "/settings", title: tr("settings.title") };
  if (tab === "home") return { path: "/", title: tr("ga.screen.home") };
  if (String(tab).startsWith("pos:")) {
    const p = POS.find((x) => "pos:" + x.id === tab);
    return { path: "/pos/" + tab.slice(4), title: p ? p.name : tab.slice(4) };
  }
  if (!round) return { path: "/topic/" + tab, title: secLabel(tab) };
  const done = round.i >= round.list.length,
    kind = round.kind && round.kind !== "block" ? "/" + round.kind : "";
  return {
    path: (done ? "/done/" : "/round/") + round.sec + "/" + round.mode + kind,
    title: done
      ? tr("ga.screen.done", { sec: secLabel(round.sec), mode: MODES[round.mode] })
      : tr("ga.screen.round", { sec: secLabel(round.sec), mode: MODES[round.mode] }),
  };
}
export function trackScreen() {
  if (!gaOn || consent() !== "1") return;
  loadGA();
  const sc = screenOf();
  if (sc.path === gaLast) return;
  gaLast = sc.path;
  const l = window.location;
  // the site's own address, then the screen's path
  window.gtag?.("event", "page_view", {
    page_location: l.origin + l.pathname.replace(/\/[^/]*$/, "") + sc.path,
    page_title: sc.title,
  });
}
