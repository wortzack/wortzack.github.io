// The round screen: card, choice and spelling.

import { audioSpeak, cardSpeak, exSpeak, sayAudio, sayWord, unlockAudio, wordSpeak } from "./audio.js";
import {
  abandon,
  badItems,
  blockItems,
  blockName,
  blockNo,
  blockRange,
  blockWords,
  blocksOf,
  done,
  favList,
  fill,
  firstOpen,
  nBlocks,
  nextMode,
  openFor,
  openRounds,
  passes,
  resume,
  shuffle,
  total,
} from "./blocks.js";
import {
  ARTICLES,
  CORE,
  LOCKED,
  MODES,
  MODE_HINT,
  LEVELS,
  OPEN_LEVELS,
  PAIRS,
  PASSES,
  PERSONS,
  ROUND,
  SECS,
  modesOf,
} from "./config.js";
import { TOPIC_SUB, allVerbs, lockIcon, pageTop, posOf, topicTabs } from "./home.js";
import { tr, trn } from "./i18n.js";
import { render } from "./main.js";
import { dictIdOf, showInDict } from "./dict.js";
import { options, recogOptions } from "./options.js";
import { openWordSheet } from "./wordsheet.js";
import { ipaEl, ipaOf, selected, setUpdFavCard, updFavCard } from "./prefs.js";
import { favWords, ownHint, starBtn, state, stats } from "./progress.js";
import { advance, answer, grade, next, save, start } from "./round.js";
import { loaded, round, setRound, tab } from "./state.js";
import { lineIcon, starify, withIcon } from "./icons.js";
import { $, btn, el, field, focusLater, genderOf, svgEl } from "./util.js";

// the line icons of the round (js/icons.js), a little bolder than elsewhere; null in the test DOM
const icon = (name, size = 20) => lineIcon(name, size, 2.6);
// a button with an icon before its label
const iconBtn = (text, name, fn, cls) => {
  const b = btn(text, fn, cls);
  const i = icon(name);
  if (i) b.prepend(i);
  return b;
};
// a short buzz on a phone: one tap for right, two for wrong (nothing where there is no vibration)
const buzz = (ok) => {
  try {
    window.navigator?.vibrate?.(ok ? 12 : [20, 60, 20]);
  } catch {}
};
// the answer's motion plays once, on the screen drawn right after it (not when the screen is redrawn)
const animOnce = (rd, node) => {
  if (rd.anim) node.className += " anim";
  rd.anim = false;
};
function picEl(v) {
  const d = el("div", {
    className: "pic" + (Array.from(v.pic).filter((c) => c !== "\uFE0F").length > 1 ? " two" : ""),
    textContent: v.pic,
  });
  d.setAttribute("aria-hidden", "true");
  return d;
}
// round header (focus mode, no app bar): a cross back to the blocks; where you are, small, over the
// progress bar; the count
function roundTop(v, rd) {
  const back = Object.assign(
    btn(
      icon("x", 20) ? "" : "×",
      () => {
        setRound(null);
        render();
      },
      "back",
    ),
    { title: tr("round.toBlocks") },
  );
  const x = icon("x", 20);
  if (x) back.append(x);
  back.setAttribute("aria-label", tr("round.toBlocks"));
  const what =
    rd.kind === "fav" || rd.kind === "fav2"
      ? FAV_NAME[rd.kind]
      : rd.kind === "err"
        ? tr("round.errors")
        : tr("round.block", { name: blockName(rd.sec, rd.block) });
  const mid = el(
    "div",
    { className: "rtitle" },
    el("small", { textContent: tr("round.where", { what, mode: MODES[rd.mode], sec: SECS[rd.sec] }) }),
  );
  if (v)
    mid.append(
      el(
        "div",
        { className: "pb acc rbar" },
        el("i", { style: "width:" + ((rd.i + (rd.result ? 1 : 0)) / rd.list.length) * 100 + "%" }),
      ),
    );
  return el(
    "div",
    { className: "top" },
    back,
    mid,
    v ? el("span", { className: "mute cnt", textContent: rd.i + 1 + "/" + rd.list.length }) : null,
  );
}
// the level of the word and its star, in the bottom right corner of the word card, left of its speaker
const corner = (v) => {
  const lvl = v.level ? el("span", { className: "lvl", textContent: v.level }) : null;
  const star = starBtn(v);
  return lvl || star ? el("div", { className: "corner" }, lvl, star) : null;
};
// the speaker of the German word, in the bottom right corner of the word card. The word would give the answer
// away, so the speaker is there from the start (its room is kept) but invisible until the answer comes
function speaker(v, rd) {
  const b = cardSpeak(v);
  if (b && rd.mode !== "recog" && !(rd.mode === "cards" ? rd.open : rd.result))
    b.style.setProperty("visibility", "hidden");
  return b;
}
// the block of the word card that holds the word and what comes under it (the answer, the transcription)
const groups = new WeakMap();
// the meanings go on lines of their own, after a comma or a semicolon ("to take off (clothes);" / "to move out (of a
// flat)"); a comma inside the brackets stays where it is, and short brackets do not break
const onLines = (q) =>
  q.replace(/([,;])\s+(?![^(]*\))/g, "$1\n").replace(/\([^()]{1,24}\)/g, (b) => b.replace(/ /g, "\u00a0"));
const answerSpeakers = new WeakMap();
// the question of the word card: recog the German word, art the noun without its article (in its gender's
// colour once answered), a modal verb its sentence with a gap, the others the Russian meaning
function question(v, rd) {
  if (rd.mode === "recog") return el("div", { className: "ru", lang: "de", textContent: v.show });
  if (rd.mode === "art")
    return el("div", {
      className: "ru" + (rd.result ? " " + genderOf(v) : ""),
      lang: "de",
      textContent: v.word ?? v.show,
    });
  // a German sentence with a gap: smaller than a word, not broken at its comma
  if (v.sec === "modal") return el("div", { className: "ru sent", lang: "de", textContent: v.q });
  return el("div", { className: "ru", textContent: onLines(v.q) });
}
const wordCard = (v, rd) => {
  const sp = speaker(v, rd);
  // cards: the speaker sits beside the German answer (wordCard leaves it out of the corner)
  const inCorner = rd.mode !== "cards";
  // recog asks with the German word; its picture would give the meaning away, so it comes with the answer
  // (its room is kept, so nothing jumps)
  const recog = rd.mode === "recog";
  // under it: the meaning in art, the hint line (sub) in the others but recog
  const under = rd.mode === "art" ? v.q : recog ? "" : v.sub;
  const group = el(
    "div",
    { className: "wgroup" },
    el("div", { className: "wline" }, question(v, rd)),
    under ? el("div", { className: "mute", textContent: under }) : null,
  );
  const pic = v.pic ? picEl(v) : null;
  if (pic && recog && !rd.result) pic.style.setProperty("visibility", "hidden");
  const card = el(
    "div",
    { className: "qrow wcard" + (sp && inCorner ? " spk" : "") },
    corner(v),
    pic,
    inCorner ? sp : null,
    group,
  );
  groups.set(card, group);
  if (!inCorner && sp) answerSpeakers.set(card, sp);
  return card;
};
// "My hint": the learner's own cue for the word, written in its card (from the favourites). Before the
// answer a quiet link under the word opens it (in typing it counts as a hint); with the answer, in cards, and
// after a wrong one it shows by itself. Not in recog and audio: they ask the meaning, which the cue gives away
const ownCue = (v) => ownHint(v.vn || v.n, v.sec);
const ownText = (t) =>
  el(
    "div",
    { className: "fb mid own" },
    el("small", { textContent: tr("own.title") }),
    el("span", { textContent: t }),
  );
