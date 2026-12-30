// Who is online: the number in the header, the presence mark.

import { tr } from "./i18n.js";
import { cloudUser, cloudWanted, fb, startCloud } from "./cloud.js";
import { FB_CONFIG } from "./config.js";
import { $ } from "./util.js";

// ---- who is online: only the number, seen and counted for everyone. While the page is in view,
// every device keeps a mark presence/{id} = { t: server time } fresh (the mark holds nothing else):
// a signed-in user under their uid, through the SDK; a guest under a random id kept on the device
// ("g_" + 20 letters or digits), through Firestore's REST API, so the SDK is not loaded for it.
// The count is one REST request too.
const ONLINE_BEAT = 60000,
  ONLINE_WINDOW = 150000,
  FS_DOC = "projects/" + FB_CONFIG.projectId + "/databases/(default)/documents",
  FS_REST = "https://firestore.googleapis.com/v1/" + FS_DOC,
  FS_KEY = "?key=" + FB_CONFIG.apiKey,
  COUNT_URL = FS_REST + ":runAggregationQuery" + FS_KEY,
  GUEST_KEY = "wortzack.guest",
  GUEST_ID = /^g_[A-Za-z0-9]{20}$/;
/** @type {number | null} how many are online, once known */
export let online = null;
/** @type {ReturnType<typeof setInterval> | null} */
export let onlineTimer = null;
/** @type {string | null} */
export let guestId = null;
export let guestMarked = false;
// server time minus this device's time, learnt from the last answer: a wrong clock does not skew the count
export let skew = 0;
const pageHidden = () => !!document && document.visibilityState === "hidden";
function onlineText() {
  return online ? tr("online.now", { n: online }) : "";
}
function showOnline() {
  const e = $("online");
  e.textContent = online ? String(online) : "";
  e.hidden = !online;
  e.setAttribute("title", onlineText());
  e.setAttribute("aria-label", onlineText());
}
function guest() {
  if (guestId) return guestId;
  /** @type {string | null} */
  let id = null;
  try {
    id = localStorage.getItem(GUEST_KEY);
  } catch {}
  if (!id || !GUEST_ID.test(id)) {
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    id = "g_" + Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => abc[b % 62]).join("");
    try {
      localStorage.setItem(GUEST_KEY, id);
    } catch {}
  }
  guestId = id;
  return id;
}
function beat() {
  if (pageHidden()) return;
  if (fb && cloudUser) {
    leaveGuest();
    const { fs, store } = fb;
    fs.setDoc(fs.doc(store, "presence", cloudUser.uid), { t: fs.serverTimestamp() }).catch(() => {});
    return;
  }
  // signed in before and the SDK still loading: the user's own mark comes with it
  if (cloudWanted() && !fb) return;
  guestMarked = true;
  const write = {
    update: { name: FS_DOC + "/presence/" + guest(), fields: {} },
    updateTransforms: [{ fieldPath: "t", setToServerValue: "REQUEST_TIME" }],
  };
  fetch(FS_REST + ":commit" + FS_KEY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ writes: [write] }),
  }).catch(() => {});
}
function leaveGuest() {
  if (!guestMarked) return Promise.resolve();
  guestMarked = false;
  // keepalive: the request still goes out when the page is being closed
  return fetch(FS_REST + "/presence/" + guest() + FS_KEY, { method: "DELETE", keepalive: true }).catch(
    () => {},
  );
}
function countOnline() {
  if (pageHidden()) return Promise.resolve();
  const sent = Date.now(),
    since = new Date(sent + skew - ONLINE_WINDOW).toISOString();
  const body = {
    structuredAggregationQuery: {
      structuredQuery: {
        from: [{ collectionId: "presence" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "t" },
            op: "GREATER_THAN",
            value: { timestampValue: since },
          },
        },
      },
      aggregations: [{ alias: "n", count: {} }],
    },
  };
  return fetch(COUNT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((a) => {
      const res = (Array.isArray(a) && a[0]) || {},
        n = Number(res.result?.aggregateFields?.n.integerValue),
        at = Date.parse(res.readTime);
      if (!Number.isFinite(n)) return;
      if (Number.isFinite(at)) skew = at - (sent + Date.now()) / 2;
      // this device is online even if its own mark has not reached the server yet
      online = Math.max(1, n);
      showOnline();
    })
    .catch(() => {});
}
export function tickOnline() {
  beat();
  return countOnline();
}
// only on the site (not inside Claude, not from a file): every minute while the page is in view
export function startOnline() {
  const loc = window.location;
  if (onlineTimer || !loc || !/^https?:$/.test(loc.protocol)) return;
  tickOnline();
  onlineTimer = setInterval(tickOnline, ONLINE_BEAT);
}
export function leaveOnline() {
  const g = leaveGuest();
  if (!fb || !cloudUser) return g;
  const { fs, store } = fb;
  return fs.deleteDoc(fs.doc(store, "presence", cloudUser.uid)).catch(() => {});
}
if (document?.addEventListener)
  document.addEventListener("visibilitychange", () => (pageHidden() ? leaveOnline() : tickOnline()));
if (window.addEventListener) window.addEventListener("pagehide", () => leaveOnline());
if (window.addEventListener)
  window.addEventListener("online", () => {
    if (cloudWanted() && !fb) startCloud();
  });
