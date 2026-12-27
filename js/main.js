// Drawing the current screen, navigation, start of the app.

import { renderConsent, trackScreen } from "./analytics.js";
import { cloudWanted, startCloud } from "./cloud.js";
import { lockIcon, posTarget, renderHome, renderTopics } from "./home.js";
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
import { renderDict, setDictBack } from "./dict.js";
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
}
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
$("tab-learn").onclick = () => go("home");
$("tab-dict").onclick = () => go("dict");
// statistics is closed for now: the button stays, dimmed, with a lock
const STATS_LOCKED = false;
const statsTab = /** @type {HTMLButtonElement} */ ($("tab-stats"));
// like settings: opens on top of where you are; the arrow or the same button returns there
statsTab.onclick = () => (tab === "stats" ? go(backFromStats) : go("stats"));
if (STATS_LOCKED) {
  statsTab.disabled = true;
  statsTab.title = "Статистика — в разработке";
  statsTab.setAttribute("aria-label", "Статистика, в разработке");
  const lock = lockIcon();
  if (lock) statsTab.append(lock);
}
// settings open on top of where you are; the back arrow or the same button returns there
$("tab-set").onclick = () => (tab === "set" ? go(backFromSet) : go("set"));
function ready(msg) {
  const first = !loaded;
  setLoaded(true);
  if (msg) setStatus(msg);
  if (first || tab === "stats" || !round) render();
}
async function init() {
  render();
  const none = "Статистика здесь не сохраняется: после закрытия страницы ответы пропадут.";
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
        return ready("Статистика сохраняется.");
      } catch {
        return ready(none);
      }
    }
    const timer = setTimeout(
      () => ready("Не получается загрузить статистику. Она может быть неполной."),
      10000,
    );
    db.collection("data/users/" + uid).onSnapshot(
      (snap) => {
        for (const d of snap.docs) {
          if (!rounds[d.id] || !round || d.id !== round.id)
            if (!dirty.has(d.id)) rounds[d.id] = JSON.parse(JSON.stringify(d.data()));
        }
        if (!snap.metadata.fromCache) {
          clearTimeout(timer);
          ready("Статистика сохраняется.");
        }
      },
      () => {
        clearTimeout(timer);
        ready("Не удалось загрузить статистику.");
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
