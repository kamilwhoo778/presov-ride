"""Write docs/world/stats.md from a tiles.py output folder.

Usage: python tools/city/world/report.py world_dir [out.md] [--where "where the snapshot lives"]
world_dir holds manifest.json and stats.json from tiles.py. out.md defaults to docs/world/stats.md in this repo.
Standard library only.
"""
import argparse, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))


def n(v):
    return f"{v:,}".replace(",", " ") if isinstance(v, int) else str(v)


def table(head, rows):
    out = ["| " + " | ".join(head) + " |", "|" + "|".join("---" for _ in head) + "|"]
    out += ["| " + " | ".join(n(c) for c in r) + " |" for r in rows]
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("world")
    ap.add_argument("out", nargs="?", default=os.path.join(ROOT, "docs", "world", "stats.md"))
    ap.add_argument("--where", help="where the snapshot and the packs are kept (they are not in git)")
    a = ap.parse_args()
    m = json.load(open(os.path.join(a.world, "manifest.json"), encoding="utf8"))
    s = json.load(open(os.path.join(a.world, "stats.json"), encoding="utf8"))
    packs, snap, tot = m["packs"], s["snapshot"], m["totals"]
    pack_walk = round(sum(p["walk_km"] for p in packs.values()), 3)
    snap_walk = round(sum(s["walk_km"].values()), 3)
    with_b = [p for p in packs.values() if p["counts"]["buildings"]]
    biggest = max(packs.items(), key=lambda kv: kv[1]["gzip"])
    occ = s["occupancy"]
    L = [f"# Whole-city world: stats for the {snap.get('date') or snap['osm_base'][:10]} snapshot", "",
         "Written by `tools/city/world/report.py` from the output of `tools/city/world/tiles.py`. Do not edit by hand.", ""]
    L += ["## Snapshot", "", table(["Item", "Value"], [
        ["File", f"`{snap['file']}`"], ["Kept at", a.where or "not recorded"], ["Date", snap.get("date") or "?"],
        ["OSM base", snap.get("osm_base") or "?"], ["Bytes", snap["bytes"]], ["SHA-256", f"`{snap['sha256']}`"],
        ["Source", snap.get("source") or "?"],
        ["Elements", f"{n(snap['elements']['nodes'])} nodes, {n(snap['elements']['ways'])} ways, {n(snap['elements']['relations'])} relations"],
        ["Boundary", f"relation {s['boundary']['relation']}, {s['boundary']['km2']} km²" if s["boundary"]["relation"] else "none (everything kept)"],
    ]), ""]
    if snap.get("query"):
        L += ["Overpass query (`fetch.py`):", "", "```", snap["query"], "```", ""]
    L += ["## Run", "", table(["Item", "Value"], [
        ["Read (streamed)", f"{s['seconds']['read']} s"], ["Collect and cut", f"{s['seconds']['collect']} s"],
        ["Write packs", f"{s['seconds']['write']} s ({s['jobs']} process{'es' if s['jobs'] > 1 else ''})"],
        ["Part counts", f"{s['seconds']['parts']} s"], ["Total", f"{s['seconds']['total']} s"],
        ["Peak memory", f"{s['peak_mb']} MB" if s["peak_mb"] else "not measured"],
        ["Python", f"{s['python']} on {s['platform']}"],
    ]), ""]
    L += ["## W1 bar", "", table(["Check", "Plan", "Result"], [
        ["Packs with a building", "82 ± 2", len(with_b)],
        ["Tiles with a building", "1 909 ± 50", occ["128"]["cells"]],
        ["Buildings", "24 120 ± 100", tot["buildings"]],
        ["Benches", "2 587 ± 20", tot["benches"]],
        ["Path km, footway/path/pedestrian/steps/cycleway (snapshot → packs)", f"{snap_walk}",
         f"{pack_walk} ({(pack_walk - snap_walk) * 1000:+.1f} m from rounding nodes to 1 cm)"],
        ["Benches in packs = snapshot", s.get("benches_snapshot", "?"), tot["benches"]],
        ["Largest pack, gzip (≤ 1 MB)", "≤ 1 048 576 B", f"{biggest[0]}: {n(biggest[1]['gzip'])} B"],
    ]), "",
        f"All packs: {len(packs)} with {n(sum(p['tiles'] for p in packs.values()))} non-empty tiles. Packs and tiles without a building hold "
        "only walkways, roads or points: forest paths and tracks, and the parts of ways that run on past the city boundary "
        "(a way is kept whole when one of its nodes is inside).", ""]
    L += ["## Totals", "", table(["Kind", "Records"], [[k, v] for k, v in tot.items()]), "",
          "Paths and roads count pieces: a way is cut where it crosses a tile edge. "
          f"Whole ways: {n(s['ways']['paths'])} paths, {n(s['ways']['roads'])} roads.", ""]
    L += ["Snapshot length by kind (km):", "", table(["Kind", "km"], [[k, v] for k, v in s["walk_km"].items()]), ""]
    L += ["Left out:", "", table(["Reason", "Count"], [[k, v] for k, v in s["dropped"].items()]), ""]
    L += ["## Buildings per cell", "", table(["Cell", "With a building", "≥ 5", "≥ 20", "Median", "P95", "Max"],
          [[f"{c} m", o["cells"], o.get("ge5", 0), o.get("ge20", 0), o.get("median", 0), o.get("p95", 0), o.get("max", 0)] for c, o in occ.items()]), ""]
    if s["parts"]:
        L += ["## Per part", "", "Administrative areas complete in the snapshot. Buildings by the mean of their outline points, "
              "walkway and track km clipped to the area.", "",
              table(["Part", "Level", "km²", "Buildings", "Benches", "Trees", "Walk km", "Track km"],
                    [[p["name"], p["level"], p["km2"], p["buildings"], p["benches"], p["trees"], p["walk_km"], p["track_km"]] for p in s["parts"]]), ""]
    rows = sorted(packs.items(), key=lambda kv: tuple(int(v) for v in kv[0].split("_"))[::-1])
    L += ["## Per pack", "", "Pack `x_z` spans x 1 024·x … 1 024·(x+1) m, z 1 024·z … 1 024·(z+1) m from Hlavná (X east, Z south).", "",
          table(["Pack", "Tiles", "Buildings", "Benches", "Path pieces", "Walk km", "Bytes", "Gzip"],
                [[k, p["tiles"], p["counts"]["buildings"], p["counts"]["benches"], p["counts"]["paths"], p["walk_km"], p["bytes"], p["gzip"]] for k, p in rows]
                + [["**all**", sum(p["tiles"] for p in packs.values()), tot["buildings"], tot["benches"], tot["paths"], pack_walk,
                    sum(p["bytes"] for p in packs.values()), sum(p["gzip"] for p in packs.values())]]), ""]
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    open(a.out, "w", encoding="utf8", newline="\n").write("\n".join(L))
    print("wrote", a.out)


if __name__ == "__main__":
    main()