// typing: the letters typed so far stay in the field when the screen is drawn anew
function ownLink(rd, input) {
  const b = btn(
    tr("own.title"),
    () => {
      const t = input?.value;
      rd.own = true;
      render();
      const a = input && field("answer");
      if (a) a.value = t ?? "";
    },
    "link",
  );
  b.onpointerdown = (e) => e.preventDefault();
  return b;
}
function ownLine(v, rd, show) {
  const t = ownCue(v);
  if (!t) return null;
  return show || rd.own ? ownText(t) : el("div", { className: "hl" }, ownLink(rd));
}
/** @returns {[HTMLElement, HTMLElement]} the top (with the progress bar), the question (the answer is added to it) */
const header = (v, rd) => [roundTop(v, rd), wordCard(v, rd)];
// the rounds of the favourites: all of them (★), or only the hardest (★★)
const FAV_NAME = { fav: tr("fav.all"), fav2: tr("fav.hard") };
const FAV_STAR = { fav: "★", fav2: "★★" };
const nextBtn = () => Object.assign(btn(tr("round.next"), next, "primary"), { id: "next" });
function renderCard(view, v, rd) {
  const parts = header(v, rd),
    group = groups.get(parts[1]),
    sp = answerSpeakers.get(parts[1]);
  const card = el("div", { className: "card q" + (rd.open ? " seen" : "") }, ...parts);
  // the German word big, its speaker beside it; the transcription and the example under it
  const answerBox = (cls) =>
    el(
      "div",
      { className: cls },
      el(
        "div",
        { className: "dline" },
        el("b", { lang: "de", className: v.sec === "modal" ? "sent" : genderOf(v), textContent: v.show }),
        sp || null,
      ),
      ipaEl(v),
      v.ex ? el("span", { lang: "de", textContent: v.ex }) : null,
    );
  if (!rd.open) {
    // the place of the answer is kept (invisible), so the picture and the word do not jump when it appears
    const room = answerBox("fb ans");
    room.style.setProperty("visibility", "hidden");
    group.append(room);
    // and the room of the "Example" link that comes with it
    if (v.sde) group.append(el("div", { className: "hl room" }));
    const own = ownLine(v, rd, false);
    if (own) group.append(own);
    const show = btn(
      tr("cards.show"),
      () => {
        rd.open = true;
        render();
      },
      "primary",
    );
    card.append(el("div", { className: "acts" }, show));
    view.append(card);
    focusLater(show, { preventScroll: true });
    return;
  }
  // the answer appears under the word; the pair stays in the middle
  group.append(answerBox("fb ans"));
  // with the answer: "Example", a quiet link under it that opens the example sentence (and closes it again)
  if (v.sde) {
    const ex = btn(
      rd.ex ? tr("cards.exampleHide") : tr("cards.example"),
      () => {
        rd.ex = !rd.ex;
        render();
      },
      "link",
    );
    ex.setAttribute("aria-expanded", String(!!rd.ex));
    group.append(el("div", { className: "hl" }, ex));
    if (rd.ex)
      group.append(
        el(
          "div",
          { className: "rex cex" },
          el("div", { className: "exline" }, el("div", { lang: "de", textContent: v.sde }), exSpeak(v)),
          el("div", { className: "mute", textContent: v.smean }),
        ),
      );
  }
  const own = ownLine(v, rd, true);
  if (own) group.append(own);
  // two equal buttons: "Didn't know" on the left, "Knew it" on the right, as the arrow keys and a swipe go
  card.append(
    el(
      "div",
      { className: "acts grade" },
      iconBtn(tr("cards.didntKnow"), "x", () => grade(false), "no"),
      iconBtn(tr("cards.knew"), "ok", () => grade(true), "yes"),
    ),
  );
  swipe(parts[1]);
  view.append(card);
}
// a swipe of the word card, once the answer is shown: to the right "Knew it", to the left "Didn't know"
function swipe(node) {
  let x0 = null;
  node.onpointerdown = (e) => {
    if (e.pointerType !== "mouse") x0 = e.clientX;
  };
  node.onpointerup = (e) => {
    if (x0 === null || !round?.open) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 70) grade(dx > 0);
  };
  node.onpointercancel = () => {
    x0 = null;
  };
}
// one answer button of a choice; recog shows a Russian meaning, the others a German word
function optBtn(v, rd, o) {
  const res = rd.result,
    recog = rd.mode === "recog";
  const right = recog
    ? o.key === v.key
    : rd.mode === "art"
      ? o.de === v.art
      : o.key === v.key || o.de === v.de;
  const text = recog ? o.label : o.de;
  const mark = !res ? "" : right ? "good" : text === res.text ? "bad" : "";
  // a note in brackets goes small, on a line of its own: "to spend" / "(money)"
  const note = recog ? text.match(/^(.+?)\s*(\(.+\))$/) : null;
  const b = btn(
    note ? note[1] : text,
    () => {
      if (rd.result) return;
      rd.result = { ok: right, text };
      rd.anim = true;
      buzz(right);
      save(v, right, text);
      render();
      advance();
    },
    mark,
  );
  if (note) b.append(el("small", { className: "onote", textContent: note[2] }));
  // right or wrong: a tick or a cross in a circle at its corner
  if (mark) b.append(el("span", { className: "obadge" }, icon(mark === "good" ? "ok" : "x", 15) || ""));
  b.disabled = !!res;
  return b;
}
// a long translated word (Russian ones run to 17 letters) does not fit half the width: one column then
const longLabel = (l) => /[^\s(]{11,}/.test(l) || l.replace(/\s*\(.*$/, "").length > 22;
function optionsBox(v, rd) {
  // art: always the three articles, in their usual order (the hand learns where each is)
  if (rd.mode === "art")
    return el("div", { className: "opts arts" }, ...ARTICLES.map((a) => optBtn(v, rd, { key: a, de: a })));
  rd.options = rd.options || (rd.mode === "recog" ? recogOptions(v) : options(v));
  const one = rd.mode === "recog" && rd.options.some((o) => longLabel(o.label));
  return el("div", { className: one ? "opts one" : "opts" }, ...rd.options.map((o) => optBtn(v, rd, o)));
}
// under the word in recog: how it sounds, and the example with its translation. What comes with the answer
// has its room from the start (invisible), so the picture and the word do not jump when it appears
function underWord(v, rd, group) {
  const recog = rd.mode === "recog",
    hide = (x) => x.style.setProperty("visibility", "hidden");
  // choice: the sound of the German answer goes with it, in the verdict; under the Russian word it read as
  // the sound of the Russian
  if (!recog) return;
  const chip = ipaEl(v);
  if (chip) group.append(chip);
  if (!v.sde) return;
  const ex = el(
    "div",
    { className: "rex" },
    el("div", { lang: "de", textContent: v.sde }),
    el("div", { className: "mute", textContent: v.smean }),
  );
  if (!rd.result) hide(ex);
  group.append(ex);
}
function renderChoice(view, v, rd) {
  const res = rd.result,
    recog = rd.mode === "recog";
  // recog: the German word is said once, when it comes up
  if (recog && !res && rd.said !== rd.i) {
    rd.said = rd.i;
    sayWord(v);
  }
  const box = optionsBox(v, rd);
  const parts = header(v, rd);
  underWord(v, rd, groups.get(parts[1]));
  const own = recog ? null : ownLine(v, rd, !!res && !res.ok);
  if (own) groups.get(parts[1]).append(own);
  // the verdict and "Next" make one panel at the bottom; their room is kept (invisible) before the
  // answer, so nothing moves when it comes
  const panel = verdict(v, rd, res);
  const card = el(
    "div",
    { className: "card q" },
    ...parts,
    box,
    panel,
    res
      ? el("div", { className: "acts " + (res.ok ? "good" : "bad") }, nextBtn())
      : el("div", { className: "acts slot" }),
  );
  if (res) animOnce(rd, card);
  // no example button in choice (asked for: the screen is about the word); recog shows its example with the
  // answer, the button would give the meaning away before it
  card.append(el("span"));
  view.append(card);
  if (res) focusLater($("next"), { preventScroll: true });
}
// the verdict of a choice: only what the screen does not show yet. Right or wrong is said by the options (a
// green tick, a red cross) and the colour of "Next"; the right word is on its green option, its sound in
// the corner of the word card. The panel adds the forms and the transcription; recog has none to add (its
// word, example and meaning are all above), only "Next"
function verdict(v, rd, res) {
  const ok = !!res?.ok;
  // a modal verb is asked in a sentence with a gap: the sentence whole is what the screen lacks
  let info = rd.mode === "recog" ? "" : [ipaOf(v), v.ex].filter(Boolean).join(" · ");
  if (v.sec === "modal") info = v.show;
  // art: the noun whole in the colour of its gender, with its plural; not even in the hidden room before the answer
  const line =
    rd.mode === "art"
      ? res
        ? el(
            "div",
            { className: "vline", lang: "de" },
            el("span", { className: genderOf(v), textContent: v.show }),
            v.ex ? " · " + v.ex : "",
          )
        : null
      : info
        ? el("div", { className: "vline", lang: "de", textContent: info })
        : null;
  return el("div", { className: "verdict " + (res ? (ok ? "good" : "bad") : "slot") }, line);
}
document.addEventListener("keydown", (e) => {
  if (tab === "stats" || tab === "set" || !round || e.ctrlKey || e.metaKey || e.altKey) return;
  // audio cards: the right arrow is "I know", the left one "Don't know"
  if (round.mode === "audio") {
    if (audioOn && !round.result && round.i < round.list.length && /^Arrow(Right|Left)$/.test(e.key)) {
      e.preventDefault();
      audioAnswer(e.key === "ArrowRight");
    }
    return;
  }
  // a shown card: the right arrow is "Knew it", the left one "Didn't know"
  if (round.mode === "cards" && round.open && round.i < round.list.length) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      grade(e.key === "ArrowRight");
    }
    return;
  }
  if (!["choice", "recog", "art"].includes(round.mode) || round.result) return;
  const b = /** @type {HTMLButtonElement | undefined} */ (
    document.querySelectorAll(".opts button")[Number(e.key) - 1]
  );
  if (b) b.click();
});
// ---- the audio cards: the German word is heard, only its number is seen ----

