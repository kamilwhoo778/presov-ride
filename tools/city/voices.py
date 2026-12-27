"""Speak the lines of voices.json with Supertonic 3 (Slovak, runs offline) and write one MP3 per line.

Usage: python voices.py tools/city/voices.json <dist/city>
Needs supertonic, numpy and ffmpeg. Existing files are kept, delete a file to speak it again.
"""
import json, os, subprocess, sys
import numpy as np
from supertonic import TTS

script, out = json.load(open(sys.argv[1])), sys.argv[2]
os.makedirs(f"{out}/assets/voices", exist_ok=True)
people = script["people"]
jobs, book = {}, {"people": {}, "chats": [], "phone": {}}


def line(voice, text):
    key = f"{voice}{len([1 for k in jobs if k.startswith(voice)]):02d}"
    for k, (v, t) in jobs.items():
        if (v, t) == (voice, text):
            return [k, text]
    jobs[key] = (voice, text)
    return [key, text]


HERO = script["hero"]["voice"]
for name, p in people.items():
    v = p["voice"]
    book["people"][name] = {"model": p["model"], "name": p["name"], "greet": [line(v, t) for t in p["greet"]], "bye": line(v, p["bye"]), "mind": line(v, p["mind"]), "bike": line(v, p["bike"]),
                            "talk": [[[w, *line(v if w else HERO, t)] for w, t in d] for d in p["talk"]]}
for c in script["chats"]:
    book["chats"].append({"who": c["who"], "lines": [[w, *line(people[c["who"][w]]["voice"], t)] for w, t in c["lines"]]})
for name, lines in script["phone"].items():
    book["phone"][name] = [line(people[name]["voice"], t) for t in lines]

tts = TTS(auto_download=True)
styles = {v: tts.get_voice_style(voice_name=v) for v in {v for v, _ in jobs.values()}}
for key, (voice, text) in jobs.items():
    path = f"{out}/assets/voices/{key}.mp3"
    if os.path.exists(path):
        continue
    wav, _ = tts.synthesize(text, voice_style=styles[voice], lang="sk", total_steps=16, speed=1.02)
    w = np.asarray(wav, dtype=np.float32).reshape(-1)
    loud = np.flatnonzero(np.abs(w) > 0.012 * np.abs(w).max() + 1e-4)
    w = w[max(0, loud[0] - 1500): loud[-1] + 4000]
    active = w[np.abs(w) > 0.05 * np.abs(w).max()]
    w = np.clip(w * 0.16 / np.sqrt((active ** 2).mean()), -0.97, 0.97)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(tts.sample_rate), "-ac", "1", "-i", "-", "-ar", "24000", "-b:a", "48k", path], input=w.tobytes(), check=True)
json.dump(book, open(f"{out}/data/voices.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(jobs), "lines")
