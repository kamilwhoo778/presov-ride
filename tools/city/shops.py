"""Tenants of the shopping centre Novum from OpenStreetMap.
Usage: python shops.py <osm.json> <dist/city/data/city.json> <dist/city/data/novum.json>"""
import json, math, sys
src, city, dst = sys.argv[1:4]
c = json.load(open(city)); ring = next(b for b in c['buildings'] if b['id'] == 82412536)['r']
LAT, LON = c['origin']; kx = 111320 * math.cos(math.radians(LAT))
def inside(x, z):
    r = False
    for i, a in enumerate(ring):
        b = ring[i - 1]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: r = not r
    return r
SKIP = {'atm', 'vending_machine', 'parking_entrance', 'parking', 'toilets', 'parcel_locker', 'photo_booth', 'car_wash', ''}
KIND = {'FunZone': 'games', 'SPP': 'office', 'Fit Up': 'fitness', 'Kooperativa': 'bank'}
shops = []
for e in json.load(open(src))['elements']:
    t = e.get('tags') or {}
    if e.get('type') != 'node' or not t.get('name') or 'lat' not in e: continue
    x, z, k = (e['lon'] - LON) * kx, -(e['lat'] - LAT) * 111195, KIND.get(t['name']) or t.get('shop') or t.get('amenity') or ''
    if inside(x, z) and k not in SKIP and t.get('level') not in ('-1', '-2'):
        shops.append([t['name'].replace('´', "'"), k, round(x, 1), round(z, 1), int(t['level']) if t.get('level', '').isdigit() else None])
json.dump({'source': 'OpenStreetMap contributors, ODbL 1.0', 'shops': shops}, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(shops), 'shops')