// "Listen" was tapped once: from then on the words sound by themselves (iOS needs a tap to start the sound)
let audioOn = false;
// "I know" or "Don't know": kept for the summary of this round only, not saved (no passes, no "learned", no mistakes)
function audioAnswer(knew) {
  const rd = round;
  if (!rd || rd.result) return;
  rd.result = { ok: knew, text: "" };
  rd.results.push({ v: rd.list[rd.i], ok: knew, text: "" });
  buzz(knew);
  render();
  advance();
}
function renderAudio(view, v, rd) {
  const res = rd.result;
  if (audioOn && !res && rd.said !== rd.i) {
    rd.said = rd.i;
    sayAudio(v);
  }
  const sp = audioSpeak(v);
  if (sp && !audioOn) sp.style.setProperty("visibility", "hidden");
  // before the answer only the number of the word; after it the word, its sound and its meaning, as in recog
  const group = el("div", { className: "wgroup" });
  if (res)
    group.append(
      el("div", { className: "wline" }, el("div", { className: "ru", lang: "de", textContent: v.show })),
      ipaEl(v) || "",
      el("div", { className: "amean", textContent: onLines(v.q) }),
    );
  else
    group.append(
      el("div", { className: "wline" }, el("div", { className: "ru anum", textContent: String(rd.i + 1) })),
    );
  // the picture would give the meaning away: it comes with the answer (its room is kept)
  const pic = v.pic ? picEl(v) : null;
  if (pic && !res) pic.style.setProperty("visibility", "hidden");
  const word = el("div", { className: "qrow wcard" + (sp ? " spk" : "") }, corner(v), pic, sp, group);
  const card = el("div", { className: "card q audio" }, roundTop(v, rd), word);
  let focus;
  if (!audioOn) {
    focus = btn(
      tr("audio.listen"),
      () => {
        unlockAudio();
        audioOn = true;
        render();
      },
      "primary",
    );
    card.append(el("div", { className: "acts" }, focus));
  } else if (!res)
    card.append(
      el(
        "div",
        { className: "acts grade" },
        iconBtn(tr("audio.dontKnow"), "x", () => audioAnswer(false), "no"),
        iconBtn(tr("audio.know"), "ok", () => audioAnswer(true), "yes"),
      ),
    );
  else {
    card.append(el("div", { className: "acts " + (res.ok ? "good" : "bad") }, nextBtn()));
    animOnce(rd, card);
    focus = $("next");
  }
  view.append(card);
  if (focus) focusLater(focus, { preventScroll: true });
}
function renderLocked(view, sec) {
  view.append(
    el(
      "div",
      { className: "card lockcard" },
      el("div", { className: "lockico" }, lineIcon("lock", 44, 1.8) || ""),
      el("h2", { textContent: SECS[sec] }),
      el("p", { className: "mute", textContent: tr("locked.soon") }),
    ),
  );
}

