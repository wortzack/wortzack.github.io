// Drawing the current screen, navigation, start of the app.

import { tr } from "./i18n.js";
import { renderConsent, trackScreen } from "./analytics.js";
import { cloudWanted, startCloud } from "./cloud.js";
import { POS, lockIcon, posTarget, renderHome, renderTopics } from "./home.js";
import { startOnline } from "./online.js";
import { keyboardUp, renderQuiz } from "./quiz.js";
import { renderSettings } from "./settings.js";
import {
  LSKEY,
  backFromSet,
  backFromStats,
  db,
  dirty,
  loaded,
  round,
  rounds,
  setBackFromSet,
  setBackFromStats,
  setDb,
  setLoaded,
  setLocal,
  setRound,
  setRounds,
  setTab,
  setUid,
  tab,
  uid,
} from "./state.js";
import { renderStats } from "./stats-view.js";
import { closeWordSheet } from "./wordsheet.js";
import { dictPage, openDictWord, renderDict, setDictBack } from "./dict.js";
import { starify } from "./icons.js";
import { $, focusLater, setStatus, takeFocus } from "./util.js";

// iOS (Safari and Chrome alike) zooms in when a field gets the focus and stays zoomed, the page shifted
// sideways. maximum-scale=1 stops that zoom there, and iOS still lets people pinch to zoom. Only on iOS:
// on Android the same tag would forbid pinching.
const nav = globalThis.navigator;
if (
  /iPad|iPhone|iPod/.test(nav?.userAgent ?? "") ||
  (nav?.platform === "MacIntel" && nav.maxTouchPoints > 1)
) {
  const vp = document.querySelector?.('meta[name="viewport"]');
  vp?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover");
}

