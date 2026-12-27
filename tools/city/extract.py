"""Turn an OpenStreetMap extract into dist/city/data/city.json.

Usage: python extract.py map.json facades.json out.json   (needs shapely)
map.json: https://api.openstreetmap.org/api/0.6/map.json?bbox=21.2325,48.9915,21.2475,49.0045
Units are metres. X east, Z south, origin 48.9983 N 21.2396 E.
"""
import json, math, sys
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

LAT, LON = 48.9983, 21.2396
KX, KZ = 111320 * math.cos(math.radians(LAT)), 111200
elements = json.load(open(sys.argv[1]))["elements"]
overrides = json.load(open(sys.argv[2]))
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
near, far = axis.buffer(75), axis.buffer(230)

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
    if not main and 2 not in faces and not poly.intersects(axis.buffer(170)):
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
extent = axis.buffer(170).envelope
road = unary_union(road).intersection(extent).buffer(1.5).buffer(-1.5).difference(solid)
green = []
for w in ways.values():
    t = tags(w)
    if w["nodes"][0] == w["nodes"][-1] and len(w["nodes"]) > 3 and (t.get("landuse") == "grass" or t.get("leisure") in ("park", "garden") or t.get("natural") in ("shrubbery", "scrub")):
        green.append(Polygon(pts(w)).buffer(0))
green = unary_union(green).intersection(extent)
paths = unary_union([LineString(pts(w)).buffer(1.15) for w in ways.values() if tags(w).get("highway") in ("footway", "path", "steps", "pedestrian") and len(w["nodes"]) > 1]).intersection(green)
water = unary_union([Polygon(pts(w)).buffer(0) for w in ways.values() if tags(w).get("natural") == "water" and len(w["nodes"]) > 3 and Polygon(pts(w)).intersects(near)])
grass = green.difference(unary_union([paths, road, solid, water.buffer(1.1)]))
plaza = axis.buffer(48).difference(unary_union([road, green, solid]))
gravel = unary_union([paths, water.buffer(1.1).intersection(green)]).difference(unary_union([road, solid]))
rest = extent.difference(unary_union([road, green, plaza, solid]))
yards = unary_union(yard).intersection(rest)
rest = rest.difference(yards)

points = {"trees": [], "benches": [], "statues": [], "bins": [], "bollards": []}
open_ground = unary_union([road.buffer(-0.4), solid])
for e in nodes.values():
    t, p = tags(e), Point(xz(e))
    if not t or not p.within(near) or p.within(solid):
        continue
    at = [round(p.x, 2), round(p.y, 2)]
    if t.get("natural") == "tree" and not p.within(open_ground):
        points["trees"].append(at + [1 if t.get("leaf_type") == "needleleaved" else 0])
    elif t.get("amenity") == "bench" and not p.within(open_ground):
        q = nearest_points(p, axis)[1]
        facing = math.radians(float(t["direction"])) if t.get("direction", "").isdigit() else None
        points["benches"].append(at + [round(math.atan2(q.x - p.x, q.y - p.y) if facing is None else math.pi - facing, 3)])
    elif t.get("amenity") == "waste_basket":
        points["bins"].append(at)
    elif t.get("barrier") == "bollard":
        points["bollards"].append(at)
    elif (t.get("memorial") in ("statue", "bust", "sculpture", "obelisk") or t.get("artwork_type") in ("statue", "sculpture", "bust")) and solid.distance(p) > 0.8:
        points["statues"].append({"p": at, "name": t.get("name", ""), "kind": t.get("memorial") or t.get("artwork_type"), "material": t.get("material", "")})

city = {
    "source": "OpenStreetMap contributors, ODbL 1.0",
    "origin": [LAT, LON],
    "buildings": buildings,
    "ground": {k: pack(v) for k, v in {"road": road, "grass": grass, "gravel": gravel, "plaza": plaza, "yard": yards, "rest": rest}.items()},
    "roads": lines, "crossings": crossings,
    "bounds": pack(axis.buffer(62), 1.5),
    "axis": [[[round(v, 2) for v in p] for p in s.coords] for s in street],
    **points,
}
json.dump(city, open(sys.argv[3], "w"), ensure_ascii=False, separators=(",", ":"))
fronts = [b for b in buildings if 2 in b["f"]]
print(len(buildings), "buildings,", len(fronts), "with street fronts,", {k: len(v) for k, v in points.items()}, len(crossings), "crossings", {k: len(v) for k, v in city["ground"].items()})
