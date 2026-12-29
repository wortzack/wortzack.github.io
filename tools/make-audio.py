#!/usr/bin/env python3
"""Makes audio for every verb in data/verbs.json with a Piper voice: Thorsten or Kerstin (both CC0).
Thorsten (the main voice):
  audio/<word>.mp3 and audio/slow/<word>.mp3          the word, normal and slow
  audio/ex/<word>.mp3 and audio/ex/slow/<word>.mp3    its example sentence, normal and slow
Any other voice gets the same four folders under audio/<voice>/, e.g. audio/kerstin/slow/<word>.mp3.
The voice is the second part of the model's file name (de_DE-kerstin-medium.onnx: kerstin).

Set up once (any folder outside the repo):
  python3 -m venv pv && ./pv/bin/pip install piper-tts
  curl -L -O https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx
  curl -L -O https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx.json
  curl -L -O https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/kerstin/medium/de_DE-kerstin-medium.onnx
  curl -L -O https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/kerstin/medium/de_DE-kerstin-medium.onnx.json
Run from the repo root (needs ffmpeg):
  ./pv/bin/python tools/make-audio.py path/to/de_DE-thorsten-medium.onnx [--only-new]
  ./pv/bin/python tools/make-audio.py path/to/de_DE-kerstin-medium.onnx [--only-new]

With --say: the other topics, A1 and A2, Perfekt and Präteritum up to B1 (see SAY in js/audio.js): what their answer shows and the example,
in audio/say/<text>.mp3 and audio/say/slow/<text>.mp3 (audio/kerstin/say/… for Kerstin). The texts:
  Perfekt "er hat gemacht" and its example, Präteritum "er ging", the modal sentences filled in,
  nouns "der Vater", adjectives, prepositions and question words with their examples.

The file name comes from the word: lower case, ä ö ü ß as ae oe ue ss, anything else as _ (see audioName in js/audio.js).
"""
import json, os, re, subprocess, sys, tempfile, wave

from piper import PiperVoice
from piper.config import SynthesisConfig

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def speeds(out):
    """(folder, how much longer each sound lasts, where the text comes from)"""
    return [
        (out, 1.0, lambda v: v["de"]),
        (os.path.join(out, "slow"), 1.7, lambda v: v["de"]),
        (os.path.join(out, "ex"), 1.0, lambda v: v["example"]["de"]),
        (os.path.join(out, "ex", "slow"), 1.7, lambda v: v["example"]["de"]),
    ]


def slug(de):
    s = de.lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")


def load(name):
    with open(os.path.join(ROOT, "data", name + ".json"), encoding="utf-8") as f:
        return json.load(f)


PERSONS = ["ich", "du", "er", "wir", "ihr", "sie"]  # as said (js/audio.js: said)


def say_texts():
    """the texts of the other topics, A1 and A2, as the app shows them (js/data.js)"""
    low = ("A1", "A2")
    out = []
    for v in load("verbs"):
        # Perfekt and Präteritum up to B1, as the verbs' own recordings
        if v["level"] not in low + ("B1",):
            continue
        p = v["perfekt"]
        mid = "sich " if v["de"].startswith("sich ") else ""
        out += ["er " + p["aux"] + " " + mid + p["participle"], p["example"]["de"], "er " + v["praeteritum"][2]]
        # the persons (A1): each form with its pronoun, and the verb's example
        if v["level"] == "A1":
            out += [pr + " " + f for pr, f in zip(PERSONS, v["present"])] + [v["example"]["de"]]
    for d in load("modals"):
        a = d["answer"]
        out.append(d["de"].replace("___", a[0].upper() + a[1:] if d["de"].startswith("___") else a))
    for name in ("nouns", "adjs", "preps", "questions", "numbers", "adverbs", "conjunctions"):
        for d in load(name):
            if d["level"] in low:
                out += [(d["art"] + " " if name == "nouns" else "") + d["de"], d["example"]["de"]]
                if name == "nouns":
                    out.append("die " + d["pl"])
                if name == "adjs" and d.get("comp"):
                    out.append(d["comp"])
    return list(dict.fromkeys(out))


def make(voice, text, target, scale, tmp):
    wav = os.path.join(tmp, "x.wav")
    with wave.open(wav, "wb") as f:
        voice.synthesize_wav(text, f, SynthesisConfig(length_scale=scale))
    trim = "silenceremove=start_periods=1:start_threshold=-45dB"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", wav, "-af",
         f"{trim},areverse,{trim},areverse,loudnorm=I=-18:TP=-2",
         "-ac", "1", "-ar", "22050", "-c:a", "libmp3lame", "-b:a", "48k", target],
        check=True,
    )
    os.remove(wav)


def main_say(model, only_new):
    name = os.path.basename(model).split("-")[1]
    out = os.path.join(ROOT, "audio", "say") if name == "thorsten" else os.path.join(ROOT, "audio", name, "say")
    texts = say_texts()
    names = {}
    for t in texts:
        n = slug(t)
        assert names.setdefault(n, t) == t or slug(names[n]) == n, "two texts share a file name: " + t
    voice = PiperVoice.load(model)
    tmp = tempfile.mkdtemp()
    for folder, scale in ((out, 1.0), (os.path.join(out, "slow"), 1.7)):
        os.makedirs(folder, exist_ok=True)
        for n, t in names.items():
            target = os.path.join(folder, n + ".mp3")
            if not (only_new and os.path.exists(target)):
                make(voice, t, target, scale, tmp)
    print("done", len(names))


def main():
    model = sys.argv[1]
    if "--say" in sys.argv:
        return main_say(model, "--only-new" in sys.argv)
    only_new = "--only-new" in sys.argv
    name = os.path.basename(model).split("-")[1]
    out = os.path.join(ROOT, "audio") if name == "thorsten" else os.path.join(ROOT, "audio", name)
    SPEEDS = speeds(out)
    for folder, _, _ in SPEEDS:
        os.makedirs(folder, exist_ok=True)
    with open(os.path.join(ROOT, "data", "verbs.json"), encoding="utf-8") as f:
        verbs = json.load(f)
    words = [v["de"] for v in verbs]
    names = [slug(w) for w in words]
    assert len(set(names)) == len(names), "two words share a file name"
    voice = PiperVoice.load(model)
    tmp = tempfile.mkdtemp()
    trim = "silenceremove=start_periods=1:start_threshold=-45dB"
    for v, n in zip(verbs, names):
        for folder, scale, text in SPEEDS:
            target = os.path.join(folder, n + ".mp3")
            if only_new and os.path.exists(target):
                continue
            wav = os.path.join(tmp, n + ".wav")
            with wave.open(wav, "wb") as f:
                voice.synthesize_wav(text(v), f, SynthesisConfig(length_scale=scale))
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-i", wav, "-af",
                 f"{trim},areverse,{trim},areverse,loudnorm=I=-18:TP=-2",
                 "-ac", "1", "-ar", "22050", "-c:a", "libmp3lame", "-b:a", "48k", target],
                check=True,
            )
            os.remove(wav)
    print("done", len(verbs))


main()
