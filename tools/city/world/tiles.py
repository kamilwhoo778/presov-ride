"""Cut an OpenStreetMap snapshot into 1 024 m packs of 128 m tiles.

Usage: python tools/city/world/tiles.py snapshot.json [out_dir] [--jobs N] [--boundary REL]   (needs shapely)
       python tools/city/world/tiles.py --city dist/city/data/city.json dist/city/data/world      (the game's packs, W2)

snapshot.json comes from fetch.py (the whole city) or the OSM API map call (one bounding box).
out_dir defaults to $OUT_DIR. It gets one pack-<px>_<pz>.json per non-empty pack, manifest.json (bytes and
counts per pack) and stats.json (counts per city part, run time, peak memory) for report.py.

What goes where:
- A building (closed way or relation with a building tag) goes to the one tile under the centroid of its outline.
  Record as in city.json: {id, r, h, levels, small, name}, plus rel 1 for a relation and u 1 below ground.
  Relations with several outer rings keep the largest one (buildings may be approximate).
- Walkways and roads are cut at tile edges. Every OSM node is kept at 1 cm; a cut only adds a point on the edge,
  so no point moves and the length is unchanged. paths: highway footway, path, pedestrian, steps, cycleway,
  living_street, service, and area:highway footway/pedestrian outlines. roads: the other road classes and tracks.
  Record {id, k, i, p, t} for paths (k kind, i piece number along the way, p points, t selected tags) and
  {id, k, i, p, w, wire, lanes} for roads.
- Points go to the tile under them: benches {id, x, z, yaw, bare} (bench ways keep their line in p; yaw comes from
  the OSM direction tag, else null and the game decides as extract.py does), trees, lamps, bins, stops, crossings.

With --boundary REL (default the city, 2320257) a feature is kept when one of its nodes lies inside that relation,
the rule Overpass uses for an area. When the relation is missing or incomplete in the snapshot, or REL is 0,
everything is kept.
"""
import argparse, gzip, json, math, os, statistics, sys, time
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import CITY, KX, KZ, LAT, LON, PACK, TILE, key, pack_of_tile, tile_of  # noqa: E402

PATHS = ("footway", "path", "pedestrian", "steps", "cycleway", "living_street", "service")
WALKS = ("footway", "path", "pedestrian", "steps", "cycleway")  # the "path km" of the plan and the tests
ROADS = {"motorway": 14, "trunk": 12, "primary": 11, "secondary": 9, "tertiary": 7, "unclassified": 6, "residential": 6.6,
         "motorway_link": 7, "trunk_link": 7, "primary_link": 7, "secondary_link": 7, "tertiary_link": 7, "road": 6,
         "busway": 7, "track": 3, "bridleway": 2}
TAGS = ("access", "area", "bicycle", "bridge", "crossing", "crossing:markings", "cycleway", "foot", "footway", "handrail",
        "incline", "indoor", "layer", "level", "lit", "name", "ramp", "segregated", "service", "smoothness", "step_count",
        "surface", "tactile_paving", "tunnel", "width")
SMALL = ("roof", "garage", "garages", "shed", "kiosk", "greenhouse")
KINDS = ("buildings", "paths", "roads", "benches", "trees", "lamps", "bins", "stops", "crossings")
ADMIN = ("8", "9", "10", "11", "12")


def peak_mb():
    """Peak resident memory of this process and its finished children, in MB (None when unknown)."""
    try:
        import resource
        r = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss + resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss
        return round(r / (1 << 20 if sys.platform == "darwin" else 1 << 10))
    except ImportError:
        pass
    try:
        import psutil
        return round(psutil.Process().memory_info().peak_wset / (1 << 20))
    except Exception:
        return None


def ring(coords):
    """Rounded ring with no closing point, counter-clockwise as seen from above (X right, Z down). As in extract.py."""
    out = []
    for x, z in coords:
        p = [round(x, 2), round(z, 2)]
        if not out or p != out[-1]:
            out.append(p)
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(out, out[1:] + out[:1]))
    return out if area < 0 else out[::-1]


