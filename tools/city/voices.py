"""Speak the lines of voices.json with Supertonic 3 (Slovak, runs offline) and write one MP3 per line.

Usage: python voices.py tools/city/voices.json <dist/city>
Needs supertonic, numpy and ffmpeg. Files are named after voice and text, so only new or changed lines are spoken
and files nobody uses any more are deleted.
In "say" and "hero.lines" the part before " / " is formal, the part after it informal; {x|y} is said by a man / a woman.
"""
import glob, hashlib, json, os, re, subprocess, sys
import numpy as np

script, out = json.load(open(sys.argv[1])), sys.argv[2]
os.makedirs(f"{out}/assets/voices", exist_ok=True)
people, manner, HERO = script["people"], script["manner"], script["hero"]["voice"]
jobs = {}


def line(voice, text):
    text = re.sub(r"\{(.*?)\|(.*?)\}", lambda m: m[1 if voice[0] == "M" else 2], text)
    key = voice + hashlib.sha1(f"{voice}|{text}".encode()).hexdigest()[:8]
    jobs[key] = (voice, text)
    return [key, text]


def two(text):
    a, _, b = text.partition(" / ")
    return {"vy": a, "ty": b or a}


book = {"people": {}, "names": {}, "manner": manner, "say": {}, "hero": {}, "chats": [], "phone": {}}
for name, p in people.items():
    v = p["voice"]
    book["people"][name] = {"model": p["model"], "voice": v, "name": p["name"], "greet": [line(v, t) for t in p["greet"]], "bye": line(v, p["bye"]), "mind": line(v, p["mind"]), "bike": line(v, p["bike"]),
                            "job": line(v, p["job"]), "from": line(v, p["from"]), "talk": [[[w, *line(v if w else HERO, t)] for w, t in d] for d in p["talk"]]}
for v, names in script["names"].items():
    book["names"][v] = [[n, line(v, f"Volám sa {n}.")] for n in names]
    book["say"][v] = {k: [line(v, two(t)[manner[v]]) for t in lines] for k, lines in script["say"].items()}
for m in ("vy", "ty"):
    book["hero"][m] = {k: line(HERO, two(t)[m]) for k, t in script["hero"]["lines"].items()}
for c in script["chats"]:
    book["chats"].append({"who": c["who"], "lines": [[w, *line(people[c["who"][w]]["voice"], t)] for w, t in c["lines"]]})
for name, lines in script["phone"].items():
    book["phone"][name] = [line(people[name]["voice"], t) for t in lines]

def save():
    json.dump(book, open(f"{out}/data/voices.json", "w"), ensure_ascii=False, separators=(",", ":"))


save()
path = lambda key: f"{out}/assets/voices/{key}.mp3"
missing = [k for k in jobs if not os.path.exists(path(k))]
if missing:
    from supertonic import TTS
    tts = TTS(auto_download=True)
    styles = {v: tts.get_voice_style(voice_name=v) for v in {jobs[k][0] for k in missing}}
for n, key in enumerate(missing):
    voice, text = jobs[key]
    wav, _ = tts.synthesize(text, voice_style=styles[voice], lang="sk", total_steps=16, speed=1.02)
    w = np.asarray(wav, dtype=np.float32).reshape(-1)
    loud = np.flatnonzero(np.abs(w) > 0.012 * np.abs(w).max() + 1e-4)
    w = w[max(0, loud[0] - 1500): loud[-1] + 4000]
    active = w[np.abs(w) > 0.05 * np.abs(w).max()]
    w = np.clip(w * 0.16 / np.sqrt((active ** 2).mean()), -0.97, 0.97)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(tts.sample_rate), "-ac", "1", "-i", "-", "-ar", "24000", "-b:a", "40k", path(key)], input=w.tobytes(), check=True)
    if n % 50 == 0:
        print(n, "/", len(missing), flush=True)
for f in glob.glob(f"{out}/assets/voices/*.mp3"):
    if os.path.basename(f)[:-4] not in jobs:
        os.remove(f)
print(len(jobs), "lines")
