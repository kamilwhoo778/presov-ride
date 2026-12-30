"""Turn an OpenStreetMap extract into dist/city/data/city.json.

Usage: python extract.py map.json facades.json out.json   (needs shapely)
map.json: https://api.openstreetmap.org/api/0.6/map.json?bbox=21.2325,48.9915,21.2475,49.0045
Run fronts.py on the result: it picks the wall of each photographed house that faces the street.
Units are metres. X east, Z south, origin 48.9983 N 21.2396 E.
"""
import json, math, os, sys
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

LAT, LON = 48.9983, 21.2396
KX, KZ = 111320 * math.cos(math.radians(LAT)), 111200
elements = json.load(open(sys.argv[1]))["elements"]
overrides = json.load(open(sys.argv[2]))
overrides["fronts"] = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fronts.json"))) # houses drawn from photographs
nodes = {e["id"]: e for e in elements if e["type"] == "node"}
ways = {e["id"]: e for e in elements if e["type"] == "way"}


def xz(n):
    return ((n["lon"] - LON) * KX, -(n["lat"] - LAT) * KZ)


def pts(w):
    return [xz(nodes[n]) for n in w["nodes"] if n in nodes]


def tags(e):
    return e.get("tags", {})


def ring(coords):
    """Rounded ring with no closing point, counter-clockwise as seen from above (X right, Z down)."""
    out = []
    for x, z in coords:
        p = [round(x, 2), round(z, 2)]
        if not out or p != out[-1]:
            out.append(p)
    if out[0] == out[-1]:
        out.pop()
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(out, out[1:] + out[:1]))
    return out if area < 0 else out[::-1]


def polygons(shape, minimum=1.0):
    parts = shape.geoms if hasattr(shape, "geoms") else [shape]
    return [p for p in parts if p.geom_type == "Polygon" and p.area > minimum]


def pack(shape, tolerance=0.05):
    return [{"r": ring(p.exterior.coords), "h": [ring(h.coords) for h in p.interiors if Polygon(h).area > 0.3]}
            for p in polygons(shape.simplify(tolerance))]


street = [LineString(pts(w)) for w in ways.values() if tags(w).get("name") == "Hlavná" and "highway" in tags(w) and tags(w).get("area") != "yes"]
axis = unary_union(street)
near, far = axis.buffer(130), axis.buffer(430)

# Buildings
sources = []
for w in ways.values():
    if "building" in tags(w) and w["nodes"][0] == w["nodes"][-1] and tags(w).get("layer", "0")[0] != "-":
        sources.append((w["id"], tags(w), Polygon(pts(w))))
for r in elements:
    if r["type"] == "relation" and "building" in tags(r):
        outer = [LineString(pts(ways[m["ref"]])) for m in r["members"] if m["type"] == "way" and m["role"] == "outer" and m["ref"] in ways]
        inner = [Polygon(pts(ways[m["ref"]])) for m in r["members"] if m["type"] == "way" and m["role"] == "inner" and m["ref"] in ways and len(ways[m["ref"]]["nodes"]) > 3]
        from shapely.ops import linemerge, polygonize
        for p in polygonize(linemerge(outer) if len(outer) > 1 else outer):
            for i in inner:
                p = p.difference(i.buffer(0))
            sources.append((r["id"], tags(r), p))
sources = [(i, t, p.buffer(0)) for i, t, p in sources if p.is_valid or p.buffer(0).area > 4]
sources = [(i, t, max(polygons(p), key=lambda q: q.area)) for i, t, p in sources if polygons(p) and p.area > 8 and p.intersects(far)]
shapes = [p for _, _, p in sources]
tree = STRtree(shapes)


def covered(point, skip):
    return any(i != skip and shapes[i].distance(point) < 0.05 for i in tree.query(point.buffer(0.1)))


shops = []
for e in nodes.values():
    t = tags(e)
    kind = t.get("shop") or (t.get("amenity") if t.get("amenity") in (
        "cafe", "restaurant", "bar", "pub", "bank", "pharmacy", "fast_food", "ice_cream", "nightclub") else None)
    if kind and t.get("name") and Point(xz(e)).within(near):
        shops.append((t["name"], kind, Point(xz(e))))

