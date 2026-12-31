"""Shared projection and grid for the whole-city world.

Units are metres. X east, Z south, origin 48.9983 N 21.2396 E (Hlavna), the same as tools/city/extract.py.
Tiles are 128 m squares, packs are 1 024 m squares (8 x 8 tiles). Indices use floor, so tile (0, 0) spans
x 0..128, z 0..128 and tile (-1, -1) spans x -128..0, z -128..0.
"""
import math

LAT, LON = 48.9983, 21.2396
KX, KZ = 111320 * math.cos(math.radians(LAT)), 111200
TILE = 128
PACK = 1024
PER_PACK = PACK // TILE  # tiles along one side of a pack
CITY = 2320257  # OSM relation of the city of Presov (admin_level 8)


def xz(lat, lon):
    return ((lon - LON) * KX, -(lat - LAT) * KZ)


def latlon(x, z):
    return (LAT - z / KZ, LON + x / KX)


def tile_of(x, z):
    return (math.floor(x / TILE), math.floor(z / TILE))


def pack_of(x, z):
    return (math.floor(x / PACK), math.floor(z / PACK))


def pack_of_tile(tx, tz):
    return (tx // PER_PACK, tz // PER_PACK)


def key(i, j):
    """File and dictionary key of a tile or pack index, e.g. "-1_3"."""
    return f"{i}_{j}"
