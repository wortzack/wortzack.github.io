// Saving progress: the browser copy, then the cloud; moving it between devices as text.

import { cloudDirty, pushCloud } from "./cloud.js";
import { HINT_MAX } from "./config.js";
import { LSKEY, db, dirty, local, rounds, saving, setSaving, uid } from "./state.js";
import { setStatus } from "./util.js";

function saveLocal() {
  try {
    localStorage.setItem(LSKEY, JSON.stringify(rounds));
    dirty.clear();
    setStatus("Статистика сохраняется.");
  } catch {
    setStatus("Не удалось сохранить ответ в браузере. Сделайте экспорт данных в настройках.");
  }
}
export async function flush() {
  if (local) {
    for (const id of dirty) cloudDirty.add(id);
    saveLocal();
    return pushCloud();
  }
  if (!db || !uid || saving) return;
  setSaving(true);
  while (dirty.size) {
    const id = dirty.values().next().value;
    dirty.delete(id);
    try {
      await db
        .collection("data/users/" + uid)
        .doc(id)
        .set(JSON.parse(JSON.stringify(rounds[id])));
      setStatus("Статистика сохраняется.");
    } catch {
      dirty.add(id);
      setStatus("Не удалось сохранить ответ. Повторю после следующего ответа.");
      break;
    }
  }
  setSaving(false);
}

// ---- moving progress between devices: what "copy" and "save file" write, and what "paste" and "open file" read
export function exportData() {
  return JSON.stringify({ app: "wortzack", v: 1, rounds }, null, 0);
}
const RECORD_ID = /^[a-z][a-z0-9_]{0,79}$/i;
const MAX_TEXT = 5e6,
  MAX_ITEMS = 5000;
// A record as save(), toggleFav() and setOwnHint() write it. The text may come from anywhere, so nothing else is let in:
// the id is a key of `rounds` and a document name in Firestore ("__proto__" and the like are not ids).
function validRecord(id, r) {
  if (!RECORD_ID.test(id) || id in Object.prototype) return false;
  if (!r || typeof r !== "object" || Array.isArray(r)) return false;
  if (r.section === "fav")
    return Array.isArray(r.list) && r.list.length <= MAX_ITEMS && r.list.every(Number.isInteger);
  // "Моя подсказка": one word, its text
  if (r.section === "hint")
    return (
      Array.isArray(r.list) &&
      r.list.length === 1 &&
      Number.isInteger(r.list[0]) &&
      typeof r.text === "string" &&
      r.text.length <= HINT_MAX
    );
  return (
    Array.isArray(r.answers) &&
    r.answers.length <= MAX_ITEMS &&
    r.answers.every((a) => a && typeof a === "object" && !Array.isArray(a))
  );
}
// how many records were taken; -1 when the text is not Wortzack progress at all
export function importData(text) {
  if (typeof text !== "string" || text.length > MAX_TEXT) return -1;
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    return -1;
  }
  const src = o && typeof o === "object" ? (o.rounds && typeof o.rounds === "object" ? o.rounds : o) : null;
  if (!src || Array.isArray(src)) return -1;
  let n = 0;
  for (const [id, r] of Object.entries(src)) {
    if (!validRecord(id, r)) continue;
    rounds[id] = r;
    dirty.add(id);
    n++;
  }
  if (n) flush();
  return n;
}
