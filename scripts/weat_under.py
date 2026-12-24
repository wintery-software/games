"""The way on foot under the railway at Santa Clara's station: from the old station's side down, under the tracks to the
platform between them, and under the rest of them to Brokaw Road; with stairs and a ramp at each of the first two, and at
the road one long ramp, that bikes go down too: 76 m from the court to where it turns up to the road.

Where it goes is OpenStreetMap's; how deep it is, and where its walls, ramps, stairs and beds are, was measured in the
lidar (USGS, 2020), and how it turns at Brokaw Road in the air photo of 2024 (NAIP) and the builder's plan of it (VTA);
what it looks like was told by hand after photographs of it.

It is told as regions, each a shape and how high its floor is: the first of two over one place is the one there. What is
round them is the ground. A wall stands wherever one is lower than what is beside it.
"""
import math
import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

from weat_part import IS_FIRST

from weat_fine import CHUNK, HEIGHT, SIDES, STEP, convex, coverage, polygons

FLOOR, ROOF, GROUND = 12, 15, 16
# (A corner nearer a cell's height than this is taken for its own: src/weat/fine.ts.)
CORNER_MOST = 1.6
# The way under the tracks, from side to side.
WEST, EAST = 482, 487
TUBE_L = 4
# The strip of red slabs down its middle.
PAVER = box(484.1, 700, 484.9, 900)

def along(*points):
    """How high it is at each x, between the heights told."""
    xs, ys = zip(*sorted(points))
    return lambda x, z: float(np.interp(x, xs, ys))

def level_at(y): return lambda x, z: y

def between(a, b):
    """What lies between two edges, each told from west to east."""
    return Polygon([*a, *b[::-1]])

# Where the ramp turns up to Brokaw Road, level by then: its inner side and its outer one, each from the way in on.
TURN_IN = [(420.7, 792.6), (421.2, 794.1), (422.2, 795.5), (423.6, 796.5), (425, 797)]
TURN_OUT = [(418.9, 798.8), (420, 799.6), (421.6, 800), (425, 800.05)]
# What stands along the pavement there, from the north: its pillars, every other one with a lamp on it.
PILLARS = [(419.3, 787.2, True), (419.6, 788.95, False), (420, 790.7, True), (420.6, 792.4, False), (418.7, 799, False)]

