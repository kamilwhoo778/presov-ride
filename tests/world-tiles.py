"""Checks for tools/city/world/tiles.py on a small OSM extract (needs shapely; ijson optional).

Usage: python tests/world-tiles.py [snapshot.json]

The snapshot is the OSM API map call of today's area (the input of tools/city/extract.py), for example the
2026-12-30 survey snapshot. Without an argument it uses $WORLD_FIXTURE, else it downloads the bounding box once into
the temp folder (fetch.py --bbox). It runs the tiler into a temp folder and checks:
- every building is in exactly one tile, the one under its centroid, and the set equals the snapshot's buildings;
- walkways and roads keep every OSM node at 1 cm, gain points only on tile edges, and keep their length, so path km
  in the packs equal the snapshot; every bench and crossing is kept at its OSM position;
- today's area (city.json bounds) still has 17.8+ km of footpaths and 239+ of city.json's benches;
- the packs hold every city.json building id that is still in OSM; no pack is over 1 MB gzip; the manifest adds up.
"""
import glob, gzip, json, math, os, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORLD = os.path.join(ROOT, "tools", "city", "world")
sys.path.insert(0, WORLD)
from geo import KX, KZ, LAT, LON, PACK, TILE, key, pack_of, pack_of_tile, tile_of  # noqa: E402
from shapely.geometry import LineString, Point, Polygon  # noqa: E402

BBOX = "21.2325,48.9915,21.2475,49.0045"
PATHS = ("footway", "path", "pedestrian", "steps", "cycleway", "living_street", "service")
WALKS = ("footway", "path", "pedestrian", "steps", "cycleway")
failures = []


def check(ok, message):
    print(("ok   " if ok else "FAIL ") + message)
    if not ok:
        failures.append(message)


def fixture():
    if len(sys.argv) > 1:
        return sys.argv[1]
    if os.environ.get("WORLD_FIXTURE"):
        return os.environ["WORLD_FIXTURE"]
    path = os.path.join(tempfile.gettempdir(), "presov-world-fixture", "osm-bbox.json")
    if not os.path.exists(path):
        subprocess.run([sys.executable, os.path.join(WORLD, "fetch.py"), path, "--bbox", BBOX], check=True)
    return path


# Grid helpers
check(tile_of(-0.01, 0) == (-1, 0) and tile_of(127.99, 128) == (0, 1), "tile_of uses floor")
check(pack_of(1023.9, -0.1) == (0, -1) and pack_of_tile(-1, 8) == (-1, 1), "pack_of and pack_of_tile use floor")

snapshot = fixture()
out = tempfile.mkdtemp(prefix="world-tiles-")
run = subprocess.run([sys.executable, os.path.join(WORLD, "tiles.py"), snapshot, out, "--boundary", "0", "--jobs", "2"],
                     capture_output=True, text=True)
print(run.stdout.strip())
check(run.returncode == 0, "tiles.py runs: " + run.stderr.strip()[-400:])
if run.returncode:
    sys.exit(1)

# The snapshot, read independently of the tiler.
elements = json.load(open(snapshot, encoding="utf8"))["elements"]
xz = lambda n: ((n["lon"] - LON) * KX, -(n["lat"] - LAT) * KZ)
nodes = {e["id"]: xz(e) for e in elements if e["type"] == "node"}
ways = {e["id"]: e for e in elements if e["type"] == "way"}
tg = lambda e: e.get("tags", {})
snap_buildings = {(w["id"], 0) for w in ways.values() if "building" in tg(w) and len(w["nodes"]) > 3
                  and w["nodes"][0] == w["nodes"][-1] and all(n in nodes for n in w["nodes"])}
snap_buildings |= {(r["id"], 1) for r in elements if r["type"] == "relation" and "building" in tg(r)
                   and any(m["type"] == "way" and m.get("role", "outer") in ("outer", "") and m["ref"] in ways for m in r["members"])}
snap_benches = {e["id"]: e for e in elements if tg(e).get("amenity") == "bench" and e["type"] in ("node", "way")}
snap_crossings = {e["id"] for e in elements if e["type"] == "node" and tg(e).get("highway") == "crossing"}
snap_paths = {w["id"]: [nodes[n] for n in w["nodes"] if n in nodes] for w in ways.values() if tg(w).get("highway") in PATHS}
snap_paths = {i: p for i, p in snap_paths.items() if len(p) > 1}
length = lambda p: sum(math.dist(a, b) for a, b in zip(p, p[1:]))
snap_walk_km = sum(length(snap_paths[w["id"]]) for w in ways.values() if w["id"] in snap_paths and tg(w)["highway"] in WALKS) / 1000

# The packs.
manifest = json.load(open(os.path.join(out, "manifest.json"), encoding="utf8"))
files = sorted(glob.glob(os.path.join(out, "pack-*.json")))
check(len(files) == len(manifest["packs"]) and files, f"{len(files)} pack files, one per manifest entry")
seen, pieces, benches, crossings, roads = {}, {}, {}, set(), {}
totals = {k: 0 for k in manifest["totals"]}
for path in files:
    body = open(path, "rb").read()
    pack = json.loads(body)
    entry = manifest["packs"][key(*pack["pack"])]
    check(entry["bytes"] == len(body) and entry["gzip"] == len(gzip.compress(body, 9)), f"{entry['file']} bytes match the manifest")
    check(entry["gzip"] <= 1 << 20, f"{entry['file']} is {entry['gzip']} B gzip, at most 1 MB")
    for tkey, tile in pack["tiles"].items():
        tx, tz = map(int, tkey.split("_"))
        if pack_of_tile(tx, tz) != tuple(pack["pack"]):
            failures.append(f"tile {tkey} is in pack {pack['pack']}")
        for kind, recs in tile.items():
            totals[kind] += len(recs)
        for b in tile.get("buildings", ()):
            seen.setdefault((b["id"], b.get("rel", 0)), []).append(tkey)
            c = Polygon(b["r"], b["h"]).centroid
            if key(*tile_of(c.x, c.y)) != tkey and math.dist(tile_of(c.x, c.y), (tx, tz)) > 1:
                failures.append(f"building {b['id']} centroid not in tile {tkey}")
        for kind in ("paths", "roads"):
            for r in tile.get(kind, ()):
                pieces.setdefault(r["id"], []).append((r["i"], r["p"], tkey, r["k"]))
        for b in tile.get("benches", ()):
            benches[b["id"]] = b
        crossings |= {c["id"] for c in tile.get("crossings", ())}
