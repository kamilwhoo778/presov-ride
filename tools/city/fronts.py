"""Write the fronts recorded from photographs into the city data.

Usage: python fronts.py map.json   (map.json: the same OpenStreetMap extract that extract.py reads)
"""
import json, math, sys

ROOT = __file__.rsplit("/tools/", 1)[0] if "/tools/" in __file__ else "."
data = json.load(open(ROOT + "/dist/city/data/city.json"))
fronts = json.load(open(ROOT + "/tools/city/fronts.json"))
osm = json.load(open(sys.argv[1]))["elements"]
nodes = {e["id"]: e for e in osm if e["type"] == "node"}
LAT, LON = 48.9983, 21.2396
xz = lambda n: ((n["lon"] - LON) * 111320 * math.cos(math.radians(LAT)), -(n["lat"] - LAT) * 111320)
lines = {}
for e in osm:
    t = e.get("tags", {})
    if e["type"] == "way" and t.get("highway") and t.get("name"):
        p = [xz(nodes[i]) for i in e["nodes"] if i in nodes]
        lines.setdefault(t["name"], []).extend(zip(p, p[1:]))


def reach(p, n, segments):
    """Distance from p to the street if it lies in front of the wall with normal n."""
    best = 1e9
    for (ax, az), (bx, bz) in segments:
        dx, dz = bx - ax, bz - az
        k = max(0, min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz or 1)))
        x, z = ax + dx * k - p[0], az + dz * k - p[1]
        d = math.hypot(x, z)
        if d < best and (x * n[0] + z * n[1]) > 0.6 * d:
            best = d
    return best


for b in data["buildings"]:
    spec = dict(fronts.get(b["nr"] or str(b["id"]), {}))
    if not spec:
        continue
    street, r, options = spec.pop("street", "Hlavná"), b["r"], []
    cx, cz = sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
    area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(r, r[1:] + r[:1]))
    for i, (p, q) in enumerate(zip(r, r[1:] + r[:1])):
        w = math.hypot(q[0] - p[0], q[1] - p[1])
        if w < 3 or b["f"][i] == 0 or (street == "Hlavná" and b["f"][i] != 2):
            continue
        s = 1 if area > 0 else -1
        n = (s * (q[1] - p[1]) / w, -s * (q[0] - p[0]) / w)
        d = reach(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), n, lines[street])
        if d < 45:
            options.append((d - w * 1.2, i, w, d))
    if not options and "fi" not in spec:
        print("no front:", b["nr"] or b["id"], street)
        continue
    best = min(options) if options else None
    b.pop("fi", None)
    b.update({k: v for k, v in spec.items() if v is not None})
    for k, v in spec.items():
        if v is None:
            b.pop(k, None)
    b.setdefault("fi", best and best[1])
    print(b["nr"] or f'{b["id"]} {street}', "front", b["fi"], best and "%.1f m wide, %.0f m from the street" % best[2:])
json.dump(data, open(ROOT + "/dist/city/data/city.json", "w"), ensure_ascii=False, separators=(",", ":"))
