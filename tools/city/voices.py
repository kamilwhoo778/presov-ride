"""Speak the lines of voices.json with Supertonic 3 (Slovak, runs offline) and write one MP3 per line.

Usage: python voices.py tools/city/voices.json <dist/city> [laughs] [--text]
With --text only voices.json is written. Nothing is spoken or deleted, and a line without a recording gets an empty key,
so the game shows it as a subtitle until a full run speaks it.
Needs supertonic, numpy and ffmpeg. Files are named after voice and text, so only new or changed lines are spoken
and files nobody uses any more are deleted.
A line may begin with a mood: [joy], [laugh], [sad], [sigh], [angry], [fear], [surprise], [tender], [shy] or [calm]. It changes
speed, melody and loudness of the recording and is kept in the book as the third value, for the face and the gestures.
A folder with laughs (VOICE_laugh_N.npy, from the same speech model) can be given as third argument.
In "say" and "hero.lines" the part before " / " is formal, the part after it informal; {x|y} is said by a man / a woman.
"""
import glob, hashlib, json, os, re, subprocess, sys
import numpy as np

TEXT = "--text" in sys.argv; sys.argv = [a for a in sys.argv if a != "--text"]
script, out = json.load(open(sys.argv[1], encoding="utf-8")), sys.argv[2]
os.makedirs(f"{out}/assets/voices", exist_ok=True)
people, manner, HERO = script["people"], script["manner"], script["hero"]["voice"]
jobs = {}


def line(voice, text):
    text = re.sub(r"\{(.*?)\|(.*?)\}", lambda m: m[1 if voice[0] == "M" else 2], text)
    m = re.match(r"\[(\w+)\] ", text)
    mood, text = (m[1], text[m.end():]) if m else ("", text)
    key = voice + hashlib.sha1((f"{voice}|{text}|{mood}" if mood not in ("", "calm") else f"{voice}|{text}").encode()).hexdigest()[:8]
    jobs[key] = (voice, text, mood)
    if TEXT and not os.path.exists(f"{out}/assets/voices/{key}.mp3"):
        key = ""
    return [key, text, mood] if mood else [key, text]


# speed, pitch, width of the melody, loudness
MOODS = {"joy": (1.06, 1.08, 1.4, 1.05), "laugh": (1.05, 1.09, 1.45, 1.05), "sad": (0.88, 0.95, 0.72, 0.8), "sigh": (0.92, 0.96, 0.85, 0.88), "angry": (1.1, 1.05, 1.5, 1.35),
         "fear": (1.12, 1.14, 1.2, 0.95), "surprise": (1.02, 1.12, 1.65, 1.12), "tender": (0.93, 1.02, 1.12, 0.82), "shy": (0.95, 1.05, 0.92, 0.78)}


def breath(rate, r):
    """A sigh: air through an open mouth, falling."""
    n = int(rate * r.uniform(0.6, 0.8)); x = np.fft.rfft(r.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / rate)
    x *= np.exp(-((f - 620) / 330) ** 2) + 0.5 * np.exp(-((f - 1500) / 420) ** 2) + 0.12 * np.exp(-((f - 3200) / 1300) ** 2)
    t = np.linspace(0, 1, n); w = np.fft.irfft(x, n) * np.minimum(1, t / 0.16) * (1 - t) ** 1.5
    return (w / np.abs(w).max()).astype(np.float32)


def act(w, rate, mood, voice, r):
    """Bends the melody of a neutral recording towards a mood."""
    import parselmouth
    from parselmouth.praat import call
    _, up, wide, loud = MOODS[mood]
    low, high = (65, 330) if voice[0] == "M" else (110, 520)
    tool = call(parselmouth.Sound(w.astype(float), rate), "To Manipulation", 0.01, low, high)
    tier = call(tool, "Extract pitch tier"); n = call(tier, "Get number of points")
    if n > 3:
        t = [call(tier, "Get time from index", i + 1) for i in range(n)]; f = np.array([call(tier, "Get value at index", i + 1) for i in range(n)]); mid = np.median(f)
        g = mid * up * (f / mid) ** wide
        if mood == "surprise": g *= 1 + 0.1 * np.exp(-((np.array(t) - t[0]) / 0.35) ** 2)
        if mood == "fear": g *= 1 + 0.025 * np.sin(np.array(t) * 6.283 * 7)
        call(tier, "Remove points between", 0, len(w) / rate + 1)
        for a, b in zip(t, np.clip(g, low, high * 1.15)): call(tier, "Add point", a, float(b))
        call([tier, tool], "Replace pitch tier")
        w = call(tool, "Get resynthesis (overlap-add)").values[0].astype(np.float32)
    if mood == "angry": # pressed voice: brighter, slightly driven
        w = w + 0.55 * np.diff(w, prepend=0); w = np.tanh(w / np.abs(w).max() * 1.9)
    if mood in ("tender", "shy", "sad"): # softer: less top
        w = np.convolve(w, [0.25, 0.5, 0.25], "same")
    return w, loud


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
    json.dump(book, open(f"{out}/data/voices.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))


save()
if TEXT:
    sys.exit(print(len(jobs), "lines, written as text only"))
path = lambda key: f"{out}/assets/voices/{key}.mp3"
missing = [k for k in jobs if not os.path.exists(path(k))]
if missing:
    from supertonic import TTS
    tts = TTS(auto_download=True)
    styles = {v: tts.get_voice_style(voice_name=v) for v in {jobs[k][0] for k in missing}}
laughs = {}
for f in sorted(glob.glob(f"{sys.argv[3]}/*_laugh_[124].npy")) if len(sys.argv) > 3 else []:
    laughs.setdefault(os.path.basename(f)[:2], []).append(f)
for n, key in enumerate(missing):
    voice, text, mood = jobs[key]
    speed, r = MOODS[mood][0] if mood in MOODS else 1, np.random.default_rng(int(key[2:], 16))
    wav, _ = tts.synthesize(text, voice_style=styles[voice], lang="sk", total_steps=16, speed=1.02 * speed)
    w = np.asarray(wav, dtype=np.float32).reshape(-1)
    loud = np.flatnonzero(np.abs(w) > 0.012 * np.abs(w).max() + 1e-4)
    w = w[max(0, loud[0] - 1500): loud[-1] + 4000]
    loud = 1
    if mood in MOODS:
        w, loud = act(w, tts.sample_rate, mood, voice, r)
    active = w[np.abs(w) > 0.05 * np.abs(w).max()]
    w = w * 0.16 * loud / np.sqrt((active ** 2).mean())
    gap = np.zeros(int(tts.sample_rate * 0.05), np.float32)
    if mood == "sigh":
        w = np.concatenate([breath(tts.sample_rate, r) * 0.16, gap, w])
    if mood == "laugh" and laughs.get(voice):
        h = np.load(laughs[voice][r.integers(len(laughs[voice]))]); h = h * 0.17 / np.sqrt((h[np.abs(h) > 0.05 * np.abs(h).max()] ** 2).mean())
        w = np.concatenate([w, gap, h] if r.random() < 0.45 else [h, gap, w])
    w = np.clip(w, -0.97, 0.97).astype(np.float32)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(tts.sample_rate), "-ac", "1", "-i", "-", "-ar", "24000", "-b:a", "40k", path(key)], input=w.tobytes(), check=True)
    if n % 50 == 0:
        print(n, "/", len(missing), flush=True)
for f in glob.glob(f"{out}/assets/voices/*.mp3"):
    if os.path.basename(f)[:-4] not in jobs:
        os.remove(f)
print(len(jobs), "lines")
