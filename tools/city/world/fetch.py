"""Download a dated OpenStreetMap snapshot of the whole city of Presov (or of one bounding box).

Usage:
  python tools/city/world/fetch.py [out.json] [--force] [--url URL]
  python tools/city/world/fetch.py out.json --bbox 21.2325,48.9915,21.2475,49.0045

Without --bbox it asks Overpass for everything inside the city boundary (relation 2320257), the boundary itself,
the nodes of every way and the members of building, multipolygon and administrative relations. With --bbox it uses
the OpenStreetMap API map call, the same input tools/city/extract.py reads.

The default output is $OUT_DIR/osm-city-YYYY-MM-DD.json, else ./osm-city-YYYY-MM-DD.json. An existing output is
kept and reused (a cache) unless --force is given. Next to it goes <out>.meta.json with the query, the date, the
size, the SHA-256 and the OSM base time. The snapshot is about 80 MB: never commit it.
Standard library only.
"""
import argparse, datetime, hashlib, json, os, re, sys, time, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import CITY  # noqa: E402

AGENT = "presov-ride-world/1 (+https://github.com/kamilwhoo778/presov-ride)"
OVERPASS = "https://overpass-api.de/api/interpreter"
API = "https://api.openstreetmap.org/api/0.6/map.json?bbox="


def query(relation):
    return f"""[out:json][timeout:900][maxsize:2000000000];
rel({relation})->.city;
.city map_to_area->.a;
(nwr(area.a); .city;)->.in;
way.in->.w;
.w >->.wn;
rel.in["type"~"^(multipolygon|building)$"]->.mp;
.mp >->.mpm;
rel.in["boundary"="administrative"]["admin_level"~"^(8|9|10|11|12)$"]->.adm;
.adm >->.admm;
(.in; .wn; .mpm; .admm;);
out body qt;"""


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def osm_base(path):
    with open(path, "rb") as f:
        head = f.read(4096).decode("utf8", "replace")
    m = re.search(r'"timestamp_osm_base"\s*:\s*"([^"]+)"', head)
    return m.group(1) if m else None


def download(request, out, tries=4):
    part = out + ".part"
    for attempt in range(1, tries + 1):
        try:
            with urllib.request.urlopen(request, timeout=1200) as r, open(part, "wb") as f:
                while block := r.read(1 << 20):
                    f.write(block)
            os.replace(part, out)
            return
        except Exception as e:  # network errors and Overpass 429/504: wait and try again
            print(f"try {attempt} failed: {e}", file=sys.stderr)
            if attempt == tries:
                raise
            time.sleep(30 * attempt)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("out", nargs="?")
    ap.add_argument("--bbox", help="west,south,east,north: use the OSM API map call instead of Overpass")
    ap.add_argument("--relation", type=int, default=CITY)
    ap.add_argument("--url", default=OVERPASS)
    ap.add_argument("--force", action="store_true", help="download again even when the output exists")
    a = ap.parse_args()
    today = datetime.date.today().isoformat()
    out = a.out or os.path.join(os.environ.get("OUT_DIR", "."), f"osm-{'bbox' if a.bbox else 'city'}-{today}.json")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if a.bbox:
        source, text = API + a.bbox, None
        request = urllib.request.Request(source, headers={"User-Agent": AGENT})
    else:
        source, text = a.url, query(a.relation)
        request = urllib.request.Request(a.url, data=urllib.parse.urlencode({"data": text}).encode(), headers={"User-Agent": AGENT})
    if os.path.exists(out) and not a.force:
        print("cached", out)
    else:
        started = time.time()
        download(request, out)
        print("downloaded", out, f"in {time.time() - started:.0f} s")
    meta_path = out + ".meta.json"
    meta = json.load(open(meta_path, encoding="utf8")) if os.path.exists(meta_path) and not a.force else {}
    meta.update({"file": os.path.basename(out), "source": source, "query": text, "bytes": os.path.getsize(out),
                 "sha256": sha256(out), "osm_base": osm_base(out)})
    meta.setdefault("date", today)
    json.dump(meta, open(meta_path, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print("bytes", meta["bytes"])
    print("sha256", meta["sha256"])
    print("osm_base", meta["osm_base"])


if __name__ == "__main__":
    main()
