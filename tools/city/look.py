"""Bake the sky panorama (with the real hills around Prešov), its lighting, and the foliage sheet.

Usage: python look.py <kloppenheim_06_puresky_4k.hdr> <folder with Poly Haven twig textures> <elevation tile folder> <dist/city/assets/tex>
Needs bpy, numpy, pillow. Sources are listed in dist/city/CREDITS.txt. Missing elevation tiles are downloaded.
"""
import math, os, sys, urllib.request
import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SKY, TWIGS, TILES, OUT = (os.path.abspath(p) for p in sys.argv[1:5])
SUN_AZIMUTH, SUN_ELEVATION = 235, 11  # where the glow sits in the picture, degrees from north / above horizon
LAT, LON = 48.9983, 21.2396
W, H = 4096, 1152  # full circle by 90 degrees
rng = np.random.default_rng(3)


def panorama():
    im = bpy.data.images.load(SKY)
    w, h = im.size
    a = np.empty(w * h * 4, "f4")
    im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[::-1, :, :3]
    y, x = np.unravel_index(a.mean(2).argmax(), (h, w))
    low = 90 - 180 * y / h
    # Column for a world direction (x east, z south): atan2(-x, z) / 2pi + 0.5, as the engine samples it.
    az = math.radians(SUN_AZIMUTH)
    u = math.atan2(-math.sin(az), -math.cos(az)) / (2 * math.pi) + 0.5
    a = np.roll(a, round((u - x / w) * w), 1)

    def rows(e):
        t = np.where(e < SUN_ELEVATION, e * low / SUN_ELEVATION, low + (e - SUN_ELEVATION) * (90 - low) / (90 - SUN_ELEVATION))
        r = np.clip((90 - np.maximum(t, 0.05)) / 180 * h, 0, h / 2 - 2)
        i = r.astype(int)
        f = (r - i)[:, None, None]
        return a[i] * (1 - f) + a[i + 1] * f
    return rows, u