def regions():
    """Each: its name, its shape, how high it is, what it is laid with, and whether it slopes."""
    out = []
    put = lambda name, shape, high, tone, slopes=False: out.append(dict(name=name, shape=shape, high=high, tone=tone, slopes=slopes))
    # ── The old station's side ──
    outer = [(457.8, 856.8), (461, 857.2), (463, 857.7), (465, 858.1), (468, 858.9), (471, 859.5), (473, 860), (475, 860.8), (477, 861.7), (479, 862.6), (481, 863.3), (483, 863.9), (486, 864.3), (488, 864.2), (490, 863.6), (492, 862.6), (494, 861.6), (497, 860.2), (499, 859.2), (501, 858.2)]
    inner = [(463, 855.1), (464, 855.4), (466, 856.3), (468, 856.8), (470, 857.2), (472, 857.7), (474, 858.3), (476, 858.9), (478, 859.5), (480, 860.4), (484, 861.7), (488, 861.9), (492, 860.5), (496, 858.4), (499, 857), (501, 856.2)]
    north = [(457.8, 853.8), (462, 853.5), (466, 853.2), (470, 853.1), (474, 852.9), (478, 852.5), (479.5, 852.3)]
    south = [(463, 855.1), (466, 854.9), (470, 854.7), (474, 854.6), (479.5, 854.6)]
    put('stairs', box(491, 852.3, 500, 855.4), along((491, 12), (494, 13.5), (496, 14), (500, 16)), 'walk')
    put('court', Polygon([(479.5, 852.3), (491, 852.3), (491, 857.6), (490, 858.4), (481.5, 858.4), (479.5, 857)]), level_at(FLOOR), 'underFloor')
    put('ramp', between(north, [(457.8, 855.3), *south]), along((458, 13.3), (479.5, FLOOR)), 'walk', True)
    put('ramp', between([(457.8, 855.3), *inner], outer), along((458, 13.3), (463, 13.5), (468, 13.9), (476, 14.45), (484, 15), (492, 15.5), (499, 16), (501, 16)), 'walk', True)
    put('bed', Polygon([(479.5, 857), (481, 860), (490.5, 860), (493, 857.8), (493, 855.4), (491, 855.4), (491, 857.6), (490, 858.4), (481.5, 858.4)]), level_at(13), 'mulch')
    rest = Polygon([(463, 854), (501, 854), (501, 856.5), (488, 862.5), (480, 861), (463, 855.5)])
    put('bed', rest.intersection(box(460, 850, 490, 870)), level_at(14.5), 'mulch')
    put('bed', rest.intersection(box(490, 850, 495, 870)), level_at(14), 'mulch')
    put('bed', rest.intersection(box(495, 850, 498, 870)), level_at(15), 'mulch')
    # ── Between the tracks ──
    far = [(449.6, 827.2), (450.4, 826.6), (452, 826.2), (454, 825.8), (458, 825.4), (460, 825.2), (464, 824.8), (468, 824.4), (472, 824.1), (476, 823.7), (480, 823.2), (484, 822.8), (488, 822.5), (492, 822.3), (501, 822.3)]
    middle = [(453.5, 827.5), (456, 827.3), (460, 827), (464, 826.5), (470, 826), (476, 825.5), (480, 825.1), (487, 824.6), (490, 824.3), (501, 824.2)]
    near = [(449.6, 829.2), (453, 829.2), (456, 829.1), (460, 828.8), (466, 828.6), (472, 828.3), (478, 827.8), (480, 827.6), (490, 827.6)]
    put('stairs', Polygon([(490, 824.3), (501, 824.2), (501, 827.1), (490, 827.1)]), along((490, 12), (493, 13.5), (495, 14), (501, 17)), 'walk')
    put('court', between([p for p in middle if 480 <= p[0] <= 490], [(480, 827.6), (490, 827.6)]), level_at(FLOOR), 'underFloor')
    put('ramp', between([p for p in middle if p[0] <= 480], [p for p in near if 453 <= p[0] <= 480]), along((453, 13.7), (456, 13.55), (480, FLOOR)), 'walk', True)
    put('ramp', between(far, [(449.6, 829.2), (453, 829.2), *middle]), along((450, 13.7), (453, 13.75), (460, 14.2), (470, 15), (480, 15.6), (488, 15.9), (501, 17)), 'walk', True)
    # ── Brokaw Road's side ──
    upper = [*TURN_IN, (426.4, 797.3), (429, 797.4), (432, 796.9), (435, 796.4), (438, 795.9), (441, 795.4), (444, 794.8), (447, 794.4), (450, 794), (453, 793.7), (456, 793.4), (459, 793), (468, 792.7), (478, 792.4)]
    lower = [*TURN_OUT, (429, 800), (432, 799.9), (435, 799.7), (438, 798.6), (441, 797.8), (444, 797.3), (447, 796.9), (450, 796.8), (453, 796.2), (456, 795.9), (465, 796), (474, 796.2), (478, 796.4)]
    put('court', Polygon([(478, 792.4), (485.8, 792.4), (487, 793.6), (487, 798), (478, 798)]), level_at(FLOOR), 'underFloor')
    put('ramp', between(upper, lower), along((418, 16), (426, 16), (429, 15.5), (438, 14.75), (447, 14), (456, 13.4), (468, 12.55), (478, FLOOR)), 'walk', True)
    bank = [(447, 796.9), (450, 798.7), (456, 798.6), (466, 798.4), (474, 798.2), (478, 798)]
    for x0, x1, y in ((470, 478, 13.5), (458, 470, 14.5), (446, 458, 15)): put('cobbles', between([p for p in lower if p[0] >= 447], bank).intersection(box(x0, 780, x1, 800)), level_at(y), 'roofTan')
    # Each less those before it, on the grid its points are kept on.
    over = Polygon()
    for r in out:
        r['shape'] = shapely.union_all([p for p in polygons(shapely.difference(shapely.set_precision(r['shape'], 1 / STEP), over, grid_size=1 / STEP)) if p.area > 0.05])
        over = shapely.union(over, r['shape'], grid_size=1 / STEP)
    # (It goes on under the platform's ramp.)
    under = shapely.difference(box(WEST, 798, EAST, 852.3), unary_union([r['shape'] for r in out if r['name'] == 'court']), grid_size=1 / STEP)
    return out, over, under

def cleared():
    """Where the ground beside it has no path of its own: all along it, but where its ways come up."""
    if not IS_FIRST: return Polygon()
    _, pit, _ = regions()
    return pit.buffer(2.5).difference(unary_union([box(499.5, 850, 506, 861), box(498, 820, 506, 829), box(412, 780, 421.5, 803)]))

def round_it(new):
    """The ground beside it is level: the lidar sees it slope down into the way, and it ends at a wall."""
    if not IS_FIRST: return
    s, c = coverage(regions()[1].buffer(8))
    new[s] = np.where(c >= 0.5, np.maximum(new[s], GROUND), new[s])

