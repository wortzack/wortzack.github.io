// The settings screen: moving progress, sources.

import { gaOn, statsToggle } from "./analytics.js";
import { accountCard, cloudUser } from "./cloud.js";
import { POS, pageTop } from "./home.js";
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
  if (n < 0) return say("Не похоже на прогресс Wortzack. Скопируйте его ещё раз и повторите.");
  if (!n) return say("Здесь нет записей прогресса.");
  say("Готово: прогресс перенесён (записей: " + n + ").");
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
    placeholder: "Текст прогресса: появится здесь, или вставьте его сюда",
    spellcheck: false,
  });
  const hand = el("details", { className: "more" }),
    handSum = el("summary", {}, el("span", { textContent: "Перенести текстом вручную" }));
  hand.append(
    handSum,
    el(
      "div",
      {},
      ta,
      el(
        "div",
        { className: "acts" },
        btn("Загрузить из поля", () => importText(ta.value, say)),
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
    "Скопировать",
    () => {
      const text = exportData();
      if (!clip?.writeText) return byHand(text, "Скопируйте текст из поля: браузер не дал скопировать сам.");
      clip.writeText(text).then(
        () =>
          say("Скопировано. Откройте Wortzack там, куда переносите, и нажмите «Вставить» в «Настройках»."),
        () => byHand(text, "Скопируйте текст из поля: браузер не дал скопировать сам."),
      );
    },
    "primary",
  );
  const paste = btn("Вставить", () => {
    if (!clip?.readText) return byHand("", "Вставьте текст в поле и нажмите «Загрузить из поля».");
    clip.readText().then(
      (t) => importText(t, say),
      () => byHand("", "Вставьте текст в поле и нажмите «Загрузить из поля»."),
    );
  });
  const name = () => "wortzack-" + new Date().toISOString().slice(0, 10) + ".json";
  const save = btn("Сохранить файл", () => {
    const text = exportData();
    try {
      const file = new File([text], name(), { type: "application/json" });
      const nav = window.navigator;
      // phones: the share sheet (Files, AirDrop, messengers); computers: a download
      if (nav?.canShare?.({ files: [file] }))
        return nav.share({ files: [file], title: "Прогресс Wortzack" }).catch(() => {});
      const a = el("a", { href: URL.createObjectURL(file), download: name() });
      document.body.append(a);
      a.click();
      a.remove();
      say("Файл сохранён. Откройте его в Wortzack там, куда переносите: «Открыть файл».");
    } catch {
      byHand(text, "Не получилось сохранить файл. Скопируйте текст из поля.");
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
        () => say("Не получилось прочитать файл."),
      );
    pick.value = "";
  };
  const open = btn("Открыть файл", () => pick.click());
  return el(
    "div",
    { className: "card dcard" },
    el("div", {
      className: "m",
      textContent: cloudUser
        ? "Прогресс в облаке. Здесь можно сделать резервную копию в файл или перенести его без входа."
        : local
          ? "Прогресс хранится в этом браузере. На iPhone у Safari и у приложения на экране «Домой» он разный. Чтобы перенести: здесь «Скопировать», там «Вставить»."
          : "Прогресс хранится в облаке. Копия нужна для резервной копии или переноса.",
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
    el("div", { className: "t", textContent: "Уже занимались в браузере?" }),
    el("div", {
      className: "s",
      textContent:
        "Приложение на экране «Домой» хранит прогресс отдельно. В браузере нажмите «Настройки» → «Скопировать», а здесь — «Вставить».",
    }),
    el(
      "div",
      { className: "acts" },
      btn("Перенести", () => go("set")),
      btn(
        "Я здесь впервые",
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
    ? "упражнение"
    : to === "home"
      ? "главная"
      : to === "set"
        ? "настройки"
        : to === "stats"
          ? "статистика"
          : String(to).startsWith("pos:")
            ? (POS.find((p) => "pos:" + p.id === to) || POS[0]).name
            : "блоки";
export function renderSettings(view) {
  const parts = [
    pageTop("Настройки", "", backFromSet, backName(backFromSet)),
    // the cloud: only on the site, not inside Claude (which keeps its own database)
    local ? el("div", { className: "sec", textContent: "Аккаунт" }) : null,
    local ? accountCard() : null,
    toggles(),
    el("div", { className: "sec", textContent: "Данные" }),
    gaOn ? el("div", { className: "card lst" }, statsToggle()) : null,
    dataCard(),
    el("div", { className: "sec", textContent: "Источники слов" }),
    sourcesCard(),
  ];
  // append() would print a null as the text "null"
  view.append(...parts.filter(Boolean));
}
// the word lists the words and their levels come from: the official exam lists, and a frequency list for B2
const SOURCES = [
  [
    "A1 · Goethe / telc «Start Deutsch 1»",
    "https://www.goethe.de/pro/relaunch/prf/de/A1_SD1_Wortliste_02.pdf",
  ],
  [
    "A2 · Goethe-Zertifikat A2",
    "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_A2_Wortliste.pdf",
  ],
  [
    "B1 · Goethe-Zertifikat B1",
    "https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_B1_Wortliste.pdf",
  ],
  [
    "A2–B1 · telc «Deutsch-Test für Zuwanderer»",
    "https://www.goethe.de/resources/files/pdf209/dtz_wortliste.pdf",
  ],
  // B2 has no official word list: the most frequent verbs, checked against the model tests of Goethe and telc
  [
    "B2 · частотный список DeReWo (IDS Mannheim)",
    "https://www.ids-mannheim.de/en/s/corpus-linguistics/projects/methods-of-analysis/corpus-based-lemma-and-word-form-lists/",
    "Официального списка B2 нет: частые глаголы, сверенные с модельными тестами Goethe и telc B2",
  ],
];
function sourcesCard() {
  return el(
    "div",
    { className: "card lst srcs" },
    ...SOURCES.map(([name, href, hint = "Официальный список слов, PDF"]) =>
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
      "Слова и уровни сверены с этими списками. Переводы, примеры и картинки составлены для приложения. Транскрипция (IPA) — из ",
      el("a", { href: "https://de.wiktionary.org/", target: "_blank", rel: "noopener" }, "Викисловаря"),
      ", лицензия ",
      el(
        "a",
        { href: "https://creativecommons.org/licenses/by-sa/4.0/deed.ru", target: "_blank", rel: "noopener" },
        "CC BY-SA 4.0",
      ),
      ". Озвучка — синтез голосов Thorsten и Kerstin (проект Piper, CC0). ",
      el("a", { href: "licenses.html" }, "Все источники и лицензии"),
      ".",
    ),
  );
}
