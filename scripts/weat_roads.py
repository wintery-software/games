#!/usr/bin/env python3
"""
The streets of Weat as one drives them by the map, for the way led in a car (src/weat/roads.ts), out of OpenStreetMap:
src/weat/roads.json.

  python scripts/weat_roads.py <folder…>   (each that weat-map.py fetched into: all the land's parts at once)

Each stretch between two crossings, once for each way it is driven, with where one may go on from it: every street that
begins there, but where the map says a turn is not allowed. (The lanes of weat_lanes.py are only those the fleeing cars
take, with only the turns they make.)
"""
import importlib, json, math, os, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(__file__))
wm = importlib.import_module('weat-map')
wl = importlib.import_module('weat_lanes')
from weat_lanes import along, beside, cut, length, turn_of, way_at
PART = 1024
LINK_W = 4.6
WIDE = {'motorway': 3.65, 'trunk': 3.6, **{f'{k}_link': LINK_W for k in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')}, **wm.WIDE}
LANES = {'motorway': 3, 'trunk': 2, 'primary': 2, 'secondary': 2, 'tertiary': 2, 'unclassified': 2, 'residential': 2}
SIGNED = {'motorway': 65, 'trunk': 45, **wl.SIGNED}
# So near the land's edge they end (m); a piece shorter than this is none.
EDGE = 4
LEAST = 1.5
# A street that goes by here is none: something of the land's own stands in it (test/weatRoads.test.ts finds them).
SHUT = [(30.8, 480.3), (4621.4, 752.9)]
# Where a stretch ends and another begins is one crossing, however wide (m).
CROSSING = 60

def read(folders):
    """The ways, as they lie in the first part's cells, and which turns are not allowed."""
    from pyproj import Transformer
    project = Transformer.from_crs(4326, 32610, always_xy=True)
    at = lambda p: wm.to_cells(*project.transform(p['lon'], p['lat']))
    ways, rules = {}, {}
    for folder in folders:
        for e in json.load(open(f'{folder}/osm.json'))['elements']:
            t = e.get('tags') or {}
            if e['type'] == 'way' and t.get('highway') in WIDE and not t.get('tunnel'):
                g = [at(p) for p in e.get('geometry', []) if p]
                if len(g) > 1 and len(g) > len(ways.get(e['id'], (0, []))[1]): ways[e['id']] = (t, g)
            if e['type'] == 'relation' and t.get('type') == 'restriction' and t.get('restriction'):
                of = defaultdict(list)
                for m in e['members']: of[m.get('role')].append(m)
                via = [at(m) for m in of['via'] if m['type'] == 'node' and 'lat' in m]
                if via and 'except' not in t: rules[e['id']] = (t['restriction'], {m['ref'] for m in of['from']}, via[0], {m['ref'] for m in of['to']})
    return ways, list(rules.values())

def ways_of(t):
    """How many lanes go along it and against it, and how wide one is."""
    k = t['highway']
    one = t.get('oneway') in ('yes', '-1') or k in ('motorway', 'motorway_link')
    n = int(t.get('lanes') or (1 if k.endswith('_link') else LANES[k] if not one or k in ('primary', 'trunk', 'motorway') else 1))
    if one: return n, 0, WIDE[k], n
    ahead = int(t.get('lanes:forward') or (n - int(t['lanes:backward']) if t.get('lanes:backward') else max(1, n // 2)))
    back = int(t.get('lanes:backward') or max(1, n - ahead if t.get('lanes:forward') else n // 2))
    return ahead, back, WIDE[k], max(n, 1)

def make(folders):
    from shapely.geometry import LineString, Point
    ways, rules = read(folders)
    land = json.load(open(os.path.join(wm.ROOT, 'src/weat/land.json')))
    parts = [(0, 0), *((p['x'], p['z']) for p in land.get('parts', []))]
    has = lambda x, z: any(a <= x < a + PART and b <= z < b + PART for a, b in parts)
    inside = lambda p: all(has(p[0] + a, p[1] + b) for a in (-EDGE, EDGE) for b in (-EDGE, EDGE))
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    met = defaultdict(int)
    for _, p in ways.values():
        for i, q in enumerate(p): met[key(q)] += 1 if i in (0, len(p) - 1) else 2
    links = []
    for id_, (t, p) in ways.items():
        if t.get('oneway') == '-1': p = p[::-1]
        begin = 0
        for i in range(1, len(p)):
            if i == len(p) - 1 or met[key(p[i])] > 2: links.append((id_, t, p[begin:i + 1])); begin = i
    ends = defaultdict(list)
    for i, (_, _, p) in enumerate(links): ends[key(p[0])].append(i); ends[key(p[-1])].append(i)
    def room(i, node):
        """How much of its end is given to the crossing."""
        p = links[i][2]
        mine = way_at(p, key(p[-1]) == node)
        most = 0.5
        for j in ends[node]:
            if j == i: continue
            _, u, q = links[j]
            if abs(math.sin(turn_of(mine, way_at(q, key(q[-1]) == node)))) > 0.4: _, _, w, n = ways_of(u); most = max(most, w * n / 2 + 2)
        return most
    all_ = []
    for i, (id_, t, p) in enumerate(links):
        l = length(p)
        if l < 0.1: continue
        a, b = room(i, key(p[0])), room(i, key(p[-1]))
        if a + b > l * 0.6: a, b = (v * l * 0.6 / (a + b) for v in (a, b))
        middle = cut(p, a, l - b)
        ahead, back, w, n = ways_of(t)
        mph = float(t['maxspeed'].split()[0]) if t.get('maxspeed', '')[:1].isdigit() else SIGNED.get(t['highway'].replace('_link', ''), 25)
        for line, k, off, (from_, to) in ((middle, ahead, (n - ahead) * w / 2, (key(p[0]), key(p[-1]))), (middle[::-1], back, (n - back) * w / 2, (key(p[-1]), key(p[0])))):
            if not k: continue
            at = beside(line, off)
            # Only what is on the land: the longest run of it that is.
            m = max(1, math.ceil(length(at) / 2))
            dots = [along(at, length(at) * q / m) for q in range(m + 1)]
            runs, run = [], []
            for q, d in enumerate(dots):
                if inside(d): run.append(q)
                elif run: runs.append(run); run = []
            if run: runs.append(run)
            best = max(runs, key=len, default=[])
            if len(best) < 2: continue
            isIn, isOut = best[0] > 0, best[-1] < m
            if isIn or isOut: at = cut(at, length(at) * best[0] / m, length(at) * best[-1] / m)
            if length(at) < 0.3 or any(LineString(at).distance(Point(p)) < 1 for p in SHUT): continue
            all_.append(dict(at=at, w=k * w / 2, name=t.get('name') or None, v=min(17, mph * wl.MPH * wl.OF_SIGNED), link=i, way=id_, from_=None if isIn else from_, to=None if isOut else to))
    begins = defaultdict(list)
    for i, a in enumerate(all_):
        if a['from_']: begins[a['from_']].append(i)
    def may(a, b, node):
        for kind, from_, via, to in rules:
            if math.dist(via, node) > 0.5 or a['way'] not in from_: continue
            if kind.startswith('no_') and b['way'] in to and (kind != 'no_u_turn' or b['link'] == a['link'] or a['way'] != b['way']): return False
            if kind.startswith('only_') and b['way'] not in to: return False
        return True
    out = []
    for a in all_:
        node, on = a['to'], []
        twin = next((j for j, b in enumerate(all_) if b['link'] == a['link'] and b is not a), None)
        if node:
            for j in begins[node]:
                b = all_[j]
                if j == twin and len(ends[node]) == 2 or math.dist(a['at'][-1], b['at'][0]) > CROSSING or not may(a, b, node): continue
                on.append(j)
        # (At the land's edge there is only the way back.)
        if twin is not None and not [j for j in on if j != twin]: on = [twin]
        out.append(on)
    rows = [{'at': [round(v, 1) for p in LineString(a['at']).simplify(0.05).coords for v in p], 'to': to, 'v': round(a['v'], 1), 'w': round(a['w'], 1), **({'name': a['name']} if a['name'] else {})} for a, to in zip(all_, out)]
    path = os.path.join(wm.ROOT, 'src/weat/roads.json')
    open(path, 'w').write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in rows) + '\n]\n')
    print(len(rows), 'stretches,', round(sum(length(a['at']) for a in all_)), 'm,', len(rules), 'turns not allowed,', os.path.getsize(path), 'bytes')
    print(sorted({a['name'] for a in all_ if a['name']}))

if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    make(sys.argv[1:])
