# Whole-city world tools (offline)

Slice W1 of the whole-city plan: a dated OpenStreetMap snapshot of all of Prešov, a tiler that cuts it into packs,
and a stats report. Nothing here is loaded by the game yet, and nothing in `dist/` changes.

Units and grid (`geo.py`): metres, X east, Z south, origin 48.9983 N 21.2396 E (Hlavná), the same projection as
`tools/city/extract.py`. Tiles are 128 m, packs are 1 024 m (8 × 8 tiles). `tile_of` and `pack_of` use floor.

## Run

```sh
python tools/city/world/fetch.py E:/presov-work/city/osm-city-2026-12-31.json      # ~44 MB, reused when it exists
python tools/city/world/tiles.py E:/presov-work/city/osm-city-2026-12-31.json E:/presov-work/city/world-2026-12-31
python tools/city/world/report.py E:/presov-work/city/world-2026-12-31 --where "E:/presov-work/city on the owner's PC"
python tests/world-tiles.py path/to/osm-bbox.json                                  # checks on today's area
```

| Script | Needs | Writes |
|---|---|---|
| `fetch.py [out] [--bbox w,s,e,n] [--force]` | standard library | the snapshot and `<out>.meta.json` (query, date, bytes, SHA-256, OSM base) |
| `tiles.py snapshot [out_dir] [--jobs N] [--boundary REL]` | `shapely`; `ijson` to stream the file | `pack-<x>_<z>.json`, `manifest.json`, `stats.json` |
| `report.py world_dir [out.md] [--where TEXT]` | standard library | `docs/world/stats.md` |

Without an output path, `fetch.py` and `tiles.py` use `$OUT_DIR`, so they also run under the World data workflow
(`.github/workflows/world-data.yml`, `tool=tools/city/world/fetch.py`, packages `shapely ijson`).
`tiles.py` streams the snapshot with `ijson` when it is installed: on the 2026-12-31 city snapshot it peaks at
about 275 MB and takes 35–50 s with one process. `--jobs` (at most 4) writes packs in parallel.

Do not commit the snapshot or the packs. Commit `docs/world/stats.md`, which records the snapshot's date, query and
SHA-256.

## What the packs hold

`manifest.json`: `{version, source, origin, tile, pack, snapshot {file, bytes, sha256, osm_base, date}, totals,
packs {"x_z": {file, bytes, gzip, tiles, counts, walk_km}}}`.

`pack-x_z.json`: `{pack: [x, z], tile: 128, tiles: {"tx_tz": {kind: [records]}}}`. Tile keys are global tile indices.

| Kind | Record | Rule |
|---|---|---|
| `buildings` | `{id, r, h, levels, small, name}` as in `city.json`, plus `rel: 1` for a relation, `u: 1` below ground | one tile, under the centroid of the outline. `levels` is the OSM value as tagged (`extract.py` caps it at 8 when it builds `city.json`). A relation keeps its largest outer ring |
| `paths` | `{id, k, i, p, t}` | `highway` footway, path, pedestrian, steps, cycleway, living_street, service, and `area:highway` footway/pedestrian outlines (`k` `area:…`). `i` is the piece number along the way, `t` a fixed set of tags (surface, footway, crossing, tunnel, bridge, layer, width…) |
| `roads` | `{id, k, i, p, w, wire, lanes}` | the other road classes, tracks and bridleways. `w` is `lanes × 3.4` m, else a default per class |
| `benches` | `{id, x, z, yaw, bare}`, bench ways add `p` (their line) and `way: 1` | `yaw` from the OSM `direction` tag (0 looks south, a quarter turn east), else `null`: the game picks the side as `extract.py` does |
| `trees`, `lamps`, `bins`, `stops`, `crossings` | `{id, x, z, …}` (`needle`, `name`/`mode`, `c` = `crossing` tag) | tile under the node (ways: their centre) |

Walkways, crossings, steps and benches are exact. No line is simplified: every OSM node is kept at 1 cm, and a cut
at a tile edge only adds a point on the edge, so no point moves and the length stays the same. Joining the pieces of
a way in `i` order gives the OSM way back. `tests/world-tiles.py` checks this on today's area.

With `--boundary` (default the city, relation 2320257) a feature is kept when one of its nodes is inside, the rule
Overpass uses for an area. Ways are kept whole, so some pieces lie outside the city. `--boundary 0` keeps everything,
which is what the test uses for the bounding-box fixture.

Not in W1: terrain, LiDAR heights, the runtime loader and the binary pack format.
