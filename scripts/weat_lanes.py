#!/usr/bin/env python3
"""
The lanes the cars of Weat drive (src/weat/traffic.ts), out of OpenStreetMap: src/weat/lanes.json.

  python scripts/weat_lanes.py <folder…>   (those that weat-map.py fetched into, of every part of the land)

Each street's lanes lie where they are painted (weat-map.py), one after another where it goes on, and joined by a curve
where they turn into another. A lane that leads nowhere but to a street's end is left out: those that are left all lead
on, or out of the land. Where cars are parked in a lane, it goes by them.
"""
import gzip, importlib, json, math, os, struct, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(__file__))
wm = importlib.import_module('weat-map')
KINDS = {**wm.WIDE, **wm.WIDE_FAR}
LANES = {**wm.LANES, **wm.LANES_FAR}
wm.WIDE, wm.LANES = KINDS, LANES
# How far from the area's edge they begin and end (m), and how fast they are driven (m/s): so much of what the signs allow.
EDGE = 4
OF_SIGNED = 0.72
SIGNED = {'motorway': 65, 'trunk': 45, 'primary': 40, 'secondary': 30, 'tertiary': 25, 'unclassified': 25, 'residential': 20}
MPH = 0.44704
# A turn is driven so that it presses no harder than this (m/s²).
PRESS = 4.2

# How far a lane keeps from the middle of a parked car (m), and over how many metres it moves aside.
PARKED = 2.05
ASIDE = 9

def parked():
    """The middles of the cars parked on the land as it is (public/weat)."""
    land = json.load(open(os.path.join(wm.ROOT, 'src/weat/land.json')))
    return [car for part in [dict(x=0, z=0, file=land['file']), *land['parts']] for car in parked_in(**part)]