buildings = []
for index, (osm, t, poly) in enumerate(sources):
    poly = Polygon(poly.exterior.simplify(0.04).coords, [h.coords for h in poly.interiors if Polygon(h).area > 6])
    main = t.get("addr:street") == "Hlavná" or str(osm) in overrides["ids"]
    outline = ring(poly.exterior.coords)
    faces = []
    for a, b in zip(outline, outline[1:] + outline[:1]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dz)
        # Outward normal of a counter-clockwise ring in this left-handed plan view.
        nx, nz = -dz / length, dx / length
        nx, nz = (nx, nz) if not poly.contains(Point((a[0] + b[0]) / 2 + nx * 0.05, (a[1] + b[1]) / 2 + nz * 0.05)) else (-nx, -nz)
        samples = [Point(a[0] + dx * k + nx * 0.6, a[1] + dz * k + nz * 0.6) for k in (0.15, 0.5, 0.85)]
        hidden = sum(covered(p, index) for p in samples)
        kind = 0 if hidden >= 2 else 1
        if kind and length > 1.2 and poly.distance(axis) < 60:
            middle = Point(a[0] + dx / 2 + nx * 0.3, a[1] + dz / 2 + nz * 0.3)
            for s in street:
                q = nearest_points(middle, s)[1]
                ray = LineString([middle, q])
                facing = (q.x - middle.x) * nx + (q.y - middle.y) * nz
                if 0 < ray.length < 60 and facing > 0.35 * ray.length and not any(shapes[i].intersects(ray) for i in tree.query(ray)):
                    kind = 2
                    break
        faces.append(kind)
    if not main and 2 in faces and poly.distance(axis) > 45:
        faces = [min(f, 1) for f in faces]
    if not main and 2 not in faces and not poly.intersects(axis.buffer(400)):
        continue
    nr = t.get("addr:streetnumber", "")
    entry = {"id": osm, "nr": nr if t.get("addr:street") == "Hlavná" else "", "r": outline, "h": [ring(h.coords) for h in poly.interiors], "f": faces}
    if t.get("name"):
        entry["name"] = t["name"]
    if t.get("building:levels", "").isdigit():
        entry["levels"] = min(8, int(t["building:levels"]))
    if t.get("building") in ("roof", "garage", "garages", "shed", "kiosk", "greenhouse"):
        entry["small"] = 1
    entry.update(overrides["ids"].get(str(osm), {}))
    if str(osm) in overrides["roofs"]:
        entry["roof"], entry["rc"] = overrides["roofs"][str(osm)]
    if entry["nr"]:
        entry.update({k: v for k, v in overrides["hlavna"].get(nr, {}).items() if k not in ("roof", "rc") or "rc" not in entry})
    entry.update(overrides["fronts"].get(entry["nr"] or str(osm), {}))
    signs = [(n, k) for n, k, p in shops if shapes[index].distance(p) < 1.5]
    if signs:
        entry["shops"] = signs[:5]
    buildings.append(entry)

# Ground
solid = unary_union([p.buffer(0.02) for p in shapes])
widths = {"residential": 6.6, "unclassified": 6, "tertiary": 7, "primary": 11, "primary_link": 7}
road, yard = [], []
lines, crossings = [], []
for w in ways.values():
    t = tags(w)
    kind = t.get("highway")
    if len(w["nodes"]) < 2 or t.get("tunnel") == "yes":
        continue
    line = LineString(pts(w))
    if not line.intersects(far):
        continue
    if kind in widths:
        width = float(t["lanes"]) * 3.4 if t.get("lanes", "").isdigit() else widths[kind]
        road.append(line.buffer(width / 2, cap_style="round", join_style="round"))
        if line.intersects(near):
            lines.append({"p": [[round(v, 2) for v in p] for p in line.coords], "w": width, "wire": int(t.get("trolley_wire") == "yes"), "lanes": int(t.get("lanes", "2"))})
            for n in w["nodes"]:
                if tags(nodes[n]).get("highway") == "crossing" and tags(nodes[n]).get("crossing") != "unmarked":
                    at = line.project(Point(xz(nodes[n])))
                    a, b = line.interpolate(max(0, at - 0.5)), line.interpolate(at + 0.5)
                    p = xz(nodes[n])
                    crossings.append([round(p[0], 2), round(p[1], 2), round(math.atan2(b.y - a.y, b.x - a.x), 4), width])
    elif kind == "service":
        yard.append(line.buffer(2.2))