def cut(points):
    """Split a line at every tile edge. Returns [(tile, [[x, z], ...]), ...] in order along the line."""
    pieces = []
    for a, b in zip(points, points[1:]):
        ts = [0.0, 1.0]
        for c in (0, 1):
            lo, hi = sorted((a[c], b[c]))
            if hi > lo:
                for k in range(math.floor(lo / TILE) + 1, math.ceil(hi / TILE)):
                    ts.append((k * TILE - a[c]) / (b[c] - a[c]))
        ts = sorted(set(t for t in ts if 0 <= t <= 1))
        for t0, t1 in zip(ts, ts[1:]):
            p = (a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0)
            q = (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1) if t1 < 1 else b
            tile = tile_of((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if not pieces or pieces[-1][0] != tile:
                pieces.append((tile, [p]))
            pieces[-1][1].append(q)
        if len(ts) == 1:  # a zero-length segment: keep the repeated node in the piece it belongs to
            tile = tile_of(*a)
            if not pieces or pieces[-1][0] != tile:
                pieces.append((tile, [a]))
            pieces[-1][1].append(b)
    return [(t, [[round(x, 2), round(z, 2)] for x, z in p]) for t, p in pieces]


def length(points):
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


def line_centre(points):
    """Middle of a line by length (the centroid of a line for a straight bench)."""
    total = length(points)
    if total == 0:
        return points[0]
    sx = sz = 0.0
    for a, b in zip(points, points[1:]):
        d = math.dist(a, b)
        sx += (a[0] + b[0]) / 2 * d
        sz += (a[1] + b[1]) / 2 * d
    return (sx / total, sz / total)


def yaw_of(direction):
    """OSM compass direction (degrees, 0 north, 90 east) to the engine's yaw (0 looks south, a quarter turn east)."""
    try:
        d = math.radians(float(direction))
    except (TypeError, ValueError):
        return None
    y = math.pi - d
    return round(math.atan2(math.sin(y), math.cos(y)), 3)


class Snapshot:
    """The parts of a snapshot the tiler needs: node coordinates, tagged nodes, ways and relations.

    The file is streamed element by element with ijson when it is installed, so the whole JSON text never sits in
    memory (the city snapshot is 44 MB on disk and several times that as Python objects). Without ijson it falls
    back to json.load, which is fine for a bounding-box fixture."""

    def __init__(self, path):
        import re
        head = open(path, "rb").read(4096).decode("utf8", "replace")
        m = re.search(r'"timestamp_osm_base"\s*:\s*"([^"]+)"', head) or re.search(r'"timestamp"\s*:\s*"([^"]+)"', head)
        self.base = m.group(1) if m else None
        self.coords, self.ways, self.relations, self.tagged = {}, {}, {}, []
        try:
            import ijson
            f = open(path, "rb")
            elements = ijson.items(f, "elements.item", use_float=True)
        except ImportError:
            f = None
            elements = json.load(open(path, encoding="utf8"))["elements"]
        for e in elements:
            t = e["type"]
            if t == "node":
                self.coords[e["id"]] = ((e["lon"] - LON) * KX, -(e["lat"] - LAT) * KZ)
                if e.get("tags"):
                    self.tagged.append((e["id"], e["tags"]))
            elif t == "way":
                self.ways[e["id"]] = (e.get("nodes", []), e.get("tags", {}))
            elif t == "relation":
                self.relations[e["id"]] = (e.get("members", []), e.get("tags", {}))
        if f:
            f.close()
        self.counts = {"nodes": len(self.coords), "ways": len(self.ways), "relations": len(self.relations)}

    def pts(self, nodes):
        return [self.coords[n] for n in nodes if n in self.coords]

    def area(self, members):
        """(polygons, holes) of a relation's outer and inner ways, or None when a ring does not close."""
        from shapely.geometry import LineString, Polygon
        from shapely.ops import linemerge, polygonize, unary_union
        rings = {"outer": [], "inner": []}
        for m in members:
            if m["type"] == "way" and m["ref"] in self.ways and m.get("role", "outer") in ("outer", "inner", ""):
                p = self.pts(self.ways[m["ref"]][0])
                if len(p) > 1:
                    rings["inner" if m.get("role") == "inner" else "outer"].append(LineString(p))
        if not rings["outer"]:
            return None
        outer = list(polygonize(linemerge(rings["outer"]) if len(rings["outer"]) > 1 else rings["outer"]))
        inner = list(polygonize(linemerge(rings["inner"]) if len(rings["inner"]) > 1 else rings["inner"])) if rings["inner"] else []
        if not outer:
            return None
        shape = unary_union([p.buffer(0) for p in outer])
        for h in inner:
            shape = shape.difference(h.buffer(0))
        return shape if not shape.is_empty else None


def boundary(snap, relation):
    """Prepared polygon of the relation, or None when it is missing or does not close."""
    if not relation or relation not in snap.relations:
        return None
    members, _ = snap.relations[relation]
    if any(m["type"] == "way" and m.get("role") == "outer" and m["ref"] not in snap.ways for m in members):
        return None
    shape = snap.area(members)
    if shape is None or shape.area < 1e6:
        return None
    return shape


def collect(snap, inside):
    """Every feature as (kind, tile, record), plus the snapshot counts the packs must reproduce."""
    from shapely.geometry import Polygon
    features, dropped = [], {"building without outline": 0, "line with < 2 nodes": 0, "extra outer rings": 0}
    keep = (lambda nodes: True) if inside is None else (lambda nodes: any(n in inside for n in nodes))
    walk_m = {}

    def building(osm, t, shape, rel):
        parts = [p for p in getattr(shape, "geoms", [shape]) if p.geom_type == "Polygon" and p.area > 0]
        if not parts:
            dropped["building without outline"] += 1
            return
        dropped["extra outer rings"] += len(parts) - 1
        poly = max(parts, key=lambda p: p.area)
        c = poly.centroid
        rec = {"id": osm, "r": ring(poly.exterior.coords), "h": [ring(h.coords) for h in poly.interiors]}
        if t.get("building:levels", "").isdigit():
            rec["levels"] = int(t["building:levels"])
        if t.get("building") in SMALL:
            rec["small"] = 1
        if t.get("name"):
            rec["name"] = t["name"]
        if rel:
            rec["rel"] = 1
        if t.get("layer", "0")[:1] == "-" or t.get("location") == "underground":
            rec["u"] = 1
        features.append(("buildings", tile_of(c.x, c.y), rec))

    def point(kind, osm, x, z, **extra):
        features.append((kind, tile_of(x, z), {"id": osm, "x": round(x, 2), "z": round(z, 2), **extra}))

    def point_kind(t):
        if t.get("amenity") == "bench":
            return "benches"
        if t.get("natural") == "tree":
            return "trees"
        if t.get("highway") == "street_lamp":
            return "lamps"
        if t.get("amenity") == "waste_basket":
            return "bins"
        if t.get("highway") == "bus_stop" or t.get("public_transport") == "platform":
            return "stops"
        if t.get("highway") == "crossing":
            return "crossings"
        return None

    def point_extra(kind, t):
        if kind == "benches":
            return {"yaw": yaw_of(t.get("direction")), "bare": int(t.get("backrest") == "no")}
        if kind == "trees":
            return {"needle": int(t.get("leaf_type") == "needleleaved")}
        if kind == "stops":
            return {"name": t.get("name", ""), "mode": "+".join(m for m in ("bus", "trolleybus", "tram", "train") if t.get(m) == "yes")}
        if kind == "crossings":
            return {"c": t.get("crossing", "")}
        return {}

    dropped["building as a point (no outline)"] = 0
    for osm, t in snap.tagged:
        if "building" in t and keep((osm,)):
            dropped["building as a point (no outline)"] += 1
        kind = point_kind(t)
        if kind and keep((osm,)):
            point(kind, osm, *snap.coords[osm], **point_extra(kind, t))

    for osm, (nodes, t) in snap.ways.items():
        if not t or not keep(nodes):
            continue
        hw = t.get("highway")
        walk = "area:" + t["area:highway"] if t.get("area:highway") in ("footway", "pedestrian") else None
        if hw in PATHS or hw in ROADS or walk:
            p = snap.pts(nodes)
            if len(p) < 2:
                dropped["line with < 2 nodes"] += 1
                continue
            k = hw if hw in PATHS or hw in ROADS else walk
            if k in WALKS:
                walk_m[k] = walk_m.get(k, 0) + length(p)
            for i, (tile, piece) in enumerate(cut(p)):
                if k in ROADS:
                    w = float(t["lanes"]) * 3.4 if t.get("lanes", "").isdigit() else ROADS[k]
                    rec = {"id": osm, "k": k, "i": i, "p": piece, "w": w, "wire": int(t.get("trolley_wire") == "yes"),
                           "lanes": int(t["lanes"]) if t.get("lanes", "").isdigit() else 2}
                    features.append(("roads", tile, rec))
                else:
                    rec = {"id": osm, "k": k, "i": i, "p": piece}
                    sub = {n: t[n] for n in TAGS if n in t}
                    if sub:
                        rec["t"] = sub
                    features.append(("paths", tile, rec))
        if "building" in t:
            p = snap.pts(nodes)
            if len(nodes) > 3 and nodes[0] == nodes[-1] and len(p) == len(nodes):
                building(osm, t, Polygon(p).buffer(0) if not Polygon(p).is_valid else Polygon(p), False)
            else:
                dropped["building without outline"] += 1
        kind = point_kind(t)
        if kind and kind != "crossings":
            p = snap.pts(nodes)
            if p:
                x, z = line_centre(p) if nodes[0] != nodes[-1] else (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
                extra = point_extra(kind, t)
                if kind == "benches":
                    extra["p"] = [[round(x_, 2), round(z_, 2)] for x_, z_ in p]
                point(kind, osm, x, z, **extra, way=1)

    for osm, (members, t) in snap.relations.items():
        if "building" not in t:
            continue
        nodes = [n for m in members if m["type"] == "way" and m["ref"] in snap.ways for n in snap.ways[m["ref"]][0]]
        if not keep(nodes):
            continue
        shape = snap.area(members)
        if shape is None:
            dropped["building without outline"] += 1
            continue
        building(osm, t, shape, True)
    return features, dropped, walk_m


def write_pack(job):
    name, pack, tiles, out = job
    body = json.dumps({"pack": list(pack), "tile": TILE, "tiles": tiles}, ensure_ascii=False, separators=(",", ":")).encode("utf8")
    with open(os.path.join(out, name), "wb") as f:
        f.write(body)
    counts = {k: sum(len(v.get(k, ())) for v in tiles.values()) for k in KINDS}
    walk = sum(length(r["p"]) for v in tiles.values() for r in v.get("paths", ()) if r["k"] in WALKS)
    return name, {"file": name, "bytes": len(body), "gzip": len(gzip.compress(body, 9)), "tiles": len(tiles),
                  "counts": counts, "walk_km": round(walk / 1000, 3)}


def parts_stats(snap, features, city):
    """Counts per administrative part (levels 8-12) that is complete in the snapshot."""
    from shapely import contains_xy, prepare
    from shapely.geometry import LineString
    out = []
    lines = [(LineString(r["p"]), r["k"]) for kind, _, r in features if kind == "paths" and r["k"] in WALKS]
    tracks = [LineString(r["p"]) for kind, _, r in features if kind == "roads" and r["k"] == "track"]
    centres = {k: [] for k in ("buildings", "benches", "trees")}
    for kind, _, r in features:
        if kind == "buildings":
            xs, zs = zip(*r["r"])
            centres[kind].append((sum(xs) / len(xs), sum(zs) / len(zs)))
        elif kind in ("benches", "trees"):
            centres[kind].append((r["x"], r["z"]))
    for osm, (members, t) in snap.relations.items():
        if t.get("boundary") != "administrative" or t.get("admin_level") not in ADMIN:
            continue
        if any(m["type"] == "way" and m.get("role") == "outer" and m["ref"] not in snap.ways for m in members):
            continue
        shape = snap.area(members) if osm != CITY or city is None else city
        if shape is None or shape.area < 1e4:
            continue
        prepare(shape)
        row = {"id": osm, "name": t.get("name", ""), "level": int(t["admin_level"]), "km2": round(shape.area / 1e6, 2)}
        for k, c in centres.items():
            row[k] = int(contains_xy(shape, [p[0] for p in c], [p[1] for p in c]).sum()) if c else 0
        row["walk_km"] = round(sum(l.intersection(shape).length for l, _ in lines if shape.intersects(l)) / 1000, 1)
        row["track_km"] = round(sum(l.intersection(shape).length for l in tracks if shape.intersects(l)) / 1000, 1)
        out.append(row)
    return sorted(out, key=lambda r: (r["level"], -r["km2"]))


def occupancy(features, size):
    cells = {}
    for kind, (tx, tz), r in features:
        if kind == "buildings":
            c = (tx * TILE // size, tz * TILE // size)
            cells[c] = cells.get(c, 0) + 1
    v = sorted(cells.values())
    if not v:
        return {"cells": 0}
    median = statistics.median(v)
    return {"cells": len(v), "ge5": sum(n >= 5 for n in v), "ge20": sum(n >= 20 for n in v), "median": int(median) if median == int(median) else median,
            "p95": v[min(len(v) - 1, int(0.95 * len(v)))], "max": v[-1]}


CORE = ("source", "origin", "transit", "bounds", "axis")  # whole-area records: they stay in the manifest


def anchor(rec):
    """The point that picks a game record's tile: a point's own place, a line's middle node, a ring's vertex mean."""
    if isinstance(rec, dict):
        if "r" in rec:
            return sum(p[0] for p in rec["r"]) / len(rec["r"]), sum(p[1] for p in rec["r"]) / len(rec["r"])
        if "x" in rec and "z" in rec:
            return rec["x"], rec["z"]
        rec = rec.get("p")
    if isinstance(rec, list) and len(rec) >= 2:
        if all(isinstance(v, (int, float)) for v in rec[:2]):
            return rec[0], rec[1]
        mid = rec[len(rec) // 2]
        if isinstance(mid, list) and len(mid) >= 2 and all(isinstance(v, (int, float)) for v in mid[:2]):
            return mid[0], mid[1]
    return None


def city_packs(path, out):
    """Packs of today's game data (city.json, slice W2): the runtime seam that world.js reads behind ?world=packs.

    Every record of a list goes whole, unchanged, into the tile under its anchor as [n, record], n being its place
    in the list, so world.js puts back the same lists in the same order. Nothing is cut or rounded: walkways,
    benches and buildings stay exactly as in city.json. CORE keys and anything without an anchor stay in the manifest.
    """
    import hashlib
    raw = open(path, "rb").read()
    city = json.loads(raw)
    layout, core, lists = {}, {}, {}
    for k, v in city.items():
        if k not in CORE and isinstance(v, list) and all(anchor(r) for r in v):
            layout[k], lists[k] = "list", v
        elif k not in CORE and isinstance(v, dict) and v and all(isinstance(s, list) and all(anchor(r) for r in s) for s in v.values()):
            layout[k] = list(v)
            lists.update({f"{k}.{s}": l for s, l in v.items()})
        else:
            layout[k], core[k] = "core", v
    packs = {}
    for kind, records in lists.items():
        for n, rec in enumerate(records):
            tile = tile_of(*anchor(rec))
            tiles = packs.setdefault(pack_of_tile(*tile), {})
            tiles.setdefault(key(*tile), {}).setdefault(kind, []).append([n, rec])
    written = {}
    for p, tiles in sorted(packs.items()):
        name = f"pack-{key(*p)}.json"
        body = json.dumps({"pack": list(p), "tile": TILE, "tiles": tiles}, ensure_ascii=False, separators=(",", ":")).encode("utf8")
        with open(os.path.join(out, name), "wb") as f:
            f.write(body)
        written[key(*p)] = {"file": name, "bytes": len(body), "gzip": len(gzip.compress(body, 9)), "tiles": len(tiles),
                            "counts": {k: sum(len(t.get(k, ())) for t in tiles.values()) for k in lists}}
    manifest = {"version": 1, "format": "city", "source": city.get("source"), "origin": city.get("origin"), "tile": TILE, "pack": PACK,
                "from": {"file": os.path.basename(path), "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()},
                "layout": layout, "core": core, "totals": {k: len(l) for k, l in lists.items()}, "packs": written}
    with open(os.path.join(out, "manifest.json"), "w", encoding="utf8", newline="\n") as f:
        json.dump(manifest, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(written)} packs, {sum(p['tiles'] for p in written.values())} tiles, {manifest['totals']}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("snapshot", help="OSM snapshot, or with --city the game's city.json")
    ap.add_argument("out", nargs="?", default=os.environ.get("OUT_DIR"))
    ap.add_argument("--jobs", type=int, default=1, help="processes that write packs (at most 4)")
    ap.add_argument("--boundary", type=int, default=CITY, help="relation id to keep features inside; 0 keeps all")
    ap.add_argument("--city", action="store_true", help="tile today's city.json for the game (dist/city/data/world)")
    a = ap.parse_args()
    if not a.out:
        ap.error("give an output folder or set OUT_DIR")
    os.makedirs(a.out, exist_ok=True)
    if a.city:
        return city_packs(a.snapshot, a.out)
    clock, started = {}, time.time()

    snap = Snapshot(a.snapshot)
    clock["read"] = time.time() - started
    city = boundary(snap, a.boundary)
    inside = None
    if city is not None:
        from shapely import contains_xy
        ids = list(snap.coords)
        mask = contains_xy(city, [snap.coords[i][0] for i in ids], [snap.coords[i][1] for i in ids])
        inside = {i for i, m in zip(ids, mask) if m}
        print(f"boundary {a.boundary}: {city.area / 1e6:.2f} km2, {len(inside)} of {len(ids)} nodes inside")
    else:
        print("no boundary: keeping every feature")
    t0 = time.time()
    features, dropped, walk_m = collect(snap, inside)
    clock["collect"] = time.time() - t0

    packs = {}
    for kind, tile, rec in features:
        tiles = packs.setdefault(pack_of_tile(*tile), {})
        tiles.setdefault(key(*tile), {}).setdefault(kind, []).append(rec)
    t0 = time.time()
    jobs = [(f"pack-{key(*p)}.json", p, tiles, a.out) for p, tiles in sorted(packs.items())]
    n = max(1, min(4, a.jobs))
    if n > 1:
        with Pool(n) as pool:
            written = dict(pool.map(write_pack, jobs))
    else:
        written = dict(map(write_pack, jobs))
    clock["write"] = time.time() - t0

    meta_path = a.snapshot + ".meta.json"
    meta = json.load(open(meta_path, encoding="utf8")) if os.path.exists(meta_path) else {}
    if "sha256" not in meta:
        from fetch import sha256
        meta["sha256"] = sha256(a.snapshot)
    totals = {k: sum(p["counts"][k] for p in written.values()) for k in KINDS}
    pieces_by = lambda kind: len({r["id"] for k, _, r in features if k == kind})
    manifest = {
        "version": 1, "source": "OpenStreetMap contributors, ODbL 1.0", "origin": [LAT, LON], "tile": TILE, "pack": PACK,
        "snapshot": {"file": os.path.basename(a.snapshot), "bytes": os.path.getsize(a.snapshot), "sha256": meta["sha256"],
                     "osm_base": snap.base or meta.get("osm_base"), "date": meta.get("date")},
        "totals": totals, "packs": {key(*p): written[f"pack-{key(*p)}.json"] for p in sorted(packs)},
    }
    json.dump(manifest, open(os.path.join(a.out, "manifest.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    within = (lambda ids: True) if inside is None else (lambda ids: any(i in inside for i in ids))
    benches_snapshot = sum(t.get("amenity") == "bench" and within((i,)) for i, t in snap.tagged) + \
        sum(t.get("amenity") == "bench" and within(nodes) for nodes, t in snap.ways.values())
    t0 = time.time()
    parts = parts_stats(snap, features, city)
    clock["parts"] = time.time() - t0
    clock["total"] = time.time() - started
    stats = {
        "snapshot": {**manifest["snapshot"], "query": meta.get("query"), "source": meta.get("source"), "elements": snap.counts},
        "boundary": {"relation": a.boundary if city is not None else None, "km2": round(city.area / 1e6, 2) if city is not None else None},
        "ways": {"paths": pieces_by("paths"), "roads": pieces_by("roads")},
        "walk_km": {k: round(v / 1000, 3) for k, v in sorted(walk_m.items())}, "benches_snapshot": benches_snapshot,
        "dropped": dropped, "occupancy": {str(s): occupancy(features, s) for s in (128, 256, 1024)},
        "parts": parts, "jobs": n, "seconds": {k: round(v, 1) for k, v in clock.items()}, "peak_mb": peak_mb(),
        "python": sys.version.split()[0], "platform": sys.platform,
    }
    json.dump(stats, open(os.path.join(a.out, "stats.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    tiles = sum(p["tiles"] for p in written.values())
    print(f"{len(written)} packs, {tiles} tiles, {totals}, walk km {sum(walk_m.values()) / 1000:.2f}, "
          f"{clock['total']:.0f} s, peak {stats['peak_mb']} MB")


if __name__ == "__main__":
    main()