def make(fine, cells, lines, meta, level, tools):
    """Digs it and draws it. Gives back which cells are its own; how high their corners are where it slopes (nan: it does not); and the corners of the ground that ends at its walls, which know nothing of the slope under them."""
    parts, pit, tunnel = regions()
    tones = fine.tones
    concrete = tones.cells['pale']
    x0, z0, x1, z1 = (int(v) for v in (pit.bounds[0] - 4, pit.bounds[1] - 4, pit.bounds[2] + 5, pit.bounds[3] + 5))
    ground = level.copy()

    # ── Whose each cell is ──
    owner = np.full(level.shape, -1)
    most = np.full(level.shape, 0.0)
    whole = np.zeros(level.shape)
    for i, r in enumerate(parts):
        s, c = coverage(r['shape'])
        whole[s] += c
        owner[s] = np.where(c > most[s], i, owner[s])
        most[s] = np.maximum(most[s], c)
    owner[whole < 0.5] = -1
    ways = np.zeros(level.shape, bool)
    ways[WEST:EAST, 798:852] = True
    ways[(owner >= 0) & np.isin(owner, [i for i, r in enumerate(parts) if r['name'] == 'court'])] = False
    top = {}
    for x, z in np.argwhere(owner >= 0):
        r = parts[owner[x, z]]
        y = r['high'](x + (1 if r['name'] == 'stairs' else 0.5), z + 0.5)
        if r['name'] == 'stairs' and y not in (13.5, 14, 16): y = math.floor(y * 2 + 0.501) / 2
        top[(int(x), int(z))] = round(y * 2) / 2

    # ── Its cells ──
    was = {k: cells[k].copy() for k in ((x, z) for x in range(x0, x1) for z in range(z0, z1))}
    for (x, z), y in top.items():
        c = cells[x, z]
        f = math.floor(y)
        v = tones.cells.get(parts[owner[x, z]]['tone'], tones.cells['path'])
        c[:FLOOR - 4], c[FLOOR - 4:FLOOR - 1] = tools['stone'], tools['cell']('dirt')
        c[FLOOR - 1:] = 0
        c[FLOOR - 1:f] = concrete
        c[f - 1] = v
        if y > f: c[f] = v | 1 << 6
        level[x, z] = y
    for x, z in np.argwhere(ways):
        c = cells[x, z]
        c[FLOOR - 1] = tones.cells['path']
        c[FLOOR:ROOF] = 0
        if not c[ROOF] >> 11: c[ROOF] = concrete
    # (Tubes end to end along the middle of its ceiling: each reaches over TUBE_L cells.)
    lamps = [(484, z) for z in range(800, 852, TUBE_L) if ways[484, z]]
    for x, z in lamps: cells[x, z, ROOF - 1] = tools['tube']
    # (The map's own walls and fences along it are told here.)
    shapely.prepare(pit)
    for x in range(x0, x1):
        for z in range(z0, z1):
            if owner[x, z] >= 0 or pit.distance(Point(x + 0.5, z + 0.5)) > 3 and not (417 <= x <= 422 and z >= 786): continue
            y = math.ceil(ground[x, z])
            c = cells[x, z, y:y + 3]
            c[np.isin(c & 63, (tones.cells['wall'] & 63, tools['cell']('concrete') & 63, tools['cell']('steel') & 63)) & ((c >> 6 & 7) != 2)] = 0
    # (What is beside it is a wall: of concrete all the way down.)
    hidden = {}
    def face(x, z, y, inside):
        """Every side that looks on to a floor `y` high at a cell, from another region."""
        for k, (dx, dz) in enumerate(SIDES):
            q = (x + dx, z + dz)
            if inside(q): continue
            c = cells[q]
            high = top.get(q, ground[q])
            f = math.ceil(high)
            if f <= y: continue
            low = math.floor(y)
            if ways[q]: low = max(low, ROOF)
            for i in range(low, f):
                if not c[i] >> 11: c[i] = concrete
            ys = [i for i in range(low, f)]
            if ys: hidden.setdefault((ys[0], len(ys), q[0] // CHUNK, q[1] // CHUNK), set()).add((*q, (k + 2) % 4))
    for x, z in np.argwhere(ways):
        # (Under the ground beside it, not under its roof.)
        for k, (dx, dz) in enumerate(SIDES):
            q = (int(x + dx), int(z + dz))
            if ways[q] or top.get(q) == FLOOR: continue
            cells[q][FLOOR - 1:ROOF] = concrete
            hidden.setdefault((FLOOR, ROOF - FLOOR, q[0] // CHUNK, q[1] // CHUNK), set()).add((*q, (k + 2) % 4))
    for (x, z), y in top.items(): face(x, z, y, lambda q, i=owner[x, z]: owner[q] == i)
    for (y, h, _, _), columns in hidden.items():
        columns = sorted(columns)
        for i in range(0, len(columns), 200): fine.pieces.append(dict(kind=0, tone=0, trim=0, flags=0, a=(columns[i][0], columns[i][1]), b=(columns[i][0] + 1, columns[i][1]), y=y, h=h, columns=columns[i:i + 200], is_hidden=True))

    # ── What its floors are laid with ──
    # The ground round it ends at its walls.
    spill = {}
    for x in range(x0, x1):
        for z in range(z0, z1):
            cell = box(x, z, x + 1, z + 1)
            is_in = owner[x, z] >= 0
            if not is_in and not cell.intersects(pit): continue
            y2 = round(ground[x, z] * 2)
            shapes = fine.tops.pop((x, z, y2), None)
            v = int(was[(x, z)][math.ceil(y2 / 2) - 1]) >> 11
            if shapes is None: shapes = [(v, False, list(cell.exterior.coords)[:-1])]
            home = (x, z)
            if is_in:
                beside = [(abs(i) + abs(k), x + i, z + k) for i in (-1, 0, 1) for k in (-1, 0, 1) if owner[x + i, z + k] < 0]
                if not beside: continue
                home = min(beside)[1:]
            for tone, is_paint, c in shapes:
                for p in polygons(Polygon(c).buffer(0).difference(pit)):
                    if p.area > 0.002: spill.setdefault(home, []).extend((tone, is_paint, q) for q in convex(p))
    for (x, z), shapes in spill.items():
        key = (x, z, round(ground[x, z] * 2))
        if key not in fine.tops and not pit.intersects(box(x, z, x + 1, z + 1)): fine.tops[key] = [(int(was[(x, z)][math.ceil(key[2] / 2) - 1]) >> 11, False, [(x, z), (x, z + 1), (x + 1, z + 1), (x + 1, z)])]
        fine.tops[key] = [*fine.tops.get(key, []), *shapes]
    for i, r in enumerate(parts):
        mine = {q: round(top[q] * 2) for q in top if owner[q] == i}
        if not mine: continue
        layers = [(r['tone'], r['shape'].buffer(1))]
        if r['name'] == 'court': layers.append(('underPaver', PAVER))
        fine.lay(r['shape'], layers, mine)
    fine.lay(tunnel, [('underFloor', tunnel.buffer(1)), ('dark', tunnel.difference(box(WEST + 0.22, 700, EAST - 0.22, 900))), ('underPaver', PAVER)], {(int(x), int(z)): 2 * FLOOR for x, z in np.argwhere(ways)})

    # ── Its walls ──
    prepared = [(shapely.prepared.prep(r['shape']), r) for r in parts]
    def beside(x, z):
        p = Point(x, z)
        return next((r for g, r in prepared if g.contains(p)), None)
    def toned(x, z, y):
        """A cell of the wall there, for what is drawn on it to go with."""
        for d in (0, 0.5, 1):
            for i, k in ((0, 0), (d, 0), (-d, 0), (0, d), (0, -d)):
                X, Z = math.floor(x + i), math.floor(z + k)
                for f in (min(HEIGHT - 1, math.floor(y)), math.floor(y) - 1, ROOF, FLOOR - 1):
                    if cells[X, Z, f] >> 11 and cells[X, Z, f] & 63 < 50: return (X, f, Z)
    count = 0
    for r in parts:
        for p in polygons(r['shape']):
            # (From the left to the right of who stands in it: its inside is to the wall's front.)
            c = list(shapely.geometry.polygon.orient(p, 1).exterior.coords)
            for run in runs(c, beside, r, ground):
                count += 1
                wall(fine, r, run, toned, ways)
    for x, way in ((WEST, 1), (EAST, -1)):
        for s in polygons(tunnel):
            a, b = s.bounds[1], s.bounds[3]
            fine.slope(box(a, FLOOR - 0.1, b, ROOF), lambda u, v, x=x: (x, v, u), 'underRibs', lambda X, Z, way=way: toned(X - way * 0.5, Z, FLOOR + 1), out=(way, 0, 0), tile=1)
    treads(fine, parts, top, owner)
    beds(cells, fine, parts, top, owner, tools)
    entrance(fine, cells, ground, tools)
    signs(fine, toned)
    lines[:] = [l for l in lines if owner[l[0], l[1]] < 0]
    meta['roads'] = [p for p in meta['roads'] if owner[p[0], p[1]] < 0]
    print('under:', len(top), 'cells dug,', int(ways.sum()), 'under the tracks,', count, 'walls')

    # ── How its ramps slope ──
    wanted = {}
    for x in range(x0, x1):
        for z in range(z0, z1):
            r = parts[owner[x, z]] if owner[x, z] >= 0 else None
            for i in (0, 1):
                for k in (0, 1):
                    h = r['high'](x + i, z + k) if r and r['slopes'] else top[(x, z)] if r else ground[x, z]
                    wanted.setdefault((x + i, z + k), []).append((h, bool(r and r['slopes']), r is None))
    high = np.full((level.shape[0] + 1, level.shape[1] + 1), np.nan)
    edge = {}
    for q, hs in wanted.items():
        if all(is_ground for _, _, is_ground in hs): continue
        slopes, flats, grounds = [h for h, s, _ in hs if s], [h for h, s, g in hs if not s and not g], [h for h, _, g in hs if g]
        if grounds and max(grounds) - min(grounds) < 0.02 and all(abs(h - grounds[0]) > CORNER_MOST for h in flats): edge[q] = grounds[0]
        # (Where the ground is not told, a slope so near under it would be taken for its own.)
        elif any(abs(h - max(slopes)) <= CORNER_MOST for h in grounds if slopes): continue
        if slopes and not any(0.02 < abs(max(slopes) - h) < 0.85 for h in flats): high[q] = max(slopes)
    return owner >= 0, high, edge

def runs(c, beside, r, ground):
    """The stretches of a region's edge along each of which one thing is beside it, higher than it is: (a, b, how high at a point)."""
    out = []
    for a, b in zip(c, c[1:]):
        l = math.dist(a, b)
        if l < 0.03: continue
        ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
        n = max(1, math.ceil(l / 0.5))
        was = None
        for i in range(n):
            d = (i + 0.5) * l / n
            x, z = a[0] + ux * d + uz * 0.06, a[1] + uz * d - ux * 0.06
            o = beside(x, z)
            if o is r: o = None; high = 0
            else: high = o['high'](x, z) if o else ground[int(a[0] + ux * d + uz * 0.8), int(a[1] + uz * d - ux * 0.8)]
            low = r['high'](x, z)
            is_wall = high > low + 0.12
            key = (id(o), is_wall)
            if was and was[0] == key: was[2] = (i + 1) * l / n; continue
            was = [key, i * l / n, (i + 1) * l / n, o, high]
            if is_wall: out.append((a, (ux, uz), was))
    return out

def arch(mid, wide, spring, crown, foot=FLOOR - 1):
    """An opening: straight up to where it springs, then round to its crown."""
    ring = [(mid + wide * math.cos(t), spring + (crown - spring) * math.sin(t)) for t in np.linspace(0, math.pi, 25)]
    return Polygon([(mid + wide, foot), *ring, (mid - wide, foot)])

def wall(fine, r, run, toned, ways):
    """One wall: its concrete, what is inlaid in it, the coping and the rail on it, and what is fixed to it."""
    a, (ux, uz), (_, d0, d1, other, high) = run
    l = d1 - d0
    ax, az = a[0] + ux * d0, a[1] + uz * d0
    # (Which way it faces: to the region.)
    nx, nz = -uz, ux
    at = lambda u, o=0.0: (ax + ux * u + nx * o, az + uz * u + nz * o)
    low = lambda u: r['high'](*at(u, 0.05))
    up = (lambda u: other['high'](*at(u, -0.05))) if other else (lambda u: high)
    cuts = np.linspace(0, l, max(2, math.ceil(l / 2) + 1))
    upright = lambda lows, highs: shapely.make_valid(Polygon([*((u, lows(u)) for u in cuts), *((u, highs(u)) for u in cuts[::-1])]))
    shape = upright(lambda u: low(u) - 0.5, up)
    under = lambda x, z: toned(x - nx * 0.5, z - nz * 0.5, 15.5 if not other else low(0) + 0.5)
    place = lambda o: lambda u, v: (at(u, o)[0], v, at(u, o)[1])
    out = (nx, 0, nz)
    # Where the way under the tracks comes out through it.
    is_portal = r['name'] == 'court' and abs(ux) > 0.9 and any(ways[int(at(u, -0.8)[0]), int(at(u, -0.8)[1])] for u in np.linspace(0.1, l - 0.1, 9))
    middle = ((WEST + EAST) / 2 - ax) / ux if abs(ux) > 0.5 else 0
    if is_portal:
        hole = arch(middle, 2.5, 13.6, 14.85)
        shape = shape.difference(hole)
        fine.slope(arch(middle, 2.62, 13.65, 14.98).difference(hole).intersection(shape), place(0.04), 'wallTaupe', under, out)
        for tone, (w0, c0), (w1, c1) in (('underOrange', (2.75, 15.05), (3.15, 15.3)), ('underMaroon', (3.7, 15.42), (4.1, 15.6)), ('underMaroon', (4.8, 15.7), (5.2, 15.86))):
            band = arch(middle, w1, FLOOR, c1).difference(arch(middle, w0, FLOOR, c0))
            fine.slope(band.intersection(shape), place(0.03), tone, under, out)
    fine.slope(shape, place(0), 'underWall', under, out)
    # (Cast in lengths, a joint between two.)
    for k in range(1, math.floor(l / 2.44)):
        u = k * l / math.floor(l / 2.44)
        fine.slope(shapely.make_valid(box(u - 0.018, -1, u + 0.018, 40)).intersection(shape), place(0.012), 'joint', under, out)
    deep = max(up(u) - low(u) for u in (0, l))
    is_way = r['name'] in ('ramp', 'court', 'stairs')
    if not is_portal and is_way and not other and l > 0.4:
        # Long low arches, one after another, along the ramps' walls.
        X = lambda u: at(u)[0]
        for tone, base, rise, wide, shift in (('underMaroon', 14.15, 1.25, 17, 0), ('underMaroon', 13.2, 1.3, 13, 5)):
            wave = lambda u: base + rise * abs(math.sin(math.pi * (X(u) - shift) / wide))
            us = np.linspace(0, l, max(2, math.ceil(l / 0.6) + 1))
            band = Polygon([*((u, wave(u)) for u in us), *((u, wave(u) + 0.24) for u in us[::-1])])
            clear = upright(lambda u: low(u) + 0.15, lambda u: max(low(u) + 0.15, up(u) - 0.2))
            fine.slope(shapely.make_valid(band).intersection(clear), place(0.03), tone, under, out)
    turn = math.atan2(uz, ux)
    # What of it stops who walks along it: a body right behind its face (its cells end up to half a metre behind it).
    # (What lies on it is behind that body's face: else it catches the head of who goes up beside it.)
    parts = [(0, min(l, middle - 2.55)), (max(0, middle + 2.55), l)] if is_portal else [(0, l)]
    for p0, p1 in parts:
        if p1 - p0 < 0.15 or deep < 0.5: continue
        n = max(1, math.ceil((p1 - p0) / 2))
        for i in range(n):
            u0, u1 = p0 + (p1 - p0) * i / n, p0 + (p1 - p0) * (i + 1) / n
            foot, head = min(low(u0), low(u1)), min(up(u0), up(u1)) - 0.1
            if head - foot > 0.4 and (s := under(*at((u0 + u1) / 2))): fine.box(*at((u0 + u1) / 2, -0.11), foot, u1 - u0 - (0.06 if l > 0.3 else 0), 0.16, head - foot, 'underWall', turn, s)
    if other:
        # A thin kerb along the edge of what is higher, and a rail on it by a ramp.
        n = max(1, math.ceil(l / 1.5))
        for i in range(n):
            u = (i + 0.5) * l / n
            x, z = at(u, -0.15)
            if s := under(*at(u)): fine.box(x, z, up(u) - 0.12, l / n + 0.02, 0.2, 0.3, 'underWall', turn, s)
        if deep > 1.2 and other['name'] == 'ramp': railing(fine, at, l, up, under, turn, 0.2)
    else:
        n = max(1, math.ceil(l / 14))
        h = 0.95 if az < 805 else 0.35
        if low(l / 2) < high - 0.3:
            for i in range(n):
                x, z = at((i + 0.5) * l / n, -0.21)
                if s := under(*at((i + 0.5) * l / n)): fine.box(x, z, high - 0.05, l / n + 0.12, 0.3, h + 0.05, 'underWall', turn, s)
            if az < 805: fence(fine, at, l, high + h, under, turn)
            else: railing(fine, at, l, up, under, turn, h)
    if is_way and l > 0.6 and deep > 0.9 and not is_portal:
        # The handrail, and the lamps under it.
        for v, w, tilt in ((0.9, 0.06, 0), ):
            bar = Polygon([*((u, low(u) + v) for u in cuts), *((u, low(u) + v + w) for u in cuts[::-1])])
            fine.slope(bar, place(0.12), 'metal', under, out)
            fine.slope(Polygon([(0, 0), (l, 0), (l, 0.06), (0, 0.06)]), lambda u, o: (at(u, 0.06 + o)[0], low(u) + v + w, at(u, 0.06 + o)[1]), 'metal', under, (0, 1, 0), grid=2)
        # (By where it is along the way, whatever stretches its wall is told in.)
        for k in range(math.floor(min(ax, at(l)[0]) / 4), math.ceil(max(ax, at(l)[0]) / 4) + 1):
            if abs(ux) < 0.3: break
            u = (k * 4 + 1 - ax) / ux
            if 0.1 < u < l - 0.1 and (s := under(*at(u))): fine.box(*at(u, 0.08), low(u) + 0.42, 0.26, 0.18, 0.24, 'metal', turn, s)

def railing(fine, at, l, up, under, turn, foot):
    """A steel rail: posts, a bar along the top, and a sheet with holes in it between them."""
    n = max(1, round(l / 1.6))
    for i in range(n):
        u = (i + 0.5) * l / n
        x, z = at(u, -0.12)
        s = under(*at(u))
        if not s: continue
        y = up(u) + foot
        fine.box(*at(i * l / n, -0.12), y - 0.02, 0.07, 0.07, 0.95, 'metal', turn, s)
        # (A little wider than its posts: who goes along it is not caught by them.)
        fine.box(x, z, y + 0.9, l / n + 0.02, 0.12, 0.07, 'metal', turn, s)
        # (Between them a sheet of steel with small holes in it.)
        fine.box(x, z, y + 0.14, l / n - 0.14, 0.03, 0.62, 'underMesh', turn, s)
        for v in (0.1, 0.78): fine.box(x, z, y + v, l / n, 0.045, 0.045, 'metal', turn, s)

def fence(fine, at, l, y, under, turn, has_rings=False):
    """A tall black fence: posts, bars, and pickets; by the road with a row of rings between its two bars at the top."""
    n = max(1, round(l / 2.4))
    if has_rings:
        m = max(1, round(l / 0.21))
        ring = Point(0, 0).buffer(0.1, 5).difference(Point(0, 0).buffer(0.068, 5))
        ux, uz = math.cos(turn), math.sin(turn)
        for k in range(m):
            x, z = at((k + 0.5) * l / m, -0.15)
            if not (s := under(*at((k + 0.5) * l / m))): continue
            for way in (1, -1): fine.slope(ring, lambda u, v, x=x, z=z, way=way: (x + ux * u - uz * 0.012 * way, y + 1.38 + v, z + uz * u + ux * 0.012 * way), 'frame', lambda X, Z, s=s: s, (-uz * way, 0, ux * way), grid=1)
    for i in range(n):
        s = under(*at((i + 0.5) * l / n))
        if not s: continue
        fine.box(*at(i * l / n, -0.15), y, 0.1, 0.1, 1.65, 'frame', turn, s)
        for v in (0.1, 1.2, 1.5): fine.box(*at((i + 0.5) * l / n, -0.15), y + v, l / n, 0.05, 0.06, 'frame', turn, s)
        m = max(2, round(l / n / 0.24))
        for k in range(1, m): fine.box(*at((i + k / m) * l / n, -0.15), y + 0.1, 0.035, 0.035, 1.14, 'frame', turn, s)

def treads(fine, parts, top, owner):
    """The steps of a stair, three to each of its cells, their edges painted, and the rail up its middle."""
    for i, r in enumerate(parts):
        if r['name'] != 'stairs': continue
        x0, z0, x1, z1 = r['shape'].bounds
        mid = (z0 + z1) / 2
        row = int(mid)
        ys = {x: top[(x, row)] for x in range(math.floor(x0), math.ceil(x1)) if (x, row) in top and owner[x, row] == i}
        for x, y in ys.items():
            s = (x, math.ceil(y) - 1, row)
            rise = ys.get(x + 1, y) - y
            # (Paint, not a box: a box on the edge would make the step too high for a stride.)
            fine.slope(box(x, z0 + 0.01, x + 0.09, z1 - 0.01), lambda u, v, y=y: (u, y + 0.015, v), 'trimYellow', lambda X, Z, s=s: s, (0, 1, 0), grid=1)
            for k in range(1, 3 if rise > 0.1 else 1):
                w = 1 - k / 3
                fine.box(x + 1 - w / 2, mid, y, w, z1 - z0 - 0.02, rise * k / 3, 'walk', 0, s)
            # (A post at each, and the bar from one to the next.)
            fine.box(x + 0.5, mid, y, 0.06, 0.06, 0.95 + rise / 2, 'metal', 0, s)
            for o in (-0.08, 0.08): fine.slope(box(x, 0, x + 1, 0.07), lambda u, v, o=o, y=y, rise=rise, x=x: (u, y + 0.9 + rise * (u - x) + v, mid + o), 'metal', lambda X, Z, s=s: s, (0, 0, 1 if o > 0 else -1), grid=1)
            fine.slope(box(x, -0.08, x + 1, 0.08), lambda u, v, y=y, rise=rise, x=x: (u, y + 0.97 + rise * (u - x), mid + v), 'metal', lambda X, Z, s=s: s, (0, 1, 0), grid=1)

def beds(cells, fine, parts, top, owner, tools):
    """What grows in the beds; and the stones on the banks by Brokaw Road."""
    rng = np.random.default_rng(12)
    for (x, z), y in sorted(top.items()):
        name = parts[owner[x, z]]['name']
        if name == 'bed' and rng.random() < 0.34: cells[x, z, math.ceil(y)] = tools['cell']('bush', int(rng.integers(0, 2)))
        if name == 'cobbles':
            s = (x, math.ceil(y) - 1, z)
            for _ in range(5): fine.box(x + rng.uniform(0.12, 0.88), z + rng.uniform(0.12, 0.88), y - 0.03, *rng.uniform(0.16, 0.34, 2), rng.uniform(0.07, 0.16), ('wallSand', 'wallTaupe', 'wallGrey')[int(rng.integers(3))], rng.uniform(0, 3.1), s)

def entrance(fine, cells, ground, tools):
    """Where it comes up by Brokaw Road: low walls with a fence on them round its turn, pillars, two with a lamp on, the station's pylon; and the signs at the stairs."""
    def on(x, z):
        X, Z = math.floor(x), math.floor(z)
        return ground[X, Z], (X, math.ceil(ground[X, Z]) - 1, Z)
    under = lambda x, z: on(x, z)[1]
    def low_wall(points, side):
        """A wall as high as one's hip along these points, `side` of them (1: to the left of who goes along it), and the fence on it."""
        for a, b in zip(points, points[1:]):
            l = math.dist(a, b)
            ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
            # (Its fence stands on its middle.)
            at = lambda u, o=0.0, a=a, ux=ux, uz=uz: (a[0] + ux * u + uz * side * (0.17 + o + 0.15), a[1] + uz * u - ux * side * (0.17 + o + 0.15))
            x, z = at(l / 2, -0.15)
            y, s = on(x, z)
            turn = math.atan2(uz, ux)
            fine.box(x, z, y - 0.1, l + 0.1, 0.32, 1.05, 'underWall', turn, s)
            fence(fine, at, l, y + 0.95, under, turn, True)
    low_wall([p[:2] for p in PILLARS[:4]], 0)
    low_wall([*TURN_IN, (426.4, 797.3), (428, 797.4)], 1)
    low_wall([*TURN_OUT, (428, 800.02)], -1)
    for x, z, has_lamp in PILLARS:
        y, s = on(x, z)
        fine.box(x, z, y, 0.58, 0.58, 2, 'underWall', 0.2, s)
        fine.box(x, z, y + 2, 0.5, 0.5, 0.05, 'underWall', 0.2, s)
        if not has_lamp: continue
        # A cast post with a crook, its bell hanging out over the pavement.
        fine.box(x, z, y + 2.04, 0.26, 0.26, 0.3, 'frame', 0, s)
        fine.box(x, z, y + 2.3, 0.12, 0.12, 2.5, 'frame', 0, s)
        crook = [(0, 4.8), (-0.08, 5.02), (-0.28, 5.12), (-0.48, 5.02), (-0.55, 4.86)]
        for (o0, v0), (o1, v1) in zip(crook, crook[1:]): fine.box(x + (o0 + o1) / 2, z, y + min(v0, v1), abs(o1 - o0) + 0.07, 0.07, abs(v1 - v0) + 0.06, 'frame', 0, s)
        for v, w in ((4.74, 0.16), (4.62, 0.3), (4.52, 0.44)): fine.box(x - 0.55, z, y + v, w, w, 0.12, 'frame', 0, s)
        fine.box(x - 0.55, z, y + 4.47, 0.3, 0.3, 0.06, 'cream', 0, s)
    # The pylon, its railways' marks one over another, and the name down its side.
    pylon(fine, 418.1, 788.4, *on(418.1, 788.4))
    # The board of times on its post; and what keeps cars out.
    y, s = on(418.7, 791)
    fine.box(418.7, 791, y, 0.3, 0.3, 0.04, 'metal', 0, s)
    fine.box(418.7, 791, y, 0.08, 0.08, 1, 'metal', 0, s)
    fine.box(418.7, 791, y + 0.9, 0.12, 0.34, 1.2, 'metal', 0, s)
    for o in (-0.065, 0.065): fine.box(418.7 + o, 791, y + 1.8, 0.02, 0.3, 0.26, 'green', 0, s), fine.box(418.7 + o, 791, y + 1.05, 0.02, 0.24, 0.66, 'white', 0, s)
    y, s = on(420.3, 796.4)
    fine.box(420.3, 796.4, y, 0.12, 0.12, 1.1, 'yellow', 0, s)
    for v in (0.62, 0.9): fine.box(420.3, 796.4, y + v, 0.13, 0.13, 0.08, 'white', 0, s)
    for x, z, h, w in ((501.6, 851.4, 2.6, 0.6), (499.8, 828, 2.6, 0.6)):
        y, s = on(x, z)
        fine.box(x, z, y, 0.22, w, h, 'frame', 0, s)
        for o in (-0.13, 0.13): fine.box(x + o, z, y + h * 0.42, 0.04, w * 0.8, h * 0.42, 'white', 0, s)
        for o in (-0.13, 0.13): fine.box(x + o * 1.2, z, y + h * 0.86, 0.04, w * 0.8, h * 0.08, 'redKerb', 0, s)

def pylon(fine, x, z, y, s):
    """The station's: four black sides, on each the marks of those who stop there and, reading down, its name."""
    from weat_costco import letters
    fine.box(x, z, y, 0.5, 0.5, 0.45, 'underWall', 0, s)
    fine.box(x, z, y + 0.45, 0.54, 0.54, 2.65, 'frame', 0, s)
    name, long = letters('Santa Clara', 0.26, 0.17)
    small, wide = letters('TRANSIT CENTER', 0.1, 0.16)
    for nx, nz in ((1, 0), (0, 1), (-1, 0), (0, -1)):
        ux, uz = nz, -nx
        # (`u` across a side and `v` up it.)
        place = lambda o: lambda u, v, ux=ux, uz=uz, nx=nx, nz=nz: (x + ux * u + nx * (0.27 + o), y + v, z + uz * u + nz * (0.27 + o))
        out = (nx, 0, nz)
        for k, tone in enumerate(('redKerb', 'signBlue', 'wallSlate', 'signBlue')):
            fine.slope(box(-0.2, 2.72 - k * 0.27, 0.2, 2.95 - k * 0.27), place(0.012), 'white', lambda X, Z: s, out, grid=1)
            fine.slope(box(-0.15, 2.76 - k * 0.27, 0.05 + 0.03 * k, 2.9 - k * 0.27), place(0.02), tone, lambda X, Z: s, out, grid=1)
        turned = lambda g, o, top: shapely.affinity.affine_transform(g, [0, 1, -1, 0, o, top])
        fine.slope(turned(name, -0.02, 1.8), place(0.015), 'white', lambda X, Z: s, out, grid=4)
        fine.slope(turned(small, -0.17, 1.8), place(0.015), 'white', lambda X, Z: s, out, grid=4)

def signs(fine, toned):
    """What is fixed to its walls: the name let into the long ramp's wall, the round mirrors at the platform's corners, and the boards that tell the way."""
    from weat_costco import letters
    # (Read from the ramp, its wall to the north.)
    name, long = letters('Santa Clara', 0.42, 0.16)
    a, b = (459, 793), (468, 792.7)
    l = math.dist(a, b)
    ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    at = lambda u, v, o: (a[0] + ux * (3 + u) - uz * o, 14.62 + v, a[1] + uz * (3 + u) + ux * o)
    s = lambda X, Z: toned(X, Z - 0.6, 15.5)
    fine.slope(name, lambda u, v: at(u, v, 0.05), 'bronze', s, (-uz, 0, ux), grid=2)
    # At the portals: which way to which trains, and that bikes are to be walked.
    for z, way in ((852.3, 1), (827.6, -1), (825, 1), (798, -1)):
        for x, side in ((WEST, 1), (EAST, -1)):
            Z = z - way * 0.55
            s = toned(x - side * 0.5, Z, FLOOR + 1)
            if not s: continue
            fine.box(x + side * 0.05, Z, FLOOR + 1.35, 0.06, 0.62, 1.05, 'frame', 0, s)
            for v, w in ((2.2, 0.44), (2.05, 0.3), (1.85, 0.4), (1.7, 0.36), (1.5, 0.26)): fine.box(x + side * 0.085, Z, FLOOR + v, 0.02, w, 0.06, 'white', 0, s)
            if side > 0:
                fine.box(x + side * 0.05, Z - way * 0.95, FLOOR + 1.45, 0.05, 1.05, 0.5, 'white', 0, s)
                for o, tone in ((-0.34, 'redKerb'), (0, 'frame'), (0.34, 'redKerb')): fine.box(x + side * 0.08, Z - way * 0.95 + o, FLOOR + 1.57, 0.02, 0.22, 0.24, tone, 0, s)
    for x, side in ((481.7, 1), (487.4, -1)):
        for z, way in ((827.45, -1), (825.15, 1)):
            s = toned(x, z - way * 0.6, 14.5)
            if not s: continue
            for r, tone, o in ((0.4, 'frame', 0.1), (0.34, 'glass', 0.13)):
                fine.slope(Point(0, 0).buffer(r, 6), lambda u, v, x=x, z=z, way=way, o=o: (x + u, 14.4 + v, z + way * (o + 0.12 * (0.4 + v))), tone, lambda X, Z, s=s: s, (0, 0, way), grid=1)