// ---- the block screen: tiles, the three modes, the open rounds, the word list, favourites ----

// a tile tapped, or a step with the arrows: the modes of the block come into view, if they are not
// there yet (the grid of one level is short: mostly they are)
function showModes() {
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  document
    .querySelector?.(".modes")
    ?.scrollIntoView?.({ block: "nearest", behavior: calm ? "auto" : "smooth" });
}
const pick = (sec, i) => {
  selected[sec] = i;
  delete shownLevel[sec];
  render();
  showModes();
};
// a block is learned when every word of it is (LEARN right answers in a row in "Spelling" without a hint), as in the
// statistics; the passes alone do not make it
const blockLearned = (sec, i, st) =>
  blockItems(sec, i, "type").every((v) => st[v.key] && state(st[v.key]) === "good");
// one tile of the block grid: its number in the level, the fill (the passes), a tick once every word is learned
function blockTile(sec, i, b, st) {
  const t = total(sec, i),
    all = PASSES * CORE.length;
  const x = btn(String(blockNo(sec, i)), () => pick(sec, i), t === all ? "done" : "");
  x.style.setProperty("--fill", Math.round(fill(sec, i) * 100) + "%");
  const learned = blockLearned(sec, i, st);
  const tile = { name: blockName(sec, i), t, all };
  x.setAttribute("aria-label", learned ? tr("block.tile.learned", tile) : tr("block.tile", tile));
  x.title = tr("block.tile.title", { range: blockRange(sec, i) });
  if (learned) x.append(el("small", {}, icon("ok", 11) || "✓"));
  x.setAttribute("aria-pressed", String(i === b));
  return x;
}
// the level whose blocks are shown, while it is not the one of the chosen block (a tab of the levels was tapped)
/** @type {Record<string, string>} */
const shownLevel = {};
// the levels as tabs, each with its share done; under them the blocks of one level only. The next level is
// coming, a closed tab: the first one not open yet of a topic open for some levels (spelling of persons: A2), else B1
function blockGrid(sec, b) {
  const soon = OPEN_LEVELS[sec] ? LEVELS.find((l) => !OPEN_LEVELS[sec].includes(l)) : "B1";
  const list = blocksOf(sec),
    cur = list[b]?.level ?? list[0].level,
    lv = shownLevel[sec] && list.some((x) => x.level === shownLevel[sec]) ? shownLevel[sec] : cur,
    st = stats(sec);
  const tabs = el("div", { className: "segc lvseg" });
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", tr("level.tabs"));
  for (const l of LEVELS) {
    const ids = list.flatMap((x, i) => (x.level === l ? [i] : []));
    if (!ids.length) {
      if (l !== soon) continue;
      const lock = el(
        "button",
        { type: "button", className: "lockb", disabled: true, title: tr("level.lock.title", { level: l }) },
        lockIcon(),
        l,
        el("small", { textContent: tr("level.lock.soon") }),
      );
      lock.setAttribute("aria-label", tr("level.lock.label", { level: l }));
      tabs.append(lock);
      continue;
    }
    const f = ids.reduce((t, i) => t + fill(sec, i), 0) / ids.length,
      fin = ids.filter((i) => blockLearned(sec, i, st)).length;
    const lvb = el(
      "button",
      {
        type: "button",
        onclick: () => {
          if (l === cur) delete shownLevel[sec];
          else shownLevel[sec] = l;
          render();
        },
      },
      l,
      el("small", {
        textContent: fin ? tr("level.learned", { fin, all: ids.length }) : trn("count.block", ids.length),
      }),
      el("i", { className: "lvbar" }, el("b", { style: "width:" + Math.round(f * 100) + "%" })),
    );
    lvb.setAttribute("aria-pressed", String(l === lv));
    lvb.setAttribute("aria-label", trn("level.label", ids.length, { level: l, fin }));
    tabs.append(lvb);
  }
  const grid = el("div", { className: "blocks" });
  grid.setAttribute("aria-label", tr("level.blocks", { level: lv }));
  list.forEach((x, i) => {
    if (x.level === lv) grid.append(blockTile(sec, i, b, st));
  });
  return el("div", { className: "bpick" }, tabs, grid);
}
// the heading of the chosen block, with steps to the block before and after it
function blockHead(sec, b) {
  const step = (d, text, name) => {
    const to = b + d,
      x = withIcon(
        btn(text, () => pick(sec, to), "bstep"),
        d < 0 ? "prev" : "next",
        22,
        2.2,
      );
    const ok = to >= 0 && to < nBlocks(sec);
    x.disabled = !ok;
    x.setAttribute("aria-label", ok ? tr("block.step.label", { dir: name, name: blockName(sec, to) }) : name);
    if (ok) x.title = tr("block.step.title", { dir: name, name: blockName(sec, to) });
    return x;
  };
  return el(
    "div",
    { className: "sec modes-h bhead" },
    step(-1, "‹", tr("block.prev")),
    el(
      "span",
      {},
      tr("round.block", { name: blockName(sec, b) }),
      el("i", { textContent: SEC_HINT[sec] ? " · " + SEC_HINT[sec] : "" }),
    ),
    step(1, "›", tr("block.next")),
  );
}

const SEC_HINT = {
  per: tr("sec.hint.per"),
  prat: tr("sec.hint.prat"),
  perf: tr("sec.hint.perf"),
  prep: tr("sec.hint.prep"),
  noun: tr("sec.hint.noun"),
  plur: tr("sec.hint.plur"),
  comp: tr("sec.hint.comp"),
  modal: tr("sec.hint.modal"),
};

