# Wortzack

German vocabulary trainer (A1–B1) for Russian speakers preparing for the Goethe, telc and ÖSD exams.

**https://wortzack.github.io/**

670 verbs with translation, IPA, audio, Perfekt and examples. The data also has 195 B2 verbs, hidden for now (`LEVELS` in `js/config.js`). Nouns, adjectives, prepositions and question words are in the data but locked (`LOCKED` in `js/config.js`). Words are learned in blocks of 10 in three modes (cards, choice, spelling), with favourites, statistics, Google sync and offline use (PWA).

Levels follow the official lists: [A1](https://www.goethe.de/pro/relaunch/prf/de/A1_SD1_Wortliste_02.pdf), [A2](https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_A2_Wortliste.pdf), [B1](https://www.goethe.de/pro/relaunch/prf/de/Goethe-Zertifikat_B1_Wortliste.pdf), [DTZ](https://www.goethe.de/resources/files/pdf209/dtz_wortliste.pdf). There is no official B2 list: B2 verbs are the most frequent ones in [DeReWo](https://www.ids-mannheim.de/en/s/corpus-linguistics/projects/methods-of-analysis/corpus-based-lemma-and-word-form-lists/) missing from A1–B1, checked against Goethe and telc B2 model tests.

## Development

Node.js 22+. No build step for the code: plain ES modules, served as they are.

```sh
npm ci
python3 -m http.server   # http://localhost:8000 (file:// does not work)
npm run build            # index.html, manifest, words.html, sw.js: after any change
npm run check            # format, lint, types, tests (what CI runs)
npx playwright install chromium && npm run e2e
```

The site is GitHub Pages from `main`.

| Where              | What                                                                           |
| ------------------ | ------------------------------------------------------------------------------ |
| `js/`              | the app, entry `main.js`; types in `types.d.ts` and JSDoc                      |
| `data/`            | German words; translations in `data/<language>/`                               |
| `lang/`            | interface texts, one file per language                                         |
| `site/`            | templates and texts of `index.html`, the manifest, `words.html`                |
| `audio/`, `tools/` | recordings; build and audio scripts                                            |
| `tests/`, `e2e/`   | `node:test` with a DOM stub; Playwright                                        |
| `docs/`            | [sign-in, sync, online counter](docs/cloud.md), [analytics](docs/analytics.md) |

## Rules

- **A word's number is its place in the list** (statistics and favourites are kept by it): add words only at the end, never reorder.
- Add a word to `data/<list>.json` and to every `data/<language>/<list>.json`, in the same order.
- Don't edit `index.html`, `manifest.webmanifest` or `words.html` by hand (edit `site/` and `tools/`), nor the file list in `sw.js`: `npm run build` writes them.
- Module names must not repeat across `js/` (the tests join the modules into one script). Don't read an importing module's values at the top level: imports are circular.
- CSP: no inline scripts or styles, no `style` attributes, no `innerHTML`. A new external address goes into the policy first.
- If you re-record mp3 files, raise `AUDIO` in `sw.js`.

## Words and audio

```json
{
  "de": "gehen",
  "level": "A1",
  "ipa": "ˈɡeːən",
  "pic": "🚶",
  "example": { "de": "Ich gehe nach Hause." },
  "present": ["gehe", "gehst", "geht", "gehen", "geht", "gehen"],
  "perfekt": { "aux": "ist", "participle": "gegangen", "reason": "motion", "example": { "de": "…" } },
  "synonyms": ["laufen"]
}
```

Its translation: `{ "de": "gehen", "tr": "…", "example": "…", "perfektExample": "…" }`, optionally `note` and `perfektNote`. Other lists have their own fields (`art`, `pl`, `comp`, `sup`, `case`, `also`); `tests/data.test.js` checks them all. Synonyms link both ways.

New words are recorded with `python3 tools/make-audio.py <model.onnx> --only-new`, once for each voice (Thorsten and Kerstin, Piper); setup is described at the top of the script.

The picture of a shared link is drawn by `node tools/make-og.js`; run it when the number of verbs or the levels change.

## Languages

The language is the one chosen in the settings, saved on the device; else Russian for who already has progress or has Russian among the device languages, else English (`pickLang`). A language in `UNFINISHED` (now English) is never picked by itself, and what it has not translated shows in Russian. "My hint" is kept for each language apart.

The code takes texts by key: `tr("quiz.streak", { n })`, `trn("count.block", n)` for plurals, `trNodes` for texts with links. Write the whole key literally and translate whole phrases; the tests check keys, parameters and plural forms.

A new language needs `lang/<code>.json`, a complete `data/<code>/`, `site/<code>.json`, the code in `LANGS` (`js/i18n.js`), `data/<code>` in `tools/build-sw.js`, and its own `privacy.html`, `licenses.html`, `llms.txt` (the English ones are in `en/`). The site builders still build Russian only (`tools/site-texts.js`). English: `lang/en.json` is ready, `data/en/` has the A1, A2 and B1 verbs in full and short meanings for much of the rest.

## Licence

© 2026 Wortzack. All rights reserved: the repository is public only because free GitHub Pages requires it. Third-party material keeps its own licence: IPA from Wiktionary (CC BY-SA 4.0), voices Thorsten and Kerstin (Piper, CC0), Inter font (SIL OFL 1.1). See `licenses.html`.
