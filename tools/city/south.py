"""Second step after extract.py: the stops with their platforms, and the ground around the theatre and Novum.

usage: south.py dist/city/data/city.json
Positions are those of the platforms in OpenStreetMap (ODbL 1.0).
"""
import json
import math
import sys

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

# name, x, z, shelter, bench, bin, lines
PLATFORMS = [
    ["Na Hlavnej", 189.53, 291.3, 0, 1, 1, "1 2 4 5 7 8 38"], ["Na Hlavnej", 154.0, 256.4, 0, 1, 1, "1 2 4 5 7 8 38"],
    ["Trojica", -19.5, -213.6, 0, 1, 1, "1 2 4 5 7 8 38"], ["Trojica", 9.5, -98.7, 0, 1, 1, "1 2 4 5 7 8 38"],
    ["Divadlo Jonáša Záborského", 330.3, 552.6, 0, 1, 1, "2 4 8 11 18"],
    ["Veľká pošta", 416.7, 750.3, 1, 1, 1, "2 4 8 11 18"], ["Grešova", 432.3, 571.7, 1, 1, 1, "11 18 32"],
    ["Okružná", 42.2, 572.8, 1, 1, 1, "13 21 32"], ["Okružná", 31.3, 528.3, 1, 1, 1, "13 21 32"],
    ["Floriánova", -190.2, 215.2, 1, 1, 1, "13 21"], ["Floriánova", -261.1, 121.7, 0, 0, 1, "13 21"],
]
THEATRE, NOVUM = 82142672, 82412536

path = sys.argv[1]
city = json.load(open(path))
roads = unary_union([Polygon(p["r"], p["h"]) for p in city["ground"]["road"]])
lines = {k: LineString(t["p"]) for k, t in city["transit"].items()}

for key in ("north-west", "north-east"):
    t, at = city["transit"][key], lines[key].project(Point(322, 557))
    t["stops"] = sorted([q for q in t["stops"] if q[1] != "Divadlo Jonáša Záborského"] + [[round(at, 1), "Divadlo Jonáša Záborského", 328.2, 553.9]])

houses = unary_union([Polygon(b["r"]) for b in city["buildings"]])
city["platforms"] = []
for name, x, z, shelter, bench, box, numbers in PLATFORMS:
    p = Point(x, z)
    # The sign stands on the pavement, 0.7 m behind the kerb, and its face looks along the street.
    edge = roads.boundary.interpolate(roads.boundary.project(p))
    dx, dz = p.x - edge.x, p.y - edge.y
    if roads.contains(p):
        dx, dz = -dx, -dz
    n = math.hypot(dx, dz) or 1
    dx, dz = dx / n, dz / n
    x, z = edge.x + dx * 0.7, edge.y + dz * 0.7
    city["platforms"].append({"name": name, "x": round(x, 2), "z": round(z, 2), "yaw": round(math.atan2(-dx, -dz), 3), "shelter": shelter, "bench": bench, "bin": box, "lines": numbers.split()})
    print(name, round(x, 1), round(z, 1), "kerb moved", round(Point(x, z).distance(p), 1), "house", round(houses.distance(Point(x, z)), 1))

own = [Polygon(b["r"]) for b in city["buildings"] if b["id"] in (THEATRE, NOVUM)]
old = unary_union([Polygon(p["r"], p["h"]) for p in city["bounds"]])
new = unary_union([old, own[0].buffer(46), own[1].buffer(46)]).simplify(1.5)
ring = [[round(a, 2), round(b, 2)] for a, b in new.exterior.coords[:-1]]
if Polygon(ring).exterior.is_ccw == Polygon(city["bounds"][0]["r"]).exterior.is_ccw:
    pass
else:
    ring.reverse()
city["bounds"] = [{"r": ring, "h": []}]
json.dump(city, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
print("bounds", len(ring), "stops", [len(t["stops"]) for t in city["transit"].values()])