// what is unfinished, with a small action after it: start over, or drop it
function openNote(r, act, fn) {
  const n = el("small", { className: "unf" }, tr("stage.unfinished", { done: done(r), all: r.size }));
  if (act) n.append(" · ", btn(act, fn, "inl"));
  return n;
}
// one mode of the block: its label, the dots of passes done, and the button to go on or start
function stageRow(sec, b, m, i, lead, o) {
  const n = passes(sec, b, m);
  const extra =
    sec === "per" && n < PASSES ? " (" + PERSONS[PAIRS[n][0]][0] + ", " + PERSONS[PAIRS[n][1]][0] + ")" : "";
  const fresh = () => {
    selected[sec] = b;
    start(sec, shuffle(blockItems(sec, b, m)), m, b);
  };
  const label = el(
    "span",
    {},
    i + 1 + ". " + MODES[m],
    el("small", { className: "hint", textContent: MODE_HINT[m] }),
  );
  // audio: nothing is kept, so no passes and nothing unfinished; it starts afresh every time
  if (m === "audio")
    return el(
      "div",
      { className: "stage" },
      label,
      el("span", { className: "dots" }),
      btn(tr("stage.start"), fresh),
    );
  if (o) label.append(openNote(o, tr("stage.restart"), fresh));
  const kind = m === lead ? "primary" : "";
  const go = o
    ? btn(
        tr("stage.resume"),
        () => {
          selected[sec] = b;
          resume(o.id);
        },
        kind,
      )
    : btn(n >= PASSES ? tr("again") : tr("stage.pass", { n: n + 1 }) + extra, fresh, kind);
  return el(
    "div",
    { className: "stage" },
    label,
    el("span", {
      className: "dots",
      textContent: "●".repeat(n) + "○".repeat(PASSES - n),
      title: tr("stage.dots", { n, all: PASSES }),
    }),
    go,
  );
}
function modesCard(sec, b) {
  const card = el("div", { className: "card lst modes" });
  const todo = nextMode(sec, b);
  // one primary button: an unfinished pass of the next mode, else any unfinished one, else the next pass
  const modes = modesOf(sec);
  const openOf = Object.fromEntries(modes.map((m) => [m, openFor(sec, b, m)]));
  const lead = todo && openOf[todo] ? todo : modes.find((m) => openOf[m]) || todo;
  for (const [i, m] of modes.entries()) card.append(stageRow(sec, b, m, i, lead, openOf[m]));
  return card;
}

// favourite and error rounds that were left unfinished
function otherRounds(sec) {
  return openRounds(sec)
    .filter((r) => r.kind !== "block")
    .map((r) =>
      el(
        "div",
        { className: "stage" },
        el(
          "span",
          {},
          tr("stage.other", {
            what: FAV_NAME[r.kind] ? FAV_STAR[r.kind] + " " + FAV_NAME[r.kind] : tr("round.errors"),
            mode: MODES[r.mode],
          }),
          openNote(r, tr("stage.drop"), () => {
            abandon(r.id);
            render();
          }),
        ),
        btn(tr("stage.resume"), () => resume(r.id)),
      ),
    );
}
function badRow(sec, bad) {
  return el(
    "div",
    { className: "stage" },
    el(
      "span",
      {},
      tr("errors.all"),
      el("small", {
        className: "mute",
        style: "display:block",
        textContent: trn("count.word", bad.length),
      }),
    ),
    btn(tr("errors.repeat"), () => start(sec, shuffle(bad).slice(0, ROUND), "choice", null, "err")),
  );
}
// the block's words, each with its star (for those who may keep favourites)
// the list stays open, and the screen where it was, after a word's dictionary page (the back returns here)
const wordsOpen = {};
let wordsBack = { sec: "", y: 0 };
// a word of the list opens its page in the dictionary (the sentences of the modal verbs have none)
function openInDict(sec, w) {
  wordsBack = { sec, y: window.scrollY ?? 0 };
  showInDict(dictIdOf(sec, w.n));
}
function wordsDetails(sec, b) {
  const words = blockWords(sec, b);
  const link = sec !== "modal";
  if (wordsBack.sec === sec) {
    const y = wordsBack.y;
    wordsBack = { sec: "", y: 0 };
    // after go() has scrolled to the top
    setTimeout(() => window.scrollTo?.(0, y), 0);
  }
  const d = el(
    "details",
    { className: "more", open: !!wordsOpen[sec] },
    el(
      "summary",
      {},
      el("span", { textContent: tr("block.words") }),
      el("span", { textContent: String(words.length) }),
    ),
    el(
      "div",
      { className: "wlist" },
      ...words.map((w) => {
        const text = [
          el(
            "span",
            { className: "wde", lang: "de" },
            w.sec === "noun"
              ? el("span", { className: genderOf(w), textContent: w.de })
              : w.sec === "modal"
                ? w.show
                : w.de,
            ipaOf(w) ? el("small", { className: "ipa", textContent: ipaOf(w) }) : null,
          ),
          el("span", { className: "wru", textContent: w.mean }),
        ];
        const open = link
          ? el(
              "button",
              {
                type: "button",
                className: "wopen",
                title: tr("block.inDict", { word: w.de }),
                onclick: () => openInDict(sec, w),
              },
              ...text,
              withIcon(el("span", { className: "chv", textContent: "›" }), "next", 18),
            )
          : null;
        return el(
          "div",
          { className: "wrow" },
          ...(open ? [open] : text),
          wordSpeak(sec, w),
          starBtn({ sec, n: w.n }, () => updFavCard()),
        );
      }),
    ),
  );
  d.ontoggle = () => {
    wordsOpen[sec] = d.open;
  };
  return d;
}
function moreCard(sec, b) {
  const more = el("div", { className: "card lst" }),
    bad = badItems(sec);
  more.append(...otherRounds(sec));
  if (bad.length) more.append(badRow(sec, bad));
  more.append(wordsDetails(sec, b));
  if (posOf(sec).id === "verb") more.append(allVerbs());
  return more;
}