def parked_in(x, z, file, roads=None):
    b = gzip.open(os.path.join(wm.ROOT, 'public/weat', file)).read()
    n = 64 * 64
    at = 4 + struct.unpack_from('<I', b)[0] + n
    ends = struct.unpack_from(f'<{n + 1}I', b, at)
    at += 4 * (n + 1)
    cars = []
    for c in range(n):
        i = at + ends[c]
        here = []
        for column in range(256):
            runs = b[i]; i += 1
            if runs == 255: here = []
            elif runs:
                here = []
                for _ in range(runs):
                    here.append((b[i + 1] | b[i + 2] << 8) & 63); i += 3
            if 54 in here: cars.append((x + c // 64 * 16 + column // 16 + 0.5, z + c % 64 * 16 + column % 16 + 0.5))
    return cars

def past(line, cars):
    """The lane, moved aside where cars are parked in it; its ends stay."""
    l = length(line)
    n = max(2, math.ceil(l))
    dots = [along(line, l * k / n) for k in range(n + 1)]
    need = [0.0] * (n + 1)
    (x0, x1), (z0, z1) = ((min(v) - 6, max(v) + 6) for v in zip(*line))
    cars = [c for c in cars if x0 < c[0] < x1 and z0 < c[1] < z1]
    for k, (x, z) in enumerate(dots):
        (ax, az), (bx, bz) = dots[max(0, k - 1)], dots[min(n, k + 1)]
        d = math.hypot(bx - ax, bz - az) or 1
        ux, uz = (bx - ax) / d, (bz - az) / d
        for cx, cz in cars:
            if abs(cx - x) > 6 or abs(cz - z) > 6: continue
            ahead, right = (cx - x) * ux + (cz - z) * uz, (cz - z) * ux - (cx - x) * uz
            if abs(ahead) > 4.8 or abs(right) >= PARKED: continue
            by = right - PARKED if right > 0 else right + PARKED
            if abs(by) > abs(need[k]): need[k] = by
    if not any(need): return line
    sign = 1 if sum(need) > 0 else -1
    most = [max((sign * need[j] * (1 - abs(j - k) / ASIDE) for j in range(max(0, k - ASIDE), min(n, k + ASIDE) + 1)), default=0) for k in range(n + 1)]
    wide = [max(most[k], max((sign * need[j] for j in range(max(0, k - 2), min(n, k + 2) + 1)), default=0)) for k in range(n + 1)]
    even = [sum(wide[max(0, k - 2):k + 3]) / len(wide[max(0, k - 2):k + 3]) for k in range(n + 1)]
    out = []
    for k, (x, z) in enumerate(dots):
        (ax, az), (bx, bz) = dots[max(0, k - 1)], dots[min(n, k + 1)]
        d = math.hypot(bx - ax, bz - az) or 1
        by = sign * even[k] * min(1, k / ASIDE, (n - k) / ASIDE)
        out.append((x - (bz - az) / d * by, z + (bx - ax) / d * by))
    return out

def lanes_of(t):
    """How far to the right of the street's middle each lane is: those along it, and those against it (their own right)."""
    k = t['highway']
    w = KINDS[k]
    one = t.get('oneway') == 'yes'
    n = int(t.get('lanes') or (1 if one and k not in ('primary', 'trunk', 'motorway') else LANES.get(k, 1)))
    at = [(i + 0.5 - n / 2) * w for i in range(n)]
    if one: return at, []
    ahead = int(t.get('lanes:forward') or (n - int(t['lanes:backward']) if t.get('lanes:backward') else n // 2)) if n > 1 else 1
    back = int(t.get('lanes:backward') or n // 2) if n > 1 else 1
    if n == 1: return [0.9], [0.9]
    return at[n - ahead:], [-v for v in at[:back]][::-1]

def length(p): return sum(math.dist(a, b) for a, b in zip(p, p[1:]))
def along(p, d):
    for a, b in zip(p, p[1:]):
        l = math.dist(a, b)
        if d <= l and l: return (a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l)
        d -= l
    return p[-1]
def cut(p, d0, d1):
    """The part of a line from d0 to d1 along it."""
    out, d = [along(p, d0)], 0
    for a, b in zip(p, p[1:]):
        d += math.dist(a, b)
        if d0 + 0.05 < d < d1 - 0.05: out.append(b)
    return out + [along(p, d1)]
def beside(p, off):
    """The line `off` to the right of another."""
    if abs(off) < 0.01: return list(p)
    out = []
    for i, q in enumerate(p):
        ways = [(b[0] - a[0], b[1] - a[1]) for a, b in ((p[i - 1], q) if i else (q, p[1]), (q, p[i + 1]) if i + 1 < len(p) else (p[-2], q))]
        ways = [(x / math.hypot(x, z), z / math.hypot(x, z)) for x, z in ways]
        nx, nz = -(ways[0][1] + ways[1][1]) / 2, (ways[0][0] + ways[1][0]) / 2
        k = max(0.5, nx * nx + nz * nz)
        out.append((q[0] + nx * off / k, q[1] + nz * off / k))
    return out
def way_at(p, is_end):
    a, b = (along(p, max(0, length(p) - 3)), p[-1]) if is_end else (p[0], along(p, min(3, length(p))))
    d = math.dist(a, b) or 1
    return (b[0] - a[0]) / d, (b[1] - a[1]) / d
def turn_of(a, b): return math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])

def curve(a, da, b, db):
    """From a, going along da, to b, going along db."""
    far = math.dist(a, b)
    turn = abs(turn_of(da, db))
    k = far * (0.36 + 0.2 * turn / math.pi * 2 * 0.5)
    c, d = (a[0] + da[0] * k, a[1] + da[1] * k), (b[0] - db[0] * k, b[1] - db[1] * k)
    n = max(2, round(far / 1.2))
    out = []
    for i in range(n + 1):
        t = i / n
        q = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
        out.append(tuple(sum(k * p[j] for k, p in zip(q, (a, c, d, b))) for j in (0, 1)))
    return out

def make(*folders):
    from shapely.geometry import Point
    from shapely.prepared import prep
    ways, _, _ = wm.read_map(*folders)
    key = lambda p: (round(p[0], 2), round(p[1], 2))
    roads = [(t, list(g.coords)) for t, g, _ in ways if t.get('highway') in KINDS and not t.get('tunnel')]
    met = defaultdict(int)
    for _, p in roads:
        for i, q in enumerate(p): met[key(q)] += 1 if i in (0, len(p) - 1) else 2
    # The streets between one place where they meet and the next.
    links = []
    for t, p in roads:
        begin = 0
        for i in range(1, len(p)):
            if i == len(p) - 1 or met[key(p[i])] > 2: links.append((t, p[begin:i + 1])); begin = i
    # (Where only one goes on as another, they are one: a chain of pieces, each with its own lanes.)
    ends = defaultdict(list)
    for i, (t, p) in enumerate(links): ends[key(p[0])].append(i); ends[key(p[-1])].append(i)
    # How much of each end is given to the crossing.
    def room(i, node):
        t, p = links[i]
        mine = way_at(p, key(p[-1]) == node)
        if key(p[-1]) != node: mine = (-mine[0], -mine[1])
        most = 1.5
        for j in ends[node]:
            if j == i: continue
            u, q = links[j]
            other = way_at(q, key(q[-1]) == node)
            s = abs(math.sin(turn_of(mine, other)))
            if s > 0.4: most = max(most, wm.width_of(u) / 2 + 3)
        return most
    lanes, starts, stops = [], defaultdict(list), defaultdict(list)
    for i, (t, p) in enumerate(links):
        l = length(p)
        a, b = room(i, key(p[0])), room(i, key(p[-1]))
        if a + b > l * 0.8: a, b = (v * l * 0.8 / (a + b) for v in (a, b))
        middle = cut(p, a, l - b)
        ahead, back = lanes_of(t)
        signed = float(t['maxspeed'].split()[0]) if t.get('maxspeed') else SIGNED.get(t['highway'], 25)
        for line, offs, (from_, to) in ((middle, ahead, (key(p[0]), key(p[-1]))), (middle[::-1], back, (key(p[-1]), key(p[0])))):
            for j, off in enumerate(offs):
                at = beside(line, off)
                lane = dict(at=at, to=[], v=signed * MPH * OF_SIGNED, link=i, first=j == 0, last=j == len(offs) - 1, name=t.get('name'))
                starts[from_].append(len(lanes)); stops[to].append(len(lanes))
                lanes.append(lane)
    # From each lane on into others.
    for node, froms in list(stops.items()):
        for i in froms:
            a = lanes[i]
            da = way_at(a['at'], True)
            ways_on = defaultdict(list)
            for j in starts[node]:
                if lanes[j]['link'] != a['link']: ways_on[lanes[j]['link']].append(j)
            for on in ways_on.values():
                turn = turn_of(da, way_at(lanes[on[0]]['at'], False))
                if abs(turn) > 2.6: continue
                end = a['at'][-1]
                aside = lambda j: abs((lanes[j]['at'][0][0] - end[0]) * -da[1] + (lanes[j]['at'][0][1] - end[1]) * da[0])
                if abs(turn) < 0.6:
                    j = min(on, key=aside)
                    if aside(j) > 2.7: continue
                # (To the right from the lane at the right into that at the right; to the left the same.)
                elif turn > 0:
                    if not a['last']: continue
                    j = on[-1]
                else:
                    if not a['first']: continue
                    j = on[0]
                b = lanes[j]
                at = curve(end, da, b['at'][0], way_at(b['at'], False))
                l = length(at)
                r = l / max(1e-3, abs(turn))
                v = min(max(a['v'], b['v']), max(3.6, math.sqrt(PRESS * r)))
                a['to'].append(len(lanes))
                lanes.append(dict(at=at, to=[j], v=v, isTurn=True))
    # Only what is in the area: a lane that comes in from beyond it begins at its edge.
    land = prep(wm.whole_land().buffer(-EDGE, join_style='mitre'))
    inside = lambda p: land.contains(Point(p))
    out = []
    for i, a in enumerate(lanes):
        l = length(a['at'])
        n = max(1, math.ceil(l / 0.5))
        dots = [along(a['at'], l * k / n) for k in range(n + 1)]
        run = [k for k, p in enumerate(dots) if inside(p)]
        if not run: a['at'] = None; continue
        # (Of one that comes in and goes out more than once, the longest of it.)
        runs, begin = [], 0
        for k in range(1, len(run) + 1):
            if k == len(run) or run[k] != run[k - 1] + 1: runs.append(run[begin:k]); begin = k
        run = max(runs, key=len)
        a['isIn'], a['isOut'] = run[0] > 0, run[-1] < n
        if a['isIn'] or a['isOut']: a['at'] = cut(a['at'], l * run[0] / n, l * run[-1] / n)
        if a['isOut']: a['to'] = []
    for a in lanes: a['to'] = [j for j in a['to'] if lanes[j]['at'] and not lanes[j].get('isIn')]
    # What leads nowhere is left out, and what nothing leads into (but from beyond the area).
    alive = {i for i, a in enumerate(lanes) if a['at']}
    while True:
        led = {j for i in alive for j in lanes[i]['to']}
        gone = {i for i in alive if not (lanes[i]['isOut'] or any(j in alive for j in lanes[i]['to'])) or not (lanes[i]['isIn'] or i in led)}
        if not gone: break
        alive -= gone
    order = {i: n for n, i in enumerate(sorted(alive))}
    from shapely.geometry import LineString
    cars = parked()
    moved = 0
    for i in sorted(alive):
        a = lanes[i]
        line = past(a['at'], cars)
        moved += line is not a['at']
        at = LineString(line).simplify(0.05).coords
        one = dict(at=[round(v, 1) for p in at for v in p], to=[order[j] for j in a['to'] if j in alive], v=round(a['v'], 1))
        if a.get('isTurn'): one['isTurn'] = 1
        out.append(one)
    path = os.path.join(wm.ROOT, 'src/weat/lanes.json')
    open(path, 'w').write('[\n' + ',\n'.join(json.dumps(o, separators=(',', ':')) for o in out) + '\n]\n')
    print(len(cars), 'parked cars,', moved, 'lanes go by them')
    print(len(out), 'lanes,', round(sum(length(lanes[i]['at']) for i in alive)), 'm,', os.path.getsize(path), 'bytes')
    names = defaultdict(float)
    for i in alive: names[lanes[i].get('name')] += length(lanes[i]['at'])
    print({k: round(v) for k, v in names.items()})

if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    make(*sys.argv[1:])