extent = axis.buffer(330).envelope
# Public transport: the way each vehicle takes along the main street, in its own lane, with the stops it serves.
NORTH = [293593302, 293593303, 1550485690, 373623454, 710574689, 290589016, 1550485687, 1550485689, 1550485688]
WEST_OUT, WEST_IN, EAST = [32252198], [291939691], [185662023, 185662020, 185662021, 374574471, 185662016, 32111812]


CORNERS = []


def lane(ids, right=1.75):
    """Follow ways, move into the right-hand lane, round the corners and place a point every 2 m."""
    line = []
    for i, back in ids:
        q = pts(ways[i])[::-1] if back else pts(ways[i])
        line += q[1:] if line and math.dist(line[-1], q[0]) < 0.5 else q
    base = LineString(line)
    n = int(base.length / 2)
    raw = []
    for k in range(n + 1):
        a, b, c = base.interpolate(k * 2), base.interpolate(max(0, k * 2 - 1)), base.interpolate(min(base.length, k * 2 + 1))
        l = math.dist((b.x, b.y), (c.x, c.y)) or 1
        raw.append((a.x - (c.y - b.y) / l * right, a.y + (c.x - b.x) / l * right))
    out = []
    for k in range(n + 1):
        w = [(math.exp(-(j / 2.6) ** 2), raw[min(n, max(0, k + j))]) for j in range(-6, 7)]
        t = sum(a for a, _ in w)
        out.append((sum(a * q[0] for a, q in w) / t, sum(a * q[1] for a, q in w) / t))
    # On the inside of a sharp corner the shifted line folds back on itself: a long vehicle takes such
    # a corner in one sweep of about 9 m radius.
    turn = lambda k: abs((math.atan2(out[k + 1][1] - out[k][1], out[k + 1][0] - out[k][0]) - math.atan2(out[k][1] - out[k - 1][1], out[k][0] - out[k - 1][0]) + math.pi) % (2 * math.pi) - math.pi)
    while True:
        worst = max(range(1, len(out) - 1), key=turn)
        if turn(worst) < 0.42:
            break
        CORNERS.append(Point(out[worst]))
        a, b = max(1, worst - 11), min(len(out) - 2, worst + 11)
        way = lambda i, j: ((out[j][0] - out[i][0]) / math.dist(out[i], out[j]), (out[j][1] - out[i][1]) / math.dist(out[i], out[j]))
        P, Q, s, e = out[a], out[b], way(a - 1, a), way(b, b + 1)
        C = [P, (P[0] + s[0] * 8, P[1] + s[1] * 8), (Q[0] - e[0] * 8, Q[1] - e[1] * 8), Q]
        out[a:b + 1] = [tuple(sum(w * c[i] for w, c in zip(((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3), C)) for i in (0, 1)) for t in (k / 14 for k in range(15))]
    for _ in range(3):
        even = LineString(out)
        out = [(q.x, q.y) for q in (even.interpolate(k * 2) for k in range(int(even.length / 2) + 1))]
        out = [out[0]] + [tuple((out[k - 1][c] + 2 * out[k][c] + out[k + 1][c]) / 4 for c in (0, 1)) for k in range(1, len(out) - 1)] + [out[-1]]
    path = LineString(out)
    halts = []
    for e in nodes.values():
        t = tags(e)
        if t.get("public_transport") != "platform" or t.get("name") not in ("Na Hlavnej", "Trojica") or t.get("trolleybus") != "yes":
            continue
        x, z = xz(e)
        d = path.project(Point(x, z))
        a, b = path.interpolate(d - 1), path.interpolate(d + 1)
        if (b.x - a.x) * (z - a.y) - (b.y - a.y) * (x - a.x) > 0 and path.distance(Point(x, z)) < 9:
            halts.append([round(d, 1), t["name"], round(x, 2), round(z, 2)])
    return {"p": [[round(x, 2), round(z, 2)] for x, z in out], "stops": sorted(halts)}


up, down = [(i, False) for i in NORTH], [(i, True) for i in NORTH[::-1]]
transit = {
    "north-west": lane(up + [(i, False) for i in WEST_OUT]), "north-east": lane(up + [(i, False) for i in EAST]),
    "south-west": lane([(i, False) for i in WEST_IN] + down), "south-east": lane([(i, True) for i in EAST[::-1]] + down),
}


def sweep(path, wheelbase=5.9, joint=7.7, trailer=4.2):
    """The ground an articulated vehicle covers when its front axle follows the path."""
    A = [path.interpolate(k * 0.25) for k in range(int(path.length * 4))]
    B = path.interpolate(0)
    head = math.atan2(A[40].y - B.y, A[40].x - B.x)
    tracks, b, c = [[], [], []], (A[0].x - math.cos(head) * wheelbase, A[0].y - math.sin(head) * wheelbase), (A[0].x - math.cos(head) * (joint + trailer), A[0].y - math.sin(head) * (joint + trailer))
    for a in A:
        h = math.atan2(a.y - b[1], a.x - b[0])
        b = (a.x - math.cos(h) * wheelbase, a.y - math.sin(h) * wheelbase)
        j = (a.x - math.cos(h) * joint, a.y - math.sin(h) * joint)
        t = math.atan2(j[1] - c[1], j[0] - c[0])
        c = (j[0] - math.cos(t) * trailer, j[1] - math.sin(t) * trailer)
        for track, q in zip(tracks, ((a.x, a.y), b, c)):
            track.append(q)
    return unary_union([LineString(t).buffer(1.75) for t in tracks])


# Kerbs at the sharpest corners are rounded so far that these vehicles get round them.
CORNERS = unary_union([p.buffer(26) for p in CORNERS])
swept = unary_union([sweep(LineString(t["p"])).intersection(CORNERS) for t in transit.values()])
road = unary_union([*road, swept]).intersection(extent).buffer(1.5).buffer(-1.5).difference(solid)
green = []
for w in ways.values():
    t = tags(w)
    if w["nodes"][0] == w["nodes"][-1] and len(w["nodes"]) > 3 and (t.get("landuse") == "grass" or t.get("leisure") in ("park", "garden") or t.get("natural") in ("shrubbery", "scrub")):
        green.append(Polygon(pts(w)).buffer(0))
green = unary_union(green).intersection(extent)
paths = unary_union([LineString(pts(w)).buffer(1.15) for w in ways.values() if tags(w).get("highway") in ("footway", "path", "steps", "pedestrian") and len(w["nodes"]) > 1]).intersection(green)
water = unary_union([Polygon(pts(w)).buffer(0) for w in ways.values() if tags(w).get("natural") == "water" and len(w["nodes"]) > 3 and Polygon(pts(w)).intersects(near)])
grass = green.difference(unary_union([paths, road, solid, water.buffer(1.1)]))
# Walks outside the park: every footway, path, steps, cycleway and pedestrian street or courtyard of the map, drawn as
# paving (or as gravel when the map says the surface is loose). Tunnels and passages through houses stay hidden.
LOOSE = ("unpaved", "gravel", "fine_gravel", "compacted", "dirt", "ground", "earth", "grass", "pebblestone")
HALF = {"footway": 1.15, "path": 0.9, "steps": 1.2, "cycleway": 1.25, "pedestrian": 2.2}
paved_walks, loose_walks = [], []
# The playable ground also takes in the theatre and Novum (south.py widens the bounds the same way).
wide = unary_union([near, *(p.buffer(46) for i, _, p in sources if i in (82142672, 82412536))])
for w in ways.values():
    t = tags(w)
    kind = t.get("highway") if t.get("highway") in HALF else ("pedestrian" if t.get("area:highway") in ("footway", "pedestrian") else None)
    if not kind or len(w["nodes"]) < 2 or t.get("tunnel") in ("yes", "building_passage") or t.get("indoor") == "yes" or t.get("layer", "0")[0] == "-":
        continue
    q = pts(w)
    if (t.get("area") == "yes" or "area:highway" in t) and len(q) > 3 and w["nodes"][0] == w["nodes"][-1]:
        shape = Polygon(q).buffer(0)
    else:
        shape = LineString(q).buffer(HALF[kind], quad_segs=2)
    if shape.intersects(wide):
        (loose_walks if t.get("surface") in LOOSE else paved_walks).append(shape)
from shapely import set_precision  # a 1 cm grid keeps the many thin walks from crossing without a shared node
paved_walks = set_precision(unary_union(paved_walks).intersection(wide.buffer(20)).difference(green).buffer(0.3).buffer(-0.3), 0.01)
loose_walks = set_precision(unary_union(loose_walks).intersection(wide.buffer(20)).difference(green), 0.01)
plaza = set_precision(unary_union([axis.buffer(48), paved_walks]), 0.01).difference(set_precision(unary_union([road, green, solid, loose_walks]), 0.01))
gravel = unary_union([paths, water.buffer(1.1).intersection(green), loose_walks]).difference(unary_union([road, solid]))
rest = extent.difference(unary_union([road, green, plaza, solid, loose_walks]))
yards = unary_union(yard).intersection(rest)
rest = rest.difference(yards)

points = {"trees": [], "benches": [], "statues": [], "bins": [], "bollards": []}
open_ground = unary_union([road.buffer(-0.4), solid])
benches = []


def free(p, blocked, most=2.0):
    """A bench the map puts just inside a wall or on the kerb line, moved 0.6 m clear of it; None when that is too far."""
    if not p.within(blocked):
        return p
    edge = nearest_points(p, blocked.boundary)[1]
    d = p.distance(edge) or 1e-6
    q = Point(edge.x + (edge.x - p.x) / d * 0.6, edge.y + (edge.y - p.y) / d * 0.6)
    return q if q.distance(p) <= most and not q.within(blocked) else None


for e in nodes.values():
    t, p = tags(e), Point(xz(e))
    if t.get("amenity") == "bench" and p.within(wide):
        # A bench the map puts inside a house goes to the nearest spot 0.5 m outside the walls.
        q = nearest_points(p, solid.buffer(0.5).boundary)[1] if p.within(solid) else p
        q = q if q.distance(p) <= 5 else None
        q = q and free(q, open_ground)
        if q:
            benches.append((q, None, t.get("backrest") == "no"))
            if q is not p or not p.within(near):
                print("bench", e["id"], "moved", round(q.distance(p), 2))
        continue
    if not t or not p.within(near) or p.within(solid):
        continue
    at = [round(p.x, 2), round(p.y, 2)]
    if t.get("natural") == "tree" and not p.within(open_ground):
        points["trees"].append(at + [1 if t.get("leaf_type") == "needleleaved" else 0])
    elif t.get("amenity") == "waste_basket":
        points["bins"].append(at)
    elif t.get("barrier") == "bollard":
        points["bollards"].append(at)
    elif (t.get("memorial") in ("statue", "bust", "sculpture", "obelisk") or t.get("artwork_type") in ("statue", "sculpture", "bust")) and solid.distance(p) > 0.8:
        points["statues"].append({"p": at, "name": t.get("name", ""), "kind": t.get("memorial") or t.get("artwork_type"), "material": t.get("material", "")})

# Benches. The map gives their places, the photographs show the habit: along the walks of the park they look at the
# walk, elsewhere their back is to the green, the wall or the kerb and they look at the open pavement. Benches in one
# row all look the same way.
for w in ways.values():
    if tags(w).get("amenity") == "bench" and len(w["nodes"]) > 1:
        line = LineString(pts(w))
        if line.within(near) and line.length < 14:
            box_ = line.minimum_rotated_rectangle
            q = list(box_.exterior.coords) if box_.geom_type == "Polygon" else [line.coords[0], line.coords[-1]] * 2
            u, v = max(zip(q, q[1:]), key=lambda k: math.dist(*k))
            benches.append((line.centroid, math.atan2(v[1] - u[1], v[0] - u[0]), tags(w).get("backrest") == "no"))
walks = [LineString(pts(w)) for w in ways.values() if tags(w).get("highway") in ("footway", "path", "pedestrian") and len(w["nodes"]) > 1]
park_walks = unary_union([l for l in walks if l.length > 3 and l.intersection(green).length > 0.5 * l.length])
barrier = unary_union([*polygons(green, 150), solid, road])
squares = [Point(36, 68).buffer(27)]  # the paved square south of St Nicholas: its benches look inwards
spots = [p for p, _, _ in benches]


def outlook(p, a):
    """How far one can see over pavement from p in direction a, and how close something stands behind."""
    d = (math.cos(a), math.sin(a))
    ahead = LineString([(p.x + d[0] * 0.8, p.y + d[1] * 0.8), (p.x + d[0] * 16, p.y + d[1] * 16)]).intersection(barrier)
    back = LineString([p, (p.x - d[0] * 4, p.y - d[1] * 4)]).intersection(barrier)
    return (16 if ahead.is_empty else ahead.distance(p)), (4 if back.is_empty else back.distance(p))


facing = []
for i, (p, along, _) in enumerate(benches):
    walk = nearest_points(p, park_walks)[1]
    row = sorted((q for j, q in enumerate(spots) if j != i and 1.5 < q.distance(p) < 13), key=p.distance)[:2]
    edge = nearest_points(p, barrier.boundary)[1]
    if along is not None:
        pair = [along + math.pi / 2, along - math.pi / 2]
    elif p.buffer(1.5).intersects(green) and walk.distance(p) < 5:
        w = min((l for l in walks if l.distance(p) < 5.01), key=p.distance)
        t0 = w.project(p)
        a, b = w.interpolate(max(0, t0 - 2)), w.interpolate(min(w.length, t0 + 2))
        n = math.atan2(b.y - a.y, b.x - a.x) + math.pi / 2
        to = math.atan2(walk.y - p.y, walk.x - p.x)
        facing.append((n if math.cos(n - to) > 0 else n + math.pi, 9))
        continue
    elif square := next((q for q in squares if p.within(q)), None):
        n = math.atan2(row[0].y - p.y, row[0].x - p.x) if row else 0
        c = square.centroid
        a = max((n + math.pi / 2, n - math.pi / 2), key=lambda a: math.cos(a) * (c.x - p.x) + math.sin(a) * (c.y - p.y))
        facing.append((a, 9))
        continue
    elif edge.distance(p) > 1.4 and p.distance(axis) < 24:
        # Among the trees of the promenade: parallel to the street, looking at the people walking by.
        l = min(street, key=p.distance)
        t0 = l.project(p)
        a, b, q = l.interpolate(max(0, t0 - 6)), l.interpolate(min(l.length, t0 + 6)), l.interpolate(t0)
        n = math.atan2(b.y - a.y, b.x - a.x) + math.pi / 2
        facing.append((n if math.cos(n - math.atan2(q.y - p.y, q.x - p.x)) > 0 else n + math.pi, 9))
        continue
    elif edge.distance(p) < 3.2:
        # Parallel to the edge next to it.
        best = min((g for g in getattr(barrier.boundary, "geoms", [barrier.boundary])), key=p.distance)
        t0 = best.project(p)
        a, b = best.interpolate(t0 - 1.2 if t0 > 1.2 else 0), best.interpolate(min(best.length, t0 + 1.2))
        n = math.atan2(b.y - a.y, b.x - a.x)
        pair = [n + math.pi / 2, n - math.pi / 2]
    elif row:
        n = math.atan2(row[0].y - p.y, row[0].x - p.x)
        pair = [n + math.pi / 2, n - math.pi / 2]
    else:
        q = nearest_points(p, axis)[1]
        n = math.atan2(q.y - p.y, q.x - p.x)
        pair = [n, n + math.pi]
    score = [(lambda o: o[0] - 2.2 * o[1])(outlook(p, a)) for a in pair]
    k = 0 if score[0] >= score[1] else 1
    facing.append((pair[k], abs(score[0] - score[1])))
# The clearer case decides for its neighbours that stand parallel.
for _ in range(3):
    for i, p in enumerate(spots):
        for j, q in enumerate(spots):
            if i != j and p.distance(q) < 9 and facing[j][1] > facing[i][1] + 1 and math.cos(facing[i][0] - facing[j][0]) < -0.86:
                side = math.sin(facing[j][0]) * (q.y - p.y) + math.cos(facing[j][0]) * (q.x - p.x)
                if abs(side) < 1.2:
                    facing[i] = (facing[i][0] + math.pi, facing[j][1] - 1)
for (p, _, bare), (a, _) in zip(benches, facing):
    # Stored as the engine turns things: zero looks south, a quarter turn looks east.
    points["benches"].append([round(p.x, 2), round(p.y, 2), round(math.atan2(math.cos(a), math.sin(a)), 3), int(bare)])

city = {
    "source": "OpenStreetMap contributors, ODbL 1.0",
    "origin": [LAT, LON],
    "buildings": buildings,
    "ground": {k: pack(v, 0.1 if k in ("plaza", "rest", "gravel") else 0.05) for k, v in {"road": road, "grass": grass, "gravel": gravel, "plaza": plaza, "yard": yards, "rest": rest}.items()},
    "roads": lines, "crossings": crossings,
    "transit": transit,
    "bounds": pack(axis.buffer(118), 1.5),
    "axis": [[[round(v, 2) for v in p] for p in s.coords] for s in street],
    **points,
}
json.dump(city, open(sys.argv[3], "w"), ensure_ascii=False, separators=(",", ":"))
fronts = [b for b in buildings if 2 in b["f"]]
print(len(buildings), "buildings,", len(fronts), "with street fronts,", {k: len(v) for k, v in points.items()}, len(crossings), "crossings", {k: len(v) for k, v in city["ground"].items()})