// a long list of favourites shows its first FAV_SHOWN words, the ★★ ones first, and a button for the rest;
// a list only a little longer is shown whole: a button for two more words is not worth it
const FAV_SHOWN = 12;
const favOpen = {};
/** @param {Item[]} fw @param {Set<number>} hard @param {() => void} redraw */
function favChips(sec, fw, hard, redraw) {
  const words = [...fw.filter((w) => hard.has(w.n)), ...fw.filter((w) => !hard.has(w.n))];
  const long = words.length > FAV_SHOWN + 3,
    shown = long && !favOpen[sec] ? words.slice(0, FAV_SHOWN) : words;
  const chips = el(
    "div",
    { className: "chips" },
    ...shown.map((w) => {
      // a tap opens the word's card: its meaning, example, progress and stars
      const c = el("button", {
        type: "button",
        className: "fchip",
        lang: "de",
        textContent: (hard.has(w.n) ? "★★ " : "★ ") + (w.sec === "noun" ? "" : w.de),
        // the card in view then, not this one: a sync may have drawn the screen anew meanwhile
        onclick: () => openWordSheet(w, sec, () => updFavCard()),
      });
      if (w.sec === "noun") c.append(el("span", { className: genderOf(w), textContent: w.de }));
      c.setAttribute("aria-haspopup", "dialog");
      c.setAttribute("data-n", String(w.n));
      return c;
    }),
  );
  if (!long) return [chips];
  const more = btn(
    favOpen[sec] ? tr("fav.less") : tr("fav.more", { n: words.length }),
    () => {
      favOpen[sec] = !favOpen[sec];
      redraw();
    },
    "link fall",
  );
  more.setAttribute("aria-expanded", String(!!favOpen[sec]));
  return [chips, more];
}

// favourites: a section of their own, right under the block; the second value redraws it.
// The training comes first, under the list switch: a long list of words would push it out of sight
// With ★★ words there are two lists to train: all the favourites, or only the hardest
const favPick = {};
/** @returns {[HTMLElement, () => void]} */
function favSection(sec) {
  const favCard = el("div", { className: "card favc" });
  const pickRow = (all, two) => {
    const seg = (k, text) => {
      const b = btn(
        text,
        () => {
          favPick[sec] = k;
          fillFav();
        },
        "seg" + ((favPick[sec] || "fav") === k ? " on" : ""),
      );
      b.setAttribute("aria-pressed", String((favPick[sec] || "fav") === k));
      return b;
    };
    return el(
      "div",
      { className: "segs" },
      seg("fav", tr("fav.seg.all", { n: all.length })),
      seg("fav2", tr("fav.seg.hard", { n: two.length })),
    );
  };
  const filled = (all, two) => {
    const k = two.length && favPick[sec] === "fav2" ? "fav2" : "fav";
    const fw = k === "fav2" ? two : all,
      hard = new Set(two.map((w) => w.n));
    return [
      two.length
        ? pickRow(all, two)
        : el(
            "div",
            { className: "fhead" },
            el("span", { textContent: trn("count.word", fw.length) }),
            el("small", { className: "mute", textContent: tr("fav.fromAll") }),
          ),
      el(
        "div",
        { className: "acts fmodes" },
        ...modesOf(sec).map((m) =>
          btn(
            MODES[m],
            () => start(sec, favList(sec, k === "fav2"), m, null, k),
            m === "cards" ? "primary" : "",
          ),
        ),
      ),
      ...favChips(sec, fw, hard, fillFav),
      el("p", {
        className: "mute",
        textContent:
          (sec === "per" ? tr("fav.mix.per") : tr("fav.mix")) + (two.length ? "" : " " + tr("fav.tip.hard")),
      }),
    ];
  };
  const fillFav = () => {
    favCard.textContent = "";
    const all = favWords(sec),
      two = favWords(sec, true);
    if (!all.length)
      favCard.append(
        el("p", {
          className: "mute",
          textContent: tr("fav.empty"),
        }),
      );
    else favCard.append(...filled(all, two));
    starify(favCard);
  };
  return [favCard, fillFav];
}

function renderBlocks(view, sec) {
  if (!loaded) {
    view.append(el("div", { className: "card", textContent: tr("loading.progress") }));
    return;
  }
  const b = selected[sec] ?? firstOpen(sec);
  const grid = blockGrid(sec, b),
    card = modesCard(sec, b),
    more = moreCard(sec, b);
  const [favCard, fillFav] = favSection(sec);
  const pp = posOf(sec);
  view.append(
    pageTop(pp.name, TOPIC_SUB[sec], "home", tr("nav.learn")),
    ...(pp.topics.length > 1 ? [topicTabs(pp, sec)] : []),
    grid,
    blockHead(sec, b),
    card,
    el("div", { className: "sec", textContent: tr("fav.heading") }),
    favCard,
    el("div", { className: "sec", textContent: tr("more.heading") }),
    more,
  );
  setUpdFavCard(fillFav);
  fillFav();
}

// ---- the end of a round: the score, the mistakes, where to go next ----

function resultLabel(rs, rd) {
  const where = FAV_NAME[rd.kind]
    ? FAV_NAME[rd.kind]
    : rd.block === null
      ? tr("round.errors")
      : tr("round.block", { name: blockName(rs, rd.block) });
  return tr("round.where", { what: where, mode: MODES[rd.mode], sec: SECS[rs] });
}
// the words to go over: the German word big, the meaning under it, the speaker; what was answered, struck
function missList(rs, miss) {
  const list = el("div", { className: "errs" });
  for (const r of miss)
    list.append(
      el(
        "div",
        { className: "err" },
        el(
          "span",
          {},
          el("b", { lang: "de", textContent: r.v.show }),
          el("small", {}, r.v.q, r.text ? el("s", { lang: "de", textContent: r.text }) : null),
        ),
        wordSpeak(rs, r.v),
      ),
    );
  return list;
}
// the share of right answers as a ring, the score in its middle
function scoreRing(good, all) {
  const r = 52,
    c = 2 * Math.PI * r;
  const ring = svgEl({ viewBox: "0 0 128 128", width: "128", height: "128", "aria-hidden": "true" }, [
    ["circle", { cx: "64", cy: "64", r: String(r), class: "rtrack" }],
    [
      "circle",
      {
        cx: "64",
        cy: "64",
        r: String(r),
        class: "rfill",
        "stroke-dasharray": (all ? (good / all) * c : 0).toFixed(1) + " " + c.toFixed(1),
        transform: "rotate(-90 64 64)",
      },
    ],
  ]);
  return el(
    "div",
    { className: "ring" },
    ring,
    // the right answers big, how many there were small under them: "50 of 56" in one line runs onto the ring
    el(
      "div",
      { className: "score" },
      el("b", { textContent: String(good) }),
      " ",
      el("small", { textContent: tr("result.of", { all }) }),
    ),
  );
}
const praise = (good, all) =>
  good === all
    ? tr("result.perfect")
    : good / all >= 0.7
      ? tr("result.good")
      : good / all >= 0.4
        ? tr("result.fair")
        : tr("result.poor");
