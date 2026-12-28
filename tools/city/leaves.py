"""Draw the sprigs of the city's trees and shrubs and append them to the foliage sheet.

Usage: python leaves.py <leaf.webp from look.py, four cells> <dist/city/assets/tex/leaf.webp>
Cells 0-3 stay as they are (two leafy rosettes, petunias, fir). 4 linden, 5 maple, 6 yew, 7 small-leaved shrub.
Needs numpy and pillow. Everything is drawn here, nothing is copied from photographs.
"""
import math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

rng = np.random.default_rng(12)
N = 1024


def blade(outline, veins, base, size):
    """One leaf seen from above, stalk at the bottom centre; light from one side, pale veins."""
    s = 3 * size
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    P = lambda p: (s / 2 + p[0] * s * 0.48, s * 0.97 - p[1] * s * 0.94)
    left = [p for p in outline]
    right = [(-x, y) for x, y in outline]
    lit = tuple(int(c * 1.1) for c in base)
    dim = tuple(int(c * 0.86) for c in base)
    d.polygon([P(p) for p in left], fill=(*lit, 255))
    d.polygon([P(p) for p in right], fill=(*dim, 255))
    for a, b, w in veins:
        for f in (1, -1):
            d.line([P((a[0] * f, a[1])), P((b[0] * f, b[1]))], fill=tuple(int(min(255, c * 1.32 + 12)) for c in base) + (255,), width=max(1, int(w * s)))
    a = np.asarray(im).astype(float)
    y, x = np.mgrid[0:s, 0:s] / s
    mottle = np.asarray(Image.fromarray(rng.integers(90, 165, (12, 12)).astype("uint8")).resize((s, s), Image.BICUBIC)).astype(float) / 128
    a[..., :3] *= (0.86 + 0.2 * mottle + 0.12 * np.sin(y * 9 + abs(x - 0.5) * 14) * (abs(x - 0.5) > 0.02))[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8")).resize((size, size), Image.LANCZOS)


def heart(k=0):
    t = np.linspace(0, 1, 26)
    out = []
    for i, v in enumerate(t):
        w = 0.98 * math.sin(math.pi * v ** 0.62) ** 0.8 * (1 - 0.32 * v) * (1 + 0.03 * (i % 2))
        out.append((w, max(0.02, v - 0.09 * math.sin(math.pi * min(1, v * 3)))))
    veins = [((0, 0), (0, 0.97), 0.012)] + [((0, 0.1 + 0.15 * i), (0.78 - 0.13 * i, 0.34 + 0.15 * i), 0.006) for i in range(5)]
    return out, veins


def maple(k=0):
    half = [(0, 0.0), (0.06, 0.12), (0.45, 0.04), (0.42, 0.14), (0.7, 0.2), (0.55, 0.28), (0.5, 0.36), (0.8, 0.44), (0.98, 0.62), (0.74, 0.6), (0.7, 0.72), (0.55, 0.62), (0.3, 0.52), (0.36, 0.7), (0.48, 0.78), (0.27, 0.83), (0.2, 0.92), (0, 1)]
    return half, [((0, 0), (0, 0.96), 0.012), ((0, 0.06), (0.86, 0.57), 0.008), ((0, 0.04), (0.55, 0.16), 0.006), ((0, 0.45), (0.3, 0.74), 0.005)]


def oval(k=0):
    t = np.linspace(0, 1, 16)
    return [(0.46 * math.sin(math.pi * v ** 0.9), v) for v in t], [((0, 0), (0, 0.95), 0.02), ((0, 0.3), (0.3, 0.5), 0.006), ((0, 0.5), (0.26, 0.7), 0.006)]


def stem(d, x, y, a, l, w, bend, col, steps=14):
    out = [(x, y, a)]
    for i in range(steps):
        a += bend / steps + rng.uniform(-0.05, 0.05)
        nx, ny = x + math.cos(a) * l / steps, y - math.sin(a) * l / steps
        d.line((x, y, nx, ny), fill=(*col, 255), width=max(2, int(w * (1 - i / steps * 0.7))))
        x, y = nx, ny
        out.append((x, y, a))
    return out


def put(im, leaf, x, y, a):
    """Stalk at x, y; the leaf points along a."""
    s = leaf.width
    big = Image.new("RGBA", (2 * s, 2 * s), (0, 0, 0, 0))
    big.alpha_composite(leaf, (s // 2, int(s * 0.03)))
    big = big.rotate(math.degrees(a) - 90, Image.BICUBIC)
    px, py = int(x - s), int(y - s)
    x0, y0 = max(0, -px), max(0, -py)
    big = big.crop((x0, y0, min(2 * s, N - px), min(2 * s, N - py)))
    if big.width > 0 and big.height > 0:
        im.alpha_composite(big, (max(0, px), max(0, py)))


def broad(shape, colours, size, stems, turn, bark=(86, 70, 46)):
    kinds = []
    for c in colours:
        for _ in range(3):
            o, v = shape()
            kinds.append((c, blade(o, v, c, size)))
    im = Image.new("RGBA", (N, N), (*[int(v * 0.7) for v in colours[0]], 0))
    d = ImageDraw.Draw(im)
    spots = []
    for x, y, a, l, bend in stems:
        line = stem(d, x, y, a, l, 11, bend, bark)
        for i, (px, py, pa) in enumerate(line[2:]):
            spots.append((px, py, pa + (1 if i % 2 else -1) * turn * rng.uniform(0.75, 1.2), rng.uniform(0.72, 1.08)))
        spots.append((*line[-1], 1.05))
    rng.shuffle(spots)
    for k, (x, y, a, z) in enumerate(spots):
        leaf = kinds[rng.integers(len(kinds))][1]
        s = int(size * z)
        q = 0.62 + 0.5 * k / len(spots)
        r, g, b, al = leaf.resize((s, int(s))).split()
        # Leaves are seen at all angles, most of them foreshortened.
        t = Image.merge("RGBA", [c.point(lambda v, q=q: min(255, int(v * q))) for c in (r, g, b)] + [al]).resize((int(s * rng.uniform(0.55, 1)), s))
        full = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        full.alpha_composite(t, ((s - t.width) // 2, 0))
        put(im, full, x, y, a)
    return im


def yew():
    im = Image.new("RGBA", (N, N), (34, 52, 26, 0))
    d = ImageDraw.Draw(im)
    twigs = []
    for x, y, a, l, bend in [(512, 1015, 1.57, 940, 0.1)]:
        main = stem(d, x, y, a, l, 12, bend, (92, 70, 44), 22)
        twigs.append((main, 1.0))
        # Side twigs stand apart, so that the spray keeps its feathery outline when it is small.
        for i in range(2, 21, 2):
            for f in (1, -1):
                px, py, pa = main[min(21, i + (f > 0))]
                twigs.append((stem(d, px, py, pa + f * rng.uniform(0.62, 0.85), (500 - i * 17) * rng.uniform(0.8, 1.1), 6, -f * 0.3, (98, 98, 50), 14), 0.4 + 0.5 * i / 20))
    order = list(range(len(twigs)))
    rng.shuffle(order)
    for n, j in enumerate(order):
        line, _ = twigs[j]
        shade = 0.55 + 0.55 * n / len(order)
        for i in range(len(line) - 1):
            (x0, y0, a0), (x1, y1, _) = line[i], line[i + 1]
            young = i / len(line) > 0.72
            for q in np.arange(0, 1, 0.22):
                x, y = x0 + (x1 - x0) * q, y0 + (y1 - y0) * q
                for f in (1, -1):
                    a = a0 + f * rng.uniform(0.8, 1.15)
                    l = rng.uniform(26, 36) * (0.72 if young else 1)
                    c = np.array([104, 132, 58] if young else [58, 88, 40]) * shade * rng.uniform(0.85, 1.15)
                    ex, ey = x + math.cos(a) * l, y - math.sin(a) * l
                    nx, ny = math.sin(a) * 3.4, math.cos(a) * 3.4
                    d.polygon([(x + nx, y + ny), (ex, ey), (x - nx, y - ny)], fill=(*[int(v) for v in np.clip(c, 0, 255)], 255))
                    d.line((x, y, ex, ey), fill=(*[int(v) for v in np.clip(c * 1.25, 0, 255)], 255), width=2)
    return im


def bleed(c):
    """Colour under the transparent pixels, so that edges do not turn dark in the distance."""
    rgb, a = np.asarray(c.convert("RGB")).astype(float), np.asarray(c.split()[3]).astype(float)[..., None] / 255
    blur = lambda x: np.asarray(Image.fromarray(np.clip(x, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(24))).astype(float)
    fill = blur(rgb * a) / np.maximum(blur(np.repeat(a * 255, 3, 2)) / 255, 0.02)
    out = Image.fromarray(np.clip(rgb * a + fill * (1 - a), 0, 255).astype("uint8")).convert("RGBA")
    out.putalpha(c.split()[3])
    return out.resize((512, 512), Image.LANCZOS)


up = math.pi / 2
cells = [
    broad(heart, [(88, 122, 44), (104, 134, 50), (74, 106, 40)], 250, [(512, 1010, up, 900, 0.25), (520, 760, up + 0.75, 520, -0.4), (505, 700, up - 0.75, 520, 0.4)], 1.0),
    broad(maple, [(92, 124, 48), (112, 138, 54), (78, 108, 42)], 290, [(512, 1010, up, 860, -0.2), (515, 790, up + 0.8, 480, -0.3), (508, 740, up - 0.8, 480, 0.3)], 0.95),
    yew(),
    broad(oval, [(72, 104, 46), (92, 122, 52), (62, 92, 42)], 128, [(512, 1010, up, 930, 0.15), (512, 860, up + 0.6, 640, -0.35), (512, 860, up - 0.6, 640, 0.35), (512, 660, up + 0.55, 460, -0.3), (512, 640, up - 0.55, 470, 0.3), (512, 940, up + 1.0, 480, -0.5), (512, 940, up - 1.0, 480, 0.5)], 0.85),
]
old = Image.open(sys.argv[1]).convert("RGBA").crop((0, 0, 2048, 512))
sheet = Image.new("RGBA", (4096, 512))
sheet.paste(old, (0, 0))
for i, c in enumerate(cells):
    sheet.paste(bleed(c), (2048 + i * 512, 0))
sheet.save(sys.argv[2], quality=88, method=5, exact=True)
