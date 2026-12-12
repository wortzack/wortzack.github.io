// Google sign-in and Firestore (Firebase). The browser copy stays the main one.

import { FB_CONFIG, FB_VER } from "./config.js";
import { render } from "./main.js";
import { leaveOnline, onlineTimer, tickOnline } from "./online.js";
import { LSKEY, dirty, round, rounds } from "./state.js";
import { btn, cmp, el } from "./util.js";

// ---- cloud: Google sign-in and Firestore (Firebase). The browser copy stays the main one;
// the cloud copy follows it and brings in what other devices saved. The SDK loads only when needed.
const CLOUD_KEY = "wortzack.cloud";
export const cloudDirty = new Set();
/** @type {Firebase | null} */
export let fb = null;
/** @type {Promise<Firebase> | null} */
export let fbLoading = null;
/** @type {{ uid: string, name: string, email: string } | null} */
export let cloudUser = null;
/** @type {(() => void) | null} stops listening to the cloud */
export let cloudOff = null;
export let cloudNote = "";
export let updAccount = () => {};
// the same record as text, whatever the order of its keys
const canon = (o) =>
  JSON.stringify(o, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort(cmp)
            .map((x) => [x, v[x]]),
        )
      : v,
  );
const isFav = (r) => r.section === "fav" && Array.isArray(r.list);
const joinFav = (a, b) => [...new Set([...a.list, ...b.list])].sort((x, y) => x - y);
// two copies of one record: the later edit wins; without a time, the one with more answers;
// favourites without a time, or starred without signing in (g): both lists together, so signing in
// loses neither the stars of this device nor those of the account
function pickFav(a, b) {
  if (a.g || b.g) {
    const { g: _g, ...rest } = later(a, b);
    return { ...rest, list: joinFav(a, b) };
  }
  return a.u || b.u ? later(a, b) : { ...a, list: joinFav(a, b) };
}
const later = (a, b) => ((a.u || 0) >= (b.u || 0) ? a : b);
function pickDoc(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (isFav(a) && isFav(b)) return pickFav(a, b);
  if (a.u || b.u) return later(a, b);
  const n = (r) => (Array.isArray(r.answers) ? r.answers.length : 0);
  return n(a) > n(b) ? a : n(b) > n(a) ? b : b.abandoned ? b : a;
}
export const cloudWanted = () => {
  try {
    return localStorage.getItem(CLOUD_KEY) === "1";
  } catch {
    return false;
  }
};
const setCloudWanted = (on) => {
  try {
    if (on) localStorage.setItem(CLOUD_KEY, "1");
    else localStorage.removeItem(CLOUD_KEY);
  } catch {}
};
function cloudSay(t) {
  cloudNote = t;
  updAccount();
}
function authError(e) {
  const c = e?.code || "";
  if (c === "auth/unauthorized-domain") return "Этот адрес не разрешён в настройках Firebase.";
  if (c === "auth/network-request-failed") return "Нет связи. Попробуй ещё раз, когда появится интернет.";
  return "Не получилось войти" + (c ? " (" + c + ")" : "") + ".";
}
export function loadFirebase() {
  if (!fbLoading) {
    const base = "https://www.gstatic.com/firebasejs/" + FB_VER + "/firebase-";
    fbLoading = Promise.all(["app", "auth", "firestore"].map((m) => import(base + m + ".js"))).then(
      ([a, au, fs]) => {
        const app = a.initializeApp(FB_CONFIG);
        let store;
        try {
          // Firestore keeps its own copy on the device: writes made offline are sent later
          store = fs.initializeFirestore(app, {
            localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
          });
        } catch {
          store = fs.getFirestore(app);
        }
        fb = { au, fs, store, auth: au.getAuth(app) };
        au.onAuthStateChanged(fb.auth, onUser);
        au.getRedirectResult(fb.auth).catch((e) => cloudSay(authError(e)));
        return fb;
      },
    );
    fbLoading.catch(() => {
      fbLoading = null;
    });
  }
  return fbLoading;
}
export function startCloud() {
  loadFirebase().catch(() => cloudSay("Нет связи с облаком. Синхронизирую, когда появится интернет."));
}
function saveLocalQuiet() {
  try {
    localStorage.setItem(LSKEY, JSON.stringify(rounds));
  } catch {}
}
export function pushCloud() {
  if (!fb || !cloudUser) return;
  const { fs, store } = fb,
    uidNow = cloudUser.uid;
  for (const id of [...cloudDirty]) {
    cloudDirty.delete(id);
    if (!rounds[id]) continue;
    // queued by Firestore when offline; sent when the connection is back
    fs.setDoc(fs.doc(store, "data", "users", uidNow, id), JSON.parse(JSON.stringify(rounds[id]))).catch(
      (e) => {
        cloudDirty.add(id);
        cloudSay("Не удалось сохранить в облако" + (e?.code ? " (" + e.code + ")" : "") + ".");
      },
    );
  }
}
// what the cloud has comes in, unless this device knows the record better; true if anything changed
function mergeDocs(docs) {
  let changed = false;
  for (const d of docs) {
    const id = d.id,
      c = d.data(),
      l = rounds[id];
    // the record being answered right now, or not yet sent: this device knows better
    if (cloudDirty.has(id) || dirty.has(id) || (round && round.id === id)) continue;
    const w = pickDoc(l, c);
    if (canon(w) !== canon(c)) cloudDirty.add(id);
    if (!l || canon(w) !== canon(l)) {
      rounds[id] = JSON.parse(JSON.stringify(w));
      changed = true;
    }
  }
  return changed;
}
function onUser(user) {
  if (cloudOff) cloudOff();
  cloudOff = null;
  cloudUser = user ? { uid: user.uid, name: user.displayName || "", email: user.email || "" } : null;
  if (onlineTimer) tickOnline();
  if (!round) render();
  if (!user) return cloudSay("");
  setCloudWanted(true);
  cloudSay("Синхронизирую…");
  if (!fb) return;
  const { fs, store } = fb;
  let first = true;
  // with the local cache the first answer comes from it; when the server then agrees, only the
  // metadata changes, and without includeMetadataChanges that answer never comes: "Синхронизирую…"
  // would stay, and what only this device has would never go up
  cloudOff = fs.onSnapshot(
    fs.collection(store, "data", "users", user.uid),
    { includeMetadataChanges: true },
    (snap) => {
      const changed = mergeDocs(snap.docs);
      // first answer from the server: what only this device has goes up
      if (first && !snap.metadata.fromCache) {
        first = false;
        const there = new Set(snap.docs.map((d) => d.id));
        for (const id of Object.keys(rounds)) if (!there.has(id)) cloudDirty.add(id);
      }
      if (changed) {
        saveLocalQuiet();
        if (!round) render();
      }
      pushCloud();
      if (!snap.metadata.fromCache) cloudSay("");
    },
    (e) => cloudSay("Не удалось синхронизировать" + (e?.code ? " (" + e.code + ")" : "") + "."),
  );
}
export function signIn() {
  if (!fb) return;
  const p = new fb.au.GoogleAuthProvider();
  // called straight from the tap, so Safari does not block the window
  const f = fb;
  f.au.signInWithPopup(f.auth, p).catch((e) => {
    const c = e?.code || "";
    if (c === "auth/popup-blocked" || c === "auth/operation-not-supported-in-this-environment") {
      setCloudWanted(true);
      return f.au.signInWithRedirect(f.auth, p).catch((x) => cloudSay(authError(x)));
    }
    if (c !== "auth/popup-closed-by-user" && c !== "auth/cancelled-popup-request") cloudSay(authError(e));
  });
}
function signOut() {
  setCloudWanted(false);
  if (!fb) return;
  // the mark "online" goes first, while the rules still know who it is; offline it may not
  const f = fb;
  Promise.race([leaveOnline(), new Promise((r) => setTimeout(r, 2000))]).then(() => f.au.signOut(f.auth));
}
export function accountCard() {
  const box = el("div", { className: "card dcard acct" });
  const fill = () => {
    box.textContent = "";
    if (cloudUser) {
      box.append(
        el("div", {
          className: "m",
          textContent: "Вход выполнен: " + [cloudUser.name, cloudUser.email].filter(Boolean).join(", "),
        }),
        el("div", {
          className: "m",
          textContent: cloudNote || "Прогресс сохраняется в облаке и есть на всех устройствах, где ты вошёл.",
        }),
        el("div", { className: "acts" }, btn("Выйти", signOut)),
      );
      return;
    }
    const b = btn(fb ? "Войти через Google" : "Загружаю…", signIn, "primary");
    b.disabled = !fb;
    box.append(
      el("div", {
        className: "m",
        textContent:
          "Войди, чтобы прогресс сохранялся в облаке и был на всех твоих устройствах. Без входа он хранится только в этом браузере.",
      }),
      el("div", { className: "acts" }, b),
    );
    if (cloudNote) box.append(el("div", { className: "m", textContent: cloudNote }));
  };
  fill();
  updAccount = fill;
  // load the SDK now, so the tap on "Войти" can open Google's window at once
  if (!fb)
    loadFirebase().then(
      () => updAccount(),
      () => cloudSay("Нет связи: войти можно, когда появится интернет."),
    );
  return box;
}