// a round redrawn in place (an answer, the next question) stays where the page was scrolled: emptying the
// view shrinks the page, and the browser would throw the scroll back to the top
function scrollKeeper() {
  const at = document.body?.classList?.contains("inround") ? window.scrollY : 0;
  const id = round?.id;
  // only the same round: a new one (after the result, or from another block) starts at the top
  return (inRound) => {
    if (inRound && at && round?.id === id) window.scrollTo?.(0, at);
  };
}
export function render() {
  const view = $("view");
  const restoreScroll = scrollKeeper();
  focusLater(null);
  keyboardUp(false);
  view.textContent = "";
  const learnPage = tab === "home" || String(tab).startsWith("pos:");
  const inRound = !!round && tab !== "stats" && tab !== "set" && tab !== "dict" && !learnPage;
  document.body?.classList?.toggle("inround", inRound);
  const cur = tab === "stats" || tab === "set" || tab === "dict" ? tab : "learn";
  for (const k of ["learn", "dict", "stats", "set"]) {
    const b = $("tab-" + k);
    b.setAttribute("aria-current", k === cur ? "page" : "false");
    if (k !== "learn") b.className = k === cur ? "ib on" : "ib";
  }
  if (tab === "stats") renderStats(view);
  else if (tab === "dict") renderDict(view);
  else if (tab === "set") renderSettings(view);
  else if (tab === "home") renderHome(view);
  else if (learnPage) renderTopics(view, tab.slice(4));
  else renderQuiz(view);
  if (inRound) dockActions(view);
  starify(view);
  restoreScroll(inRound);
  takeFocus();
  renderConsent(inRound);
  trackScreen();
  syncHistory(inRound);
}
// ---- the browser's back (Safari's swipe from the left edge, Android's back button): one step back in the app.
// The screens go into the history as entries of their own (the address stays the same): the topics of one
// part of speech are one page (their tabs switch in place), a round is a page over its topic. A back in the
// app to the page below goes back in the history too, so the two never disagree
/** @type {{ k: string, tab: string }[]} */
const hist = [];
let ownPop = 0;
function pageOf(inRound) {
  if (inRound) return "round:" + tab;
  if (tab === "dict") return dictPage();
  const p = POS.find((x) => x.topics.length > 1 && x.topics.includes(tab));
  return p ? "pos:" + p.id : tab;
}
function syncHistory(inRound) {
  const h = window.history;
  if (!h?.pushState) return;
  const k = pageOf(inRound);
  const top = hist[hist.length - 1];
  if (!top) {
    hist.push({ k, tab });
    h.replaceState({ wz: 0 }, "");
  } else if (top.k === k) top.tab = tab;
  else if (hist[hist.length - 2]?.k === k) {
    hist.pop();
    hist[hist.length - 1].tab = tab;
    ownPop++;
    h.back();
  } else {
    hist.push({ k, tab });
    h.pushState({ wz: hist.length - 1 }, "");
  }
}
window.addEventListener?.("popstate", (e) => {
  if (ownPop) {
    ownPop--;
    return;
  }
  const i = e.state?.wz;
  if (typeof i !== "number" || i === hist.length - 1) return;
  // forward (Safari's swipe from the right edge): the app has no way back up there, so the step is undone
  if (i > hist.length - 1) {
    ownPop++;
    window.history.go(hist.length - 1 - i);
    return;
  }
  hist.length = i + 1;
  const to = hist[i];
  // out of a round: as its cross (its progress is kept, the round can be continued from home)
  if (round && !to.k.startsWith("round:")) setRound(null);
  // in the dictionary: the search, or the word opened from it
  if (to.tab === "dict") openDictWord(to.k.startsWith("dict:") ? to.k.slice(5) : null);
  go(to.tab);
});
// round screens: the word in the middle of the free space, answers and buttons at the bottom (thumb zone).
// The round cards come with the "q" class from the start (a frame painted between building the screen
// and this call showed them squashed: that was the blink on every answer); this is for any other card
function dockActions(view) {
  if (!view.querySelector) return;
  const card = view.querySelector(".card");
  if (card?.classList) card.classList.add("q");
}
export function go(t) {
  t = posTarget(t);
  closeWordSheet();
  // one over the other, both lead back to where you came from, not to each other
  if (t === "set" && tab !== "set") setBackFromSet(tab === "stats" ? backFromStats : tab);
  if (t === "stats" && tab !== "stats") setBackFromStats(tab === "set" ? backFromSet : tab);
  // the dictionary too: back from it is where it was opened (from settings or statistics: home)
  if (t === "dict" && tab !== "dict") setDictBack(tab === "set" || tab === "stats" ? "home" : tab);
  // settings, statistics and the dictionary keep a round open, so you come back into it
  if (round && round.sec !== t && t !== "set" && t !== "stats" && t !== "dict") setRound(null);
  setTab(t);
  render();
  window.scrollTo?.(0, 0);
}
// the shell's own labels (index.html holds the Russian ones until the script runs)
for (const [id, label, title] of [
  ["tab-learn", tr("shell.home"), tr("shell.home.title")],
  ["tab-dict", tr("dict.title"), tr("dict.title")],
  ["tab-stats", tr("stats.title"), tr("stats.title")],
  ["tab-set", tr("settings.title"), tr("settings.title")],
]) {
  $(id).setAttribute("aria-label", label);
  $(id).title = title;
}
$("consent").setAttribute("aria-label", tr("ga.title"));
$("tab-learn").onclick = () => go("home");
$("tab-dict").onclick = () => go("dict");
// statistics is closed for now: the button stays, dimmed, with a lock
const STATS_LOCKED = false;
const statsTab = /** @type {HTMLButtonElement} */ ($("tab-stats"));
// like settings: opens on top of where you are; the arrow or the same button returns there
statsTab.onclick = () => (tab === "stats" ? go(backFromStats) : go("stats"));
if (STATS_LOCKED) {
  statsTab.disabled = true;
  statsTab.title = tr("stats.locked.title");
  statsTab.setAttribute("aria-label", tr("stats.locked.label"));
  const lock = lockIcon();
  if (lock) statsTab.append(lock);
}
// settings open on top of where you are; the back arrow or the same button returns there
$("tab-set").onclick = () => (tab === "set" ? go(backFromSet) : go("set"));
function ready(msg) {
  const first = !loaded;
  setLoaded(true);
  if (msg !== undefined) setStatus(msg);
  if (first || tab === "stats" || !round) render();
}
async function init() {
  render();
  const none = tr("store.none");
  try {
    if (window.claude) {
      setDb(await window.claude.use("db"));
      const user = await window.claude.use("user");
      setUid(user ? await user.id() : null);
    }
    if (!db || !uid) {
      // outside Claude (or no database): keep the statistics in this browser
      try {
        localStorage.setItem(LSKEY + ".test", "1");
        localStorage.removeItem(LSKEY + ".test");
        let saved = {};
        try {
          saved = JSON.parse(localStorage.getItem(LSKEY) || "{}") || {};
        } catch {}
        if (saved && typeof saved === "object") setRounds(saved);
        setLocal(true);
        if (cloudWanted()) startCloud();
        startOnline();
        return ready("");
      } catch {
        return ready(none);
      }
    }
    const timer = setTimeout(() => ready(tr("store.load.slow")), 10000);
    db.collection("data/users/" + uid).onSnapshot(
      (snap) => {
        for (const d of snap.docs) {
          if (!rounds[d.id] || !round || d.id !== round.id)
            if (!dirty.has(d.id)) rounds[d.id] = JSON.parse(JSON.stringify(d.data()));
        }
        if (!snap.metadata.fromCache) {
          clearTimeout(timer);
          ready("");
        }
      },
      () => {
        clearTimeout(timer);
        ready(tr("store.load.failed"));
      },
    );
  } catch {
    ready(none);
  }
}
init();
// the app bar takes the colour of the page; once the page scrolls under it, it turns white with a line
const appBar = document.getElementById?.("tabs");
const barShade = () => appBar?.classList?.toggle("scrolled", window.scrollY > 0);
window.addEventListener?.("scroll", barShade, { passive: true });
// offline and installable: only on a real site (https or localhost), not inside Claude or from a file
const sw = window.navigator?.serviceWorker,
  loc = window.location;
// the page waits for its word lists at the top level, so "load" has usually fired by now:
// a listener added after it would never run, and the app would not work offline
if (sw && loc && !window.claude && (loc.protocol === "https:" || loc.hostname === "localhost")) {
  const reg = () => sw.register("sw.js").catch((e) => console.warn("service worker:", e));
  if (document.readyState === "complete") reg();
  else window.addEventListener("load", reg);
}
