"""Places wall planes in the picture of baked light (first run) and finishes that picture (second run, `finish`)."""
import json, math, sys
import numpy as np
from PIL import Image

W, ROOT = sys.argv[1], __file__.rsplit("/tools/", 1)[0] if "/tools/" in __file__ else "."
WIDE, TALL, PAD = 4096, 2048, 2
GROUND = dict(x=-130, z=-400, w=470, h=980, k=2)  # metres; k: points per metre. Stored lying on its side.


def places():
    axis = json.load(open(ROOT + "/dist/city/data/city.json"))["axis"]
    seg = np.array([[*a, *b] for line in axis for a, b in zip(line, line[1:])])
    d = seg[:, 2:] - seg[:, :2]
    out = []
    for key, ax, az, ux, uz, u0, v0, u1, v1 in json.load(open(W + "/charts.json")):
        m = (u0 + u1) / 2
        p = np.array([ax + ux * m, az + uz * m])
        t = np.clip(((p - seg[:, :2]) * d).sum(1) / (d * d).sum(1), 0, 1)
        far = np.sqrt((((seg[:, :2] + d * t[:, None]) - p) ** 2).sum(1)).min()
        k = SCALE * (5 if far < 32 else 3 if far < 60 else 1.7 if far < 130 else 0.8)
        k = min(k, 1000 / max(u1 - u0, v1 - v0))
        w, h = max(2, math.ceil((u1 - u0) * k)) + 1, max(2, math.ceil((v1 - v0) * k)) + 1
        out.append([key, ax, az, ux, uz, u0, v0, k, w, h])
    return out


def shelves(list_):
    """Rows of similar height; the ground takes the upper left corner."""
    gw, gh = GROUND["h"] * GROUND["k"] + 2 * PAD, GROUND["w"] * GROUND["k"] + 2 * PAD
    x, y, row, done = gw, 0, 0, []
    for q in sorted(list_, key=lambda q: -q[9]):
        w, h = q[8] + 2 * PAD, q[9] + 2 * PAD
        if x + w > WIDE:
            y += row
            x, row = (gw if y < gh else 0), 0
        if y + h > TALL:
            return None
        row = max(row, h)
        done.append([*q[:7], x + PAD, y + PAD, q[7], q[8], q[9]])
        x += w
    return done


if len(sys.argv) < 3:
    SCALE = 1.4
    while not (done := shelves(places())):
        SCALE *= 0.96
    print("scale %.2f, %d planes" % (SCALE, len(done)))
    with open(W + "/jobs.txt", "w") as f:
        f.write(f"{WIDE} {TALL} {GROUND['x']} {GROUND['z']} {GROUND['w']} {GROUND['h']} {GROUND['k']} {PAD} {len(done)}\n")
        for q in done:
            f.write(" ".join(str(v) for v in q[1:]) + "\n")
    # Half a point in: the first point lies on the edge of the plane.
    charts = [[q[0], *q[1:3], round(q[3], 5), round(q[4], 5), round(q[5], 3), round(q[6], 3), q[7] + 0.5, q[8] + 0.5, round(q[9], 3)] for q in done]
    json.dump({"size": [WIDE, TALL], "ground": [GROUND["x"], GROUND["z"], GROUND["k"], PAD + 0.5], "charts": charts}, open(ROOT + "/dist/city/data/light.json", "w"), separators=(",", ":"))
    # The sky as the game shows it, small and linear.
    sky = Image.open(ROOT + "/dist/city/assets/tex/sky.webp").convert("RGB").resize((128, 36), Image.BOX)
    a = (np.asarray(sky) / 255.0) ** 2.3
    grey = a @ [0.25, 0.65, 0.1]
    a = grey[..., None] * 0.35 + a * 0.65
    e = (np.arange(36) + 0.5) / 36 * math.pi / 2  # rows run from the zenith down to the horizon
    weight = np.sin(e) * np.cos(e)
    a *= 1 / ((a @ [0.25, 0.65, 0.1]).mean(1) * weight).sum() * weight.sum()
    a.astype("f4").tofile(W + "/sky.bin")
    sys.exit()

raw = np.fromfile(W + "/light.bin", "f4").reshape(TALL, WIDE, 4)
rgb, ok = raw[..., :3].copy(), raw[..., 3] > 0
owner = np.fromfile(W + "/owner.bin", "i4").reshape(TALL, WIDE)
# Denoise: neighbours count if they belong to the same plane and are about as bright.
for step, strict in ((1, 0.35), (2, 0.22), (1, 0.16)):
    lum = np.log(rgb @ [0.25, 0.65, 0.1] + 0.02)
    total, weight = rgb * 1.0, np.ones_like(lum)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if not (dx or dy):
                continue
            s = lambda a: np.roll(a, (dy * step, dx * step), (0, 1))
            w = (s(owner) == owner) * s(ok) * np.exp(-(((s(lum) - lum) / strict) ** 2)) * (0.6 if dx and dy else 1)
            total += s(rgb) * w[..., None]
            weight += w
    rgb = total / weight[..., None]
# Grow every plane outwards over the points that lie inside walls and over the gap to the next plane.
known = ok.copy()
for _ in range(5):
    total, count = np.zeros_like(rgb), np.zeros(known.shape)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        k = np.roll(known, (dy, dx), (0, 1)) & ((np.roll(owner, (dy, dx), (0, 1)) == owner) | (owner < 0))
        total += np.roll(rgb, (dy, dx), (0, 1)) * k[..., None]
        count += k
    new = ~known & (count > 0)
    rgb[new] = total[new] / count[new][:, None]
    known |= new
# What is still open lies far from any point that is seen: it gets the usual light of its plane.
flat, own, seen = rgb.reshape(-1, 3), owner.ravel(), ok.ravel()
for c in range(3):
    order = np.lexsort((flat[seen, c], own[seen]))
    o, v = own[seen][order], flat[seen, c][order]
    first = np.searchsorted(o, np.arange(owner.max() + 2))
    middle = np.where(first[1:] > first[:-1], v[np.minimum((first[1:] + first[:-1]) // 2, len(v) - 1)], 0.3)
    hole = ~known.ravel() & (own >= 0)
    flat[hole, c] = middle[own[hole]]
rgb[owner < 0] = np.where(known[owner < 0][:, None], rgb[owner < 0], 0.3)
rgb = np.maximum(rgb, 0.06)  # never quite black, not even in a gap between two houses
print("mean light", rgb[ok].mean(0), "known %.3f" % (ok.sum() / (owner >= 0).sum()), "p99", np.percentile(rgb[ok], 99))
im = Image.fromarray((np.sqrt(np.clip(rgb / 2, 0, 1)) * 255 + 0.5).astype("u1"))  # value * value * 2 = light
im.save(ROOT + "/dist/city/assets/tex/light.webp", quality=88, method=6)
im.resize((WIDE * 3 // 8, TALL * 3 // 8), Image.BOX).save(ROOT + "/dist/city/assets/tex/lite/light.webp", quality=88, method=6)
im.save(W + "/light.png")