def elevation(z=11):
    n = 2 ** z
    cx, cy = (LON + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(LAT))) / math.pi) / 2 * n
    x0, y0, rows = int(cx) - 1, int(cy) - 1, []
    os.makedirs(TILES, exist_ok=True)
    for y in range(y0, y0 + 3):
        row = []
        for x in range(x0, x0 + 3):
            p = f"{TILES}/{z}_{x}_{y}.png"
            if not os.path.exists(p):
                urllib.request.urlretrieve(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", p)
            t = np.asarray(Image.open(p).convert("RGB")).astype(float)
            row.append(t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768)
        rows.append(np.hstack(row))
    g = np.vstack(rows)
    scale = 40075016.7 * math.cos(math.radians(LAT)) / n / 256
    return g, (cx - x0) * 256, (cy - y0) * 256, scale


def hills(sky):
    g, px, py, scale = elevation()
    base = g[int(py), int(px)] + 6
    u = (np.arange(W) + 0.5) / W
    ang = (u - 0.5) * 2 * math.pi
    dx, dz = -np.sin(ang), np.cos(ang)
    haze = sky[-26:-6].mean(0)
    haze = np.array([np.convolve(np.pad(haze[:, k], 200, mode="wrap"), np.ones(401) / 401, "valid") for k in range(3)]).T
    haze = np.minimum(haze, 1.6)
    yy = 90 * (H - 0.5 - np.arange(H)) / H
    for d in np.geomspace(15000, 900, 90):
        x, y = px + dx * d / scale, py + dz * d / scale
        i, j = np.clip(y.astype(int), 0, g.shape[0] - 2), np.clip(x.astype(int), 0, g.shape[1] - 2)
        f, k = y - i, x - j
        z = (g[i, j] * (1 - f) + g[i + 1, j] * f) * (1 - k) + (g[i, j + 1] * (1 - f) + g[i + 1, j + 1] * f) * k
        rough = np.interp(np.arange(W) * max(1, 2600 / d), np.arange(W * 3), rng.normal(0, 1, W * 3)) * 4
        e = np.degrees(np.arctan2(z + rough - base, d))
        t = math.exp(-d / 5200)
        slope = np.clip((np.roll(z, -6) - np.roll(z, 6)) / 60, -1, 1)
        land = np.array([0.10, 0.14, 0.085])[None] * (1 + 0.5 * slope + 0.25 * np.sin(z / 23))[:, None]
        col = land * t + haze * np.array([0.72, 0.78, 0.9]) * (1 - t)
        mask = np.clip((e[None] - yy[:, None]) / 0.08 + 0.5, 0, 1)[..., None]
        sky = sky * (1 - mask) + col[None] * mask
    return sky


def light(rows, u):
    h, w = 256, 512
    top = rows(90 - 90 * (np.arange(h // 2) + 0.5) / (h // 2)).reshape(h // 2, w, -1, 3).mean(2)
    az = (np.arange(w) - u * w) / w * 2 * np.pi
    ground = np.array([0.30, 0.255, 0.205]) * 1.15 * (1 + 0.15 * np.cos(az))[:, None]
    a = np.ones((h, w, 4), "f4")
    a[..., :3] = np.concatenate([top, np.repeat(ground[None], h // 2, 0)])
    im = bpy.data.images.new("env", w, h, float_buffer=True)
    im.pixels.foreach_set(a[::-1].ravel())
    im.file_format, im.filepath_raw = "HDR", OUT + "/env.hdr"
    im.save()


LEAVES = [(190, 120, 62, 70, 75), (180, 205, 30, 280, 90), (208, 345, 62, 400, 88), (168, 495, 62, 530, 75), (195, 625, 47, 690, 85), (220, 760, 77, 800, 92),
          (187, 905, 78, 945, 72), (375, 213, 247, 215, 66), (403, 475, 250, 460, 88), (420, 580, 270, 600, 95), (430, 825, 272, 805, 88), (440, 940, 292, 955, 90)]


def foliage():
    src = Image.open(TWIGS + "/tree_small_02_leaves_diff_1k.png").convert("RGB")
    cut = []
    for bx, by, tx, ty, wide in LEAVES:
        l, ang = math.hypot(tx - bx, ty - by), math.atan2(ty - by, tx - bx)
        s = 200
        m = Image.new("L", (s, s), 0)
        pts = [(100 + side * wide * 0.41 * math.sin(math.pi * t ** 0.85), 190 - l * t) for side in (1, -1) for t in (np.linspace(0, 1, 16) if side > 0 else np.linspace(1, 0, 16))]
        ImageDraw.Draw(m).polygon(pts, fill=255)
        c, n = math.cos(ang), math.sin(ang)  # map upright leaf to its place in the source
        im = src.transform((s, s), Image.AFFINE, (-n, -c, bx + 100 * n + 190 * c, c, -n, by - 100 * c + 190 * n), Image.BICUBIC).convert("RGBA")
        im.putalpha(m)
        cut.append(im)
    size = 1024
    cells = []
    for cell in range(2):
        im = Image.new("RGBA", (size, size), (70, 84, 38, 0))
        d = ImageDraw.Draw(im)
        spots = []
        for b in range(19):
            a = math.radians(b * 19 + rng.uniform(-8, 8))
            l = rng.uniform(330, 470)
            x, y = 512, 512
            for s in range(9):
                a += rng.uniform(-0.12, 0.12)
                nx, ny = x + math.cos(a) * l / 9, y + math.sin(a) * l / 9
                d.line((x, y, nx, ny), fill=(74, 62, 40, 255), width=max(2, 8 - s))
                x, y = nx, ny
                spots += [(x + rng.uniform(-26, 26), y + rng.uniform(-26, 26), a) for _ in range(2)]
        rng.shuffle(spots)
        for k, (x, y, a) in enumerate(spots):
            leaf = cut[rng.integers(len(cut))]
            s = int(rng.uniform(78, 118))
            shade = 0.62 + 0.55 * k / len(spots)
            tint = (1.02, 1.0, 0.72) if rng.random() < 0.85 else (1.35, 1.12, 0.6)
            r, g, b, al = leaf.resize((s, s), Image.LANCZOS).split()
            leaf = Image.merge("RGBA", [c.point(lambda v, q=shade * t: min(255, int(v * q))) for c, t in zip((r, g, b), tint)] + [al])
            leaf = leaf.rotate(-math.degrees(a) - 90 + rng.uniform(-75, 75), Image.BICUBIC)
            im.alpha_composite(leaf, (max(0, min(size - s, int(x - s / 2))), max(0, min(size - s, int(y - s / 2)))))
        cells.append(im)
    # Petunias: ruffled five-lobed flowers over small leaves.
    im = Image.new("RGBA", (size, size), (60, 90, 40, 0))
    for _ in range(70):
        s = int(rng.uniform(130, 200))
        leaf = cut[rng.integers(len(cut))].resize((s, s)).rotate(rng.uniform(0, 360), Image.BICUBIC)
        r, a = rng.uniform(0, 380), rng.uniform(0, 6.28)
        im.alpha_composite(leaf, (int(512 + math.cos(a) * r - s / 2), int(512 + math.sin(a) * r - s / 2)))
    for _ in range(58):
        s = int(rng.uniform(120, 175))
        f = Image.new("RGBA", (s * 2, s * 2), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        for ring in range(12, 0, -1):
            k = ring / 12
            v = 150 + 95 * k
            pts = [(s + math.cos(t) * s * k * (0.86 + 0.13 * math.cos(5 * t)), s + math.sin(t) * s * k * (0.86 + 0.13 * math.cos(5 * t))) for t in np.linspace(0, 2 * math.pi, 60)]
            d.polygon(pts, fill=(int(v), int(v * 0.92), int(v * 0.95), 255))
        d.ellipse((s * 0.88, s * 0.88, s * 1.12, s * 1.12), fill=(235, 225, 150, 255))
        f = f.resize((s, int(s * rng.uniform(0.6, 1))), Image.LANCZOS).rotate(rng.uniform(0, 360), Image.BICUBIC, expand=True)
        r, a = rng.uniform(0, 390), rng.uniform(0, 6.28)
        im.alpha_composite(f, (max(0, int(512 + math.cos(a) * r - f.width / 2)), max(0, int(512 + math.sin(a) * r - f.height / 2))))
    cells.append(im)
    d = Image.open(TWIGS + "/fir_sapling_medium_twigs_diff_1k.png").convert("RGB")
    d.putalpha(Image.open(TWIGS + "/fir_sapling_medium_twigs_alpha_1k.png").convert("L"))
    twig = d.crop((315, 405, 665, 800))
    im = Image.new("RGBA", (size, size), (45, 62, 34, 0))
    for sx, x, y, rot in ((1.7, 512, 610, 40), (1.7, 512, 610, -40), (2.0, 512, 500, 0), (1.5, 420, 640, 62), (1.5, 604, 640, -62)):
        t = twig.resize((int(350 * sx), int(395 * sx)), Image.LANCZOS).rotate(rot, Image.BICUBIC, expand=True)
        im.alpha_composite(t, (max(0, min(size - t.width, int(x - t.width / 2))), max(0, min(size - t.height, int(y - t.height / 2)))))
    cells.append(im)
    sheet = Image.new("RGBA", (2048, 512))
    for i, c in enumerate(cells):
        # Bleed colour under the transparent pixels so edges do not turn dark in the distance.
        rgb = np.asarray(c.convert("RGB")).astype(float)
        a = np.asarray(c.split()[3]).astype(float)[..., None] / 255
        blur = lambda x: np.asarray(Image.fromarray(np.clip(x, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(24))).astype(float)
        fill = blur(rgb * a) / np.maximum(blur(np.repeat(a * 255, 3, 2)) / 255, 0.02)
        out = Image.fromarray(np.clip(rgb * a + fill * (1 - a), 0, 255).astype("uint8")).convert("RGBA")
        out.putalpha(c.split()[3])
        r = out.resize((512, 512), Image.LANCZOS)
        sheet.paste(r, (i * 512, 0))
    sheet.save(OUT + "/leaf.webp", quality=88, method=5, exact=True)


foliage()
if "foliage" in sys.argv:
    sys.exit()
rows, u = panorama()
sky = hills(rows(90 - 90 * (np.arange(H) + 0.5) / H))
v = np.clip(sky / 8, 0, 1) ** (1 / 2.6)
Image.fromarray((v * 255 + rng.random(v.shape) * 0.99).astype("uint8")).save(OUT + "/sky.webp", quality=88, method=5)
light(rows, u)
