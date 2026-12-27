"""Cut the recordings (all CC0, listed in dist/city/CREDITS.txt) into the game's sound files.

Usage: python sounds.py <folder with FSD50K clips as id.wav> <dist/city>
The murmur of the street is mixed from the game's own Slovak voices. Needs numpy and ffmpeg.
"""
import glob, os, subprocess, sys
import numpy as np

SRC, OUT, SR = sys.argv[1], sys.argv[2], 32000
os.makedirs(f"{OUT}/assets/sounds", exist_ok=True)


def read(path, f=""):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, *(["-af", f] if f else []), "-f", "f32le", "-ar", str(SR), "-ac", "1", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def save(name, w, rms=None, peak=None, rate="56k"):
    if rms:
        w = w * rms / np.sqrt((w ** 2).mean())
    if peak:
        w = w * peak / np.abs(w).max()
    w = np.tanh(w * 1.05) if np.abs(w).max() > 0.95 else w
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", rate, f"{OUT}/assets/sounds/{name}.mp3"], input=w.astype(np.float32).tobytes(), check=True)
    print(name, round(len(w) / SR, 1), "s")


def loop(w, seconds, fade=1.2):
    """Cross-fade the end into the beginning so it repeats without a seam."""
    n, k = int(min(seconds, len(w) / SR - fade) * SR), int(fade * SR)
    t = np.linspace(0, np.pi / 2, k)
    out = w[:n].copy()
    out[:k] = out[:k] * np.sin(t) + w[n:n + k] * np.cos(t)
    return out


def trim(w, level=0.03):
    i = np.flatnonzero(np.abs(w) > level * np.abs(w).max())
    w = w[max(0, i[0] - 60): i[-1] + 800].copy()
    w[-600:] *= np.linspace(1, 0, 600)
    return w


# Footsteps: four single steps on stone, one after the other, 0.4 s apart.
steps = []
for f in ("422756", "422762", "378708", "378714"):
    w = trim(read(f"{SRC}/{f}.wav", "highpass=f=60"), 0.05)[: int(0.36 * SR)]
    w[-900:] *= np.linspace(1, 0, 900)
    box = np.zeros(int(0.4 * SR))
    box[: len(w)] = w / np.sqrt((w ** 2).mean()) * 0.1
    steps.append(box)
save("steps", np.concatenate(steps), peak=0.9, rate="80k")
save("bell", trim(read(f"{SRC}/168709.wav", "highpass=f=700"), 0.01), peak=0.8)
save("freewheel", loop(read(f"{SRC}/218300.wav", "highpass=f=500"), 6), rms=0.1)
save("chain", loop(read(f"{SRC}/390139.wav", "highpass=f=200")[: 20 * SR], 8), rms=0.1)
save("birds", loop(read(f"{SRC}/223127.wav", "highpass=f=1400"), 24), rms=0.07)
save("coo", loop(read(f"{SRC}/271038.wav", "highpass=f=180"), 15), rms=0.08)
save("wings", trim(read(f"{SRC}/415019.wav", "highpass=f=250")[int(20 * SR):], 0.05), peak=0.7)
save("fountain", loop(read(f"{SRC}/156969.wav", "highpass=f=180"), 20), rms=0.1)
save("leaves", loop(read(f"{SRC}/390849.wav", "highpass=f=150"), 7), rms=0.07)
save("traffic", loop(read(f"{SRC}/387991.wav", "lowpass=f=900"), 20), rms=0.08)
save("creak", trim(read(f"{SRC}/264154.wav", "lowpass=f=2600")), peak=0.6)
w = read(f"{SRC}/394657.wav")
save("church", trim(w[int(1.2 * SR):], 0.004), peak=0.85, rate="64k")

# Murmur: forty voices around the listener, dulled and smeared by distance.
rng, n = np.random.default_rng(3), 26 * SR
bed = np.zeros(n)
for k, path in enumerate(sorted(glob.glob(f"{OUT}/assets/voices/*.mp3")) * 2):
    w, at = read(path), rng.integers(0, n)
    idx = (at + np.arange(len(w))) % n
    np.add.at(bed, idx, w * rng.uniform(0.25, 1))
ir = rng.standard_normal(int(0.9 * SR)) * np.exp(-np.arange(int(0.9 * SR)) / (0.22 * SR))
f = np.fft.rfft(bed) * np.fft.rfft(ir, n)
hz = np.fft.rfftfreq(n, 1 / SR)
f *= 1 / (1 + (hz / 1500) ** 2) * (hz > 120)
save("murmur", np.fft.irfft(f, n), rms=0.09)