// "Next": the next pass in this block, else in another one
function nextRun(rs, b, row, kind = "primary") {
  const order = [b, ...Array.from({ length: nBlocks(rs) }, (_, i) => i).filter((i) => i !== b)];
  const target = order.find((i) => nextMode(rs, i));
  if (target === undefined) return;
  const m = nextMode(rs, target);
  const go = btn(
    tr("result.next", { mode: MODES[m], n: passes(rs, target, m) + 1 }),
    () => {
      selected[rs] = target;
      start(rs, shuffle(blockItems(rs, target, m)), m, target);
    },
    kind,
  );
  // another block: said under the label, so the button stays one line
  if (target !== b)
    go.append(el("small", { textContent: tr("result.nextBlock", { name: blockName(rs, target) }) }));
  row.append(go);
}
// the passes of a block's mode as short bars: done ones filled
function passBars(rs, rd) {
  if (rd.kind !== "block" || rd.block === null) return null;
  const n = passes(rs, rd.block, rd.mode);
  return el(
    "div",
    { className: "pass" },
    el(
      "div",
      { className: "pbars", "aria-hidden": "true" },
      ...Array.from({ length: PASSES }, (_, i) => el("i", { className: i < n ? "on" : "" })),
    ),
    el("small", {
      className: "mute",
      textContent: tr("result.pass", { n: Math.min(n, PASSES), all: PASSES }),
    }),
  );
}
function renderResults(view, rd) {
  const good = rd.results.filter((r) => r.ok).length,
    miss = rd.results.filter((r) => !r.ok),
    rs = rd.sec,
    all = rd.results.length;
  // the ring, the praise and where you are at the top; the words to go over under it; the buttons at the bottom
  const mid = el(
    "div",
    { className: "ctr" },
    scoreRing(good, all),
    el("div", { className: "cap" + (miss.length ? "" : " good"), textContent: praise(good, all) }),
    el("div", { className: "mute sub", textContent: resultLabel(rs, rd) }),
    rd.mode === "audio" ? null : passBars(rs, rd),
  );
  const card = el("div", { className: "card q res" }, roundTop(null, rd), mid);
  animOnce({ anim: true }, card);
  if (miss.length)
    mid.append(
      el("div", {
        className: "sec",
        textContent: trn("result.toRepeat", miss.length),
      }),
      missList(rs, miss),
    );
  const again = miss.map((r) => r.v),
    mode = rd.mode,
    kind = rd.kind;
  const row = el("div", { className: "acts col" });
  // mistakes first: going over them now is what helps most; the next pass right after
  if (again.length)
    row.append(
      btn(
        trn("result.repeat", again.length),
        () => start(rs, again, mode, null, FAV_NAME[kind] ? kind : "err"),
        "primary",
      ),
    );
  if (rd.block !== null && mode === "audio")
    row.append(
      btn(
        tr("again"),
        () => start(rs, shuffle(blockItems(rs, rd.block, mode)), mode, rd.block),
        again.length ? "" : "primary",
      ),
    );
  else if (rd.block !== null) nextRun(rs, rd.block, row, again.length ? "" : "primary");
  if (FAV_NAME[kind])
    row.append(
      btn(
        tr("again"),
        () => start(rs, favList(rs, kind === "fav2"), mode, null, kind),
        again.length ? "" : "primary",
      ),
    );
  row.append(
    btn(tr("round.toBlocks"), () => {
      setRound(null);
      render();
    }),
  );
  card.append(row);
  view.append(card);
}

// ---- the spelling mode: type the German word ----

