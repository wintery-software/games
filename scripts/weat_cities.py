#!/usr/bin/env python3
"""
The cities round Weat's land (src/weat/cities.ts), out of OpenStreetMap (ODbL): src/weat/cities.json.

  python scripts/weat_cities.py

Every city whose bounds come within AROUND_M of the land's middle, whole. Two cities share the lines between them, so each
line is kept once, with the numbers of those it bounds, and made simpler once, so that nothing falls between them: near
the middle hardly at all. Its points are in hundred-thousandths of a degree, a metre or so, each told from the one before.
"""
import json, math, os, urllib.parse, urllib.request

MIDDLE = (37.3546, -121.9350)
AROUND_M = 12_000
# How far a line may stray from the real one (m): within NEAR_M of the middle, and beyond.
NEAR_M, STRAY_NEAR_M, STRAY_FAR_M = 6_000, 2, 25
UNIT = 1e5
M_LAT = 111_000
M_LON = M_LAT * math.cos(math.radians(MIDDLE[0]))
ROOT = os.path.join(os.path.dirname(__file__), '..')

def metres(p):
    return ((p['lon'] - MIDDLE[1]) * M_LON, (p['lat'] - MIDDLE[0]) * M_LAT)

def simpler(line):
    """Douglas and Peucker's: the ends stay, and what is farther from the line between them than it may stray."""
    keep, left = {0, len(line) - 1}, [(0, len(line) - 1)]
    at = [metres(p) for p in line]
    while left:
        a, b = left.pop()
        (ax, ay), (bx, by) = at[a], at[b]
        far = math.hypot(bx - ax, by - ay)
        most, where = 0, None
        for i in range(a + 1, b):
            x, y = at[i]
            t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / far**2)) if far else 0
            off = math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) / (STRAY_NEAR_M if math.hypot(x, y) < NEAR_M else STRAY_FAR_M)
            if off > most:
                most, where = off, i
        if most > 1:
            keep.add(where)
            left += [(a, where), (where, b)]
    return [line[i] for i in sorted(keep)]

query = f'[out:json][timeout:120];rel(around:{AROUND_M},{MIDDLE[0]},{MIDDLE[1]})[boundary=administrative][admin_level=8];out geom;'
ask = urllib.request.Request('https://overpass-api.de/api/interpreter', urllib.parse.urlencode({'data': query}).encode(), {'User-Agent': 'voxel-map-maker/1.0'})
found = sorted(json.load(urllib.request.urlopen(ask))['elements'], key=lambda r: r['tags']['name'])
lines = {}
for n, city in enumerate(found):
    ends = {}
    for way in city['members']:
        if way['type'] != 'way' or way['role'] not in ('outer', 'inner'):
            continue
        line = lines.setdefault(way['ref'], {'of': [], 'geometry': way['geometry']})
        line['of'].append(n)
        for p in (way['geometry'][0], way['geometry'][-1]):
            ends[p['lat'], p['lon']] = ends.get((p['lat'], p['lon']), 0) + 1
    assert all(c % 2 == 0 for c in ends.values()), f"{city['tags']['name']}: its bounds do not close"
    print(city['tags']['name'], city['tags'].get('name:zh'), city['tags'].get('name:zh-Hans'))
out = []
for line in lines.values():
    was, points = (0, 0), []
    for p in simpler(line['geometry']):
        at = (round(p['lat'] * UNIT), round(p['lon'] * UNIT))
        points += [at[0] - was[0], at[1] - was[1]]
        was = at
    out.append([line['of'], points])
path = os.path.join(ROOT, 'src/weat/cities.json')
json.dump({'names': [c['tags']['name'] for c in found], 'lines': out}, open(path, 'w'), separators=(',', ':'))
print(len(out), 'lines', sum(len(l[1]) // 2 for l in out), 'points', os.path.getsize(path), 'bytes')