check(totals == manifest["totals"], "manifest totals equal the sum of the packs")

# Buildings: exactly one tile each, same set as the snapshot.
check(all(len(v) == 1 for v in seen.values()), f"every one of {len(seen)} buildings is in exactly one tile")
check(set(seen) == snap_buildings, f"buildings in packs equal the snapshot ({len(seen)} vs {len(snap_buildings)}; "
      f"missing {sorted(snap_buildings - set(seen))[:5]}, extra {sorted(set(seen) - snap_buildings)[:5]})")

# Walkways: full geometry, cut only at tile edges.
bad = []
for osm, orig in snap_paths.items():
    got = sorted(pieces.get(osm, []))
    if [g[0] for g in got] != list(range(len(got))) or not got:
        bad.append((osm, "pieces"))
        continue
    joined = got[0][1][:]
    for i, p, tkey, _ in got[1:]:
        if p[0] != joined[-1]:
            bad.append((osm, "gap"))
        joined += p[1:]
    line = LineString(orig)
    rounded = [[round(x, 2), round(z, 2)] for x, z in orig]
    it = iter(joined)
    if not all(any(math.dist(q, r) <= 0.011 for r in it) for q in rounded):  # every node, in order
        bad.append((osm, "node lost"))
    for q in joined:
        on_edge = min(abs(q[0] / TILE - round(q[0] / TILE)), abs(q[1] / TILE - round(q[1] / TILE))) * TILE <= 0.011
        if line.distance(Point(q)) > 0.011 or (not on_edge and min(math.dist(q, r) for r in rounded) > 0.011):
            bad.append((osm, "point moved or added off a tile edge"))
            break
    if abs(length(joined) - length(rounded)) > 0.015 * len(got):  # each cut point is rounded to 1 cm
        bad.append((osm, "length", round(length(joined) - length(rounded), 3)))
    for i, p, tkey, _ in got:
        tx, tz = map(int, tkey.split("_"))
        m = ((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2)
        if tile_of(*m) != (tx, tz):
            bad.append((osm, "piece outside its tile"))
check(not bad, f"{len(snap_paths)} walkways keep every node at 1 cm, cut only on tile edges ({bad[:5]})")
pack_walk_km = sum(length(p) for v in pieces.values() for _, p, _, k in v if k in WALKS) / 1000
check(abs(pack_walk_km - snap_walk_km) < 0.001, f"path km in packs {pack_walk_km:.3f} = snapshot {snap_walk_km:.3f}")

# Benches and crossings at their OSM positions.
moved = []
for osm, e in snap_benches.items():
    b = benches.get(osm)
    if not b:
        moved.append((osm, "missing"))
    elif e["type"] == "node" and math.dist((b["x"], b["z"]), nodes[osm]) > 0.011:
        moved.append((osm, "moved"))
    elif e["type"] == "way" and b.get("p") != [[round(x, 2), round(z, 2)] for x, z in (nodes[n] for n in e["nodes"] if n in nodes)]:
        moved.append((osm, "line changed"))
check(not moved and len(benches) == len(snap_benches), f"bench count {len(benches)} = snapshot {len(snap_benches)}, none moved ({moved[:5]})")
check(crossings == snap_crossings, f"all {len(snap_crossings)} crossings kept")

# Today's area.
city = json.load(open(os.path.join(ROOT, "dist", "city", "data", "city.json"), encoding="utf8"))
play = Polygon(city["bounds"][0]["r"])
play_km = sum(LineString(p).intersection(play).length for v in pieces.values() for _, p, _, k in v if k in WALKS) / 1000
check(play_km >= 17.8, f"today's area has {play_km:.2f} km of footpaths in the packs (17.8+)")
spots = [(b["x"], b["z"]) for b in benches.values()]
matched = sum(any(math.dist((x, z), s) <= 0.5 for s in spots) for x, z, *_ in city["benches"])
check(matched >= 239, f"{matched} of city.json's {len(city['benches'])} benches sit on a pack bench (239+)")
x0, z0, x1, z1 = math.inf, math.inf, -math.inf, -math.inf
for b in city["buildings"]:
    for x, z in b["r"]:
        x0, z0, x1, z1 = min(x0, x), min(z0, z), max(x1, x), max(z1, z)
area_packs = {(i, j) for i in range(pack_of(x0, z0)[0], pack_of(x1, z1)[0] + 1) for j in range(pack_of(x0, z0)[1], pack_of(x1, z1)[1] + 1)}
osm_ids = {i for i, _ in snap_buildings}
want = {b["id"] for b in city["buildings"] if b["id"] in osm_ids}
have = {i for (i, _), t in seen.items() if pack_of_tile(*map(int, t[0].split("_"))) in area_packs}
check(want <= have, f"packs of today's area hold {len(want & have)} of {len(want)} city.json buildings still in OSM "
      f"(of {len(city['buildings'])}; missing {sorted(want - have)[:5]})")

print(f"\n{len(failures)} failure(s)" if failures else "\nall world-tiles checks pass")
sys.exit(1 if failures else 0)