const SPELL_HOLD = {
  inf: "Infinitiv",
  per: tr("spell.hold.per"),
  modal: tr("spell.hold.modal"),
  prat: "Präteritum, er/sie/es",
  perf: "hat/ist + Partizip II",
  noun: tr("spell.hold.noun"),
  plur: tr("spell.hold.plur"),
  prep: tr("spell.hold.prep"),
  adj: tr("spell.hold.adj"),
  comp: tr("spell.hold.comp"),
  wfrag: tr("spell.hold.wfrag"),
  num: tr("spell.hold.num"),
  adv: tr("spell.hold.adv"),
  conj: tr("spell.hold.conj"),
};
const SPELL_LABEL = {
  noun: tr("spell.label.noun"),
  plur: tr("spell.label.plur"),
  prep: tr("spell.label.prep"),
  adj: tr("spell.label.adj"),
  comp: tr("spell.label.comp"),
  wfrag: tr("spell.label.wfrag"),
  num: tr("spell.label.num"),
  adv: tr("spell.label.adv"),
  conj: tr("spell.label.conj"),
  inf: tr("spell.label.inf"),
  per: tr("spell.label.per"),
  modal: tr("spell.label.modal"),
  prat: tr("spell.label.prat"),
};
function spellInput(v, res) {
  const input = el("input", {
    id: "answer",
    type: "text",
    lang: "de",
    autocomplete: "off",
    spellcheck: false,
    placeholder: SPELL_HOLD[v.sec] ?? "",
    value: res ? res.text : "",
    readOnly: !!res,
    className: res ? (res.ok ? "good" : "bad") : "",
  });
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("aria-label", SPELL_LABEL[v.sec] ?? tr("spell.label.perf"));
  return input;
}
function hintText(v) {
  if (v.sec !== "perf") return tr("spell.hint", { start: v.de.slice(0, 2), len: v.de.length });
  const p = { aux: v.aux, start: v.part.slice(0, 2), len: v.part.length };
  return v.mid ? tr("spell.hint.perfRefl", p) : tr("spell.hint.perf", p);
}
// iOS keeps the page as tall as the screen when the keyboard comes up, and scrolls all of it up to show
// the field: the cross and the word went out of sight. While the field has the focus the round takes the
// height of the part above the keyboard (the visual viewport) and stays scrolled to its top
let kbUp = false;
function fitAboveKeyboard() {
  const vv = window.visualViewport;
  if (!kbUp || !vv) return;
  document.documentElement?.style?.setProperty("--vvh", Math.round(vv.height) + "px");
  window.scrollTo?.(0, 0);
}
// Safari sends no blur when the field leaves the page with the focus in it (the answer redraws the round):
// every screen starts with the keyboard down (render), and a new field that takes the focus raises it again.
// Else the level and the star stayed hidden in the next round, choice too
export function keyboardUp(on) {
  kbUp = on;
  document.body?.classList?.toggle("kbup", on);
  // once more after iOS has scrolled to the field (its keyboard may already be up: no resize then)
  if (on) {
    fitAboveKeyboard();
    setTimeout(fitAboveKeyboard, 350);
  } else document.documentElement?.style?.removeProperty("--vvh");
}
window.visualViewport?.addEventListener("resize", fitAboveKeyboard);
// "Check" sits in the field, at its end, as in a messenger: the room under the field stays free
function spellField(input) {
  input.setAttribute("enterkeyhint", "go");
  const go = el("button", { type: "submit", className: "go", title: tr("spell.check") });
  go.setAttribute("aria-label", tr("spell.check"));
  const i = icon("go", 22);
  if (i) go.append(i);
  // keep the keyboard up while the finger is down: the round does not jump under it before the click
  go.onpointerdown = (e) => e.preventDefault();
  return el("div", { className: "ifield" }, input, go);
}
// before the answer: the umlaut keys; under the word the hint and "Don't know" ("Check" is in the field,
// spellField)
function spellTools(form, input, v, rd, group) {
  const keys = el("div", { className: "keys" });
  const type = (c) => {
    input.setRangeText(
      c,
      input.selectionStart ?? input.value.length,
      input.selectionEnd ?? input.value.length,
      "end",
    );
    input.focus();
  };
  for (const c of ["ä", "ö", "ü", "ß"]) {
    const b = btn(c, (e) => {
      // a click from the keyboard (Enter, Space) or a screen reader; a finger or a mouse typed on the touch
      if (e?.detail === 0) type(c);
    });
    // the letter goes in as the finger touches it, as on the keyboard. On a click iPhone lost taps: the
    // keyboard and the round above it move a little while the finger is down (its suggestions bar, the
    // resize of the page to the part above it), and a click whose finger moved off the button never comes.
    // Preventing the default keeps the focus in the field: the keyboard stays up
    b.onpointerdown = (e) => {
      e.preventDefault();
      type(c);
    };
    keys.append(b);
  }
  const cue = ownCue(v);
  const note = el("div", { id: "note" });
  if (rd.hint) {
    note.className = "fb mid";
    note.textContent = hintText(v);
  }
  // on a short screen the picture hides while the keyboard is up
  input.onfocus = () => {
    form.classList?.add("kb");
    keyboardUp(true);
  };
  input.onblur = () => {
    form.classList?.remove("kb");
    keyboardUp(false);
  };
  form.append(keys);
  // the hint and "Don't know": quiet links under the word, the hint itself under them. A tap keeps the focus in
  // the field: else the keyboard went down on the finger, the round moved and the tap missed the link
  const hint = btn(
    tr("spell.hintLink"),
    () => {
      const t = input.value;
      rd.hint = true;
      render();
      const a = field("answer");
      if (a) a.value = t;
    },
    "link",
  );
  const skip = btn(tr("spell.skip"), () => answer("", true), "link");
  for (const b of [hint, skip]) b.onpointerdown = (e) => e.preventDefault();
  const own = cue && !rd.own ? ownLink(rd, input) : null;
  const links = el("div", { className: "hl" }, own, hint, skip);
  group?.append(links);
  if (cue && rd.own) group?.append(ownText(cue));
  group?.append(note);
}
// the right word with the letters the answer missed or got wrong marked (a longest common subsequence)
function marked(right, typed) {
  const a = Array.from(right),
    b = Array.from(typed.toLowerCase());
  const lo = a.map((ch) => ch.toLowerCase());
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = lo[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  // nothing in common worth showing: the word as it is
  if (L[0][0] < Math.ceil(a.length / 2)) return [right];
  const out = [];
  let i = 0,
    j = 0,
    run = "";
  while (i < a.length) {
    if (j < b.length && lo[i] === b[j]) {
      run += a[i];
      i++;
      j++;
    } else if (j < b.length && L[i][j + 1] >= L[i + 1][j]) j++;
    else {
      if (run) out.push(run);
      run = "";
      out.push(el("mark", { textContent: a[i] }));
      i++;
    }
  }
  if (run) out.push(run);
  return out;
}
// after the answer: a panel at the bottom with only what the screen does not show yet. The field says right
// or wrong (green, or red and struck through), "Next" in its colour too. A wrong answer, or a right one
// with a slip ("ae" for "ä"), gets the right word with the letters it missed marked; the forms under it. A
// modal verb always gets its sentence whole: the field holds only the verb
function spellVerdict(form, v, res) {
  const exact = res.ok && res.exact;
  const word = res.text ? marked(v.show, res.text) : [v.show];
  form.append(
    el(
      "div",
      { className: "fb " + (res.ok ? "good" : "bad") },
      res.ok && !exact ? el("div", { className: "vnote", textContent: tr("spell.slip") }) : null,
      exact && v.sec !== "modal" && v.sec !== "noun"
        ? null
        : el("b", { lang: "de", className: v.sec === "modal" ? "sent" : genderOf(v) }, ...word),
      v.ex ? el("span", { lang: "de", textContent: v.ex }) : null,
      // inside the panel: append() would write a null out as text, and "Next" must follow the panel
      !res.ok && ownCue(v) ? ownText(ownCue(v)) : null,
    ),
    el(
      "div",
      { className: "acts " + (res.ok ? "good" : "bad") },
      el("button", { type: "submit", id: "next", className: "primary", textContent: tr("round.next") }),
    ),
  );
}
function renderSpelling(view, v, rd) {
  const res = rd.result;
  const [top, card] = header(v, rd);
  const input = spellInput(v, res);
  const form = el(
    "form",
    {
      className: "card q",
      onsubmit: (e) => {
        e.preventDefault();
        if (res) next();
        else answer(input.value);
      },
    },
    top,
    card,
    res ? input : spellField(input),
  );
  if (res) {
    spellVerdict(form, v, res);
    animOnce(rd, form);
  } else spellTools(form, input, v, rd, groups.get(card));
  // no example sentence in typing, before the answer or after it: it would give the word away, and the
  // round keeps its room for the field and the keyboard
  view.append(form);
  if (res) focusLater($("next"), { preventScroll: true });
  else focusLater(input);
}

export function renderQuiz(view) {
  const sec = tab;
  if (LOCKED[sec]) return renderLocked(view, sec);
  if (!round) return renderBlocks(view, sec);
  if (round.i >= round.list.length) return renderResults(view, round);
  const v = round.list[round.i];
  if (round.mode === "cards") return renderCard(view, v, round);
  if (round.mode === "audio") return renderAudio(view, v, round);
  if (round.mode === "choice" || round.mode === "recog" || round.mode === "art")
    return renderChoice(view, v, round);
  return renderSpelling(view, v, round);
}
