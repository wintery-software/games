"""A block of Weat's land told by hand (weat_fine.py draws it): two buildings with their courts, the streets round them
and the park between, in cells of the land (x along the avenue, z away from it).

Traced from USDA NAIP aerial photographs of 2024 and OpenStreetMap; the buildings modelled after the plans and
elevations the city published for them.
"""
import math
import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from weat_fine import Tones, polygons, coverage

def tones_of(cell):
    return Tones({
        'road': ('#4d5158', 'smooth', cell('asphalt', 0)),
        'street': ('#454a51', 'smooth', cell('asphalt', 0)),
        'lane': ('#5b6067', 'smooth', cell('asphalt', 0)),
        'crossing': ('#77756f', 'flags', cell('concrete', 3)),
        'walk': ('#b7b3a9', 'flags', cell('concrete', 0)),
        'bay': ('#a7a49c', 'smooth', cell('concrete', 1)),
        'plaza': ('#9f9b93', 'flags', cell('concrete', 1)),
        'kerb': ('#d0ccc2', 'smooth', cell('concrete', 2)),
        'gutter': ('#85858a', 'smooth', cell('concrete', 3)),
        'lawn': ('#6a9350', 'lawn', cell('dirt', 1)),
        'turf': ('#5c8a48', 'lawn', cell('dirt', 1)),
        'bed': ('#62764a', 'grit', cell('dirt', 1)),
        'mulch': ('#75604d', 'grit', cell('gravel', 3)),
        'dry': ('#a8986c', 'lawn', cell('dirt', 3)),
        'dirt': ('#a08a6b', 'grit', cell('dirt', 0)),
        'dust': ('#99938a', 'grit', cell('gravel', 0)),
        'roof': ('#dedcd6', 'smooth', cell('concrete', 2)),
        'roofPad': ('#c6c4be', 'smooth', cell('concrete', 1)),
        'deck': ('#b5aa9a', 'flags', cell('concrete', 2)),
        'pool': ('#58a9c2', 'smooth', cell('asphalt', 3)),
        'play': ('#c7aa7c', 'grit', cell('sand')),
        'wall': ('#d2cabd', 'smooth', cell('plaster', 0)),
        'scrub': ('#838558', 'lawn', cell('dirt', 3)),
        'lot': ('#5f6369', 'smooth', cell('asphalt', 1)),
        'apron': ('#83837f', 'smooth', cell('asphalt', 2)),
        'pale': ('#b3aea2', 'smooth', cell('concrete', 0)),
        'ballast': ('#8b857d', 'grit', cell('gravel', 0)),
        'path': ('#b9a27e', 'grit', cell('gravel', 1)),
        'roofGrey': ('#a9a9a4', 'smooth', cell('concrete', 1)),
        'roofTan': ('#c2b79f', 'grit', cell('gravel', 2)),
        'roofDark': ('#63605c', 'grit', cell('gravel', 0)),
    }, {
        'brickRed': ('#93604a', 'bond'), 'brickBrown': ('#97826f', 'bond'), 'brickGrey': ('#a0927f', 'bond'), 'brickLight': ('#b5a898', 'bond'),
        'brickTan': ('#c39d6c', 'bond'), 'brickRust': ('#a2593f', 'bond'),
        'rust': ('#9e6450', 'smooth'), 'dark': ('#4b4c50', 'smooth'), 'charcoal': ('#3d3f43', 'smooth'), 'cream': ('#dcd6c8', 'smooth'),
        'peach': ('#c3957a', 'smooth'), 'grey': ('#7e8083', 'smooth'), 'brown': ('#806d60', 'smooth'), 'stucco': ('#cdc5b6', 'smooth'), 'rose': ('#b28f80', 'smooth'),
        'frame': ('#303338', 'smooth'), 'bronze': ('#4a4039', 'smooth'), 'coping': ('#5a5b5e', 'smooth'), 'glass': ('#ffffff', 'pane'), 'louvre': ('#5b5e62', 'slats'), 'shutter': ('#77787a', 'slats'),
        'metal': ('#b9bdc0', 'smooth'), 'unit': ('#d4d6d6', 'smooth'), 'fan': ('#7c8085', 'smooth'), 'timber': ('#a67c4f', 'smooth'), 'canvas': ('#e4dfd3', 'smooth'),
        'white': ('#e3e2da', 'smooth'), 'yellow': ('#d99f3c', 'smooth'), 'redKerb': ('#b2503f', 'smooth'), 'green': ('#58a05f', 'smooth'), 'pads': ('#dcae45', 'grit'), 'planter': ('#8b8780', 'smooth'),
        'wallWhite': ('#dfdcd3', 'smooth'), 'wallSand': ('#cbbd9f', 'smooth'), 'wallGrey': ('#b1b2ae', 'smooth'), 'wallSlate': ('#83898e', 'smooth'), 'wallTaupe': ('#a3978a', 'smooth'), 'wallBlue': ('#7d8f9d', 'smooth'), 'wallClay': ('#a8755c', 'smooth'), 'joint': ('#8f8b83', 'smooth'),
        'ribWhite': ('#e2e2dc', 'ribs'), 'ribSand': ('#cfc4ab', 'ribs'), 'ribGrey': ('#a7adb0', 'ribs'), 'ribBlue': ('#6d8599', 'ribs'), 'screen': ('#b9b8b2', 'slats'), 'skylight': ('#c9d6dc', 'smooth'),
        'shingleBrown': ('#8a7058', 'shingle'), 'shingleGrey': ('#7d7a75', 'shingle'), 'shingleTeal': ('#5b8580', 'shingle'), 'clay': ('#b87a5a', 'clay'), 'solar': ('#5d7290', 'solar'), 'trimWood': ('#6b5a4a', 'smooth'),
        'board': ('#6d5151', 'ribs'), 'boardYellow': ('#d6a552', 'ribs'), 'trimYellow': ('#dcb161', 'smooth'),
        'wallPearl': ('#e4e2dc', 'smooth'), 'wallStone': ('#a39c92', 'smooth'), 'signRed': ('#cf2a3c', 'smooth'), 'signBlue': ('#2563a6', 'smooth'), 'coldKerb': ('#c9c6bd', 'smooth'), 'brickPink': ('#b9806a', 'bond'),
        'underFloor': ('#b3967a', 'flags'), 'underPaver': ('#9c5752', 'flags'), 'underWall': ('#b4b3ac', 'smooth'), 'underOrange': ('#dc9440', 'smooth'), 'underMaroon': ('#86404a', 'smooth'), 'underRibs': ('#a5a49d', 'slats'), 'underMesh': ('#8d8980', 'smooth'),
        'brickFawn': ('#bfa283', 'bond'), 'brickOrange': ('#c07a58', 'bond'), 'terracotta': ('#c47a55', 'smooth'), 'gold': ('#dba63f', 'smooth'), 'goldDark': ('#7d5a24', 'smooth'), 'plum': ('#6b2f52', 'smooth'),
    })

# ── The buildings ──

def run(w, bays, wall, attic=None, base=None, low=2, infill=False, trim='frame', awning=False, foot=None, high=1):
    """
    A stretch of wall `w` wide: its openings from left to right (weat_fine.CODES), what it is of, over its base.
    `foot`: what its lowest `high` storeys are instead, each part of it with a width of its own: how wide, its code (one for
    each storey of the base, or one for all), and what it is of, in the base and over it, where that is not the stretch's own.
    """
    return dict(foot=foot, high=high if foot else 0, w=w, bays=bays, wall=wall, attic=attic, base=base, low=low, infill=infill, trim=trim, awning=awning)

def strip(a, b, runs, deep=5.5):
    length = math.hypot(b[0] - a[0], b[1] - a[1])
    k = length / sum(r['w'] for r in runs)
    bays, foot, at = [], [], 0.0
    for r in runs:
        d = at
        for w, c, *of in r['foot'] or ():
            tone, over = [*of, None, None][:2]
            foot.append((d, dict(r, bay=c[-1], awning=r['awning'] and c[0] not in 'Gd-DS', wall=over or r['wall'], base=(c, tone or (r['base'] or (0, r['wall']))[1]))))
            d += r['w'] * k * w / sum(p[0] for p in r['foot'])
        if not r['foot']: foot.append((at, None))
        n = len(r['bays'])
        base = r['base'] and r['base'][0]
        for i, c in enumerate(r['bays']):
            style = dict(r, bay=c)
            if base: style['base'] = (base[i * len(base) // n], r['base'][1])
            bays.append((at + r['w'] * k * i / n, style))
        at += r['w'] * k
    return dict(a=a, b=b, bays=bays, foot=foot, deep=deep)

RED, BROWN, LIGHT, GREY = 'brickRed', 'brickBrown', 'brickLight', 'brickGrey'
FAWN, ORANGE, BLACK = 'brickFawn', 'brickOrange', 'charcoal'

# The front of the first building, from left to right: where its people come in is the wide glass in its middle.
FRONT_A, FRONT_B = (516.5, 501.7), (577, 501.5)
FRONT_LIGHTS = [(1.0, '-'), *[(w, c, *of) for _ in range(3) for w, c, *of in ((1.95, 'g', BLACK, BLACK), (1.95, '-'))], (1.95, 'Dw'), (1.0, '-')]
FRONT_DOOR = [(1.2, '-'), (1.9, 'g', BLACK), (1.1, '-'), (1.4, 'g', BLACK), (2.6, 'Dg', BLACK), (1.4, 'g', BLACK), (1.4, '-'), (2.3, 'g', BLACK), (2.4, '-')]
FRONT_SHOPS = [(3.75, c, ORANGE, 'dark') for c in ('rlw',) * 4]

# Its corner by the avenue: glass in small lights under a steel roof, the brick over it, and a way in round the corner.
CORNER_E = [(0.9, '-', LIGHT, 'wallTaupe'), (2.3, 'gw', BLACK, 'wallTaupe'), (2.3, 'gw', BLACK, 'wallTaupe'), (1.0, '-', LIGHT, 'wallTaupe')]
CORNER_N = [(1.0, '-', LIGHT, 'wallTaupe'), (1.1, 'g-', BLACK, 'wallTaupe'), (2.1, 'Dw', BLACK, 'wallTaupe'), (1.1, 'g-', BLACK, 'wallTaupe'), (0.5, '-', LIGHT, 'wallTaupe')]
# The shops under the pool: a way in between the first and the second, and before the last.
POOL_SHOPS = [(1, '-'), (4.3, 'r-'), (2, 'D-'), (1, '-'), (6, 'r-'), (0.9, '-'), (3.9, 'r-'), (2.2, 'D-'), (0.9, '-'), (6.6, 'r-'), (1.4, '-')]

def canopy(a, b, d0, d1, y, out, thick, rods):
    """A flat steel roof on the wall from `a` to `b`, from `d0` to `d1` along it, and the rods it hangs by, from its edge up to the wall."""
    from weat_costco import boxes
    l = math.dist(a, b)
    ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    at = lambda d, o=0.0: (a[0] + ux * d - uz * o, a[1] + uz * d + ux * o)
    wide = (d1 - d0, out) if abs(ux) > abs(uz) else (out, d1 - d0)
    def hang(fine, cells, model, high, tools):
        from weat_town import column_under
        under = column_under(cells, high, model['base'])
        up = 0.9 * out
        def place(d, u, v):
            x, z = at(d + u, 0.05 + (out - 0.15) * (1 - v))
            return x, model['base'] + y + thick + up * v, z
        for d in rods: fine.slope(box(0, 0, 0.07, 1), lambda u, v, d=d: place(d, u, v), 'frame', under, out=(-uz, 1, ux), grid=4)
    return [boxes((*at((d0 + d1) / 2, out / 2), y, *wide, thick, 'frame'), at=at((d0 + d1) / 2, 1), hangs=True), hang]

def corner():
    """What stands out from the corner by the avenue."""
    from weat_costco import boxes, on_wall, words
    E, N = ((577, 407.6), (577, 401)), ((577, 401), (571.2, 401.02))
    after = [*canopy(*E, 0.5, 5.9, 2.85, 1.3, 0.2, (0.8, 5.5)), *canopy(*N, 0.9, 5.4, 2.85, 1.3, 0.2, (1.15, 5.1))]
    grid = lambda w, n: unary_union([*[box(w * i / n - 0.035, 0.3, w * i / n + 0.035, 2.65) for i in range(1, n)], *[box(0, v - 0.03, w, v + 0.03) for v in (0.78, 1.25, 1.72, 2.19)]])
    after += [on_wall(*E, 3.2, 0, grid(4.6, 4), 4.6, 'frame', -0.05)]
    after += [on_wall(*N, d, 0, grid(1.1, 1), 1.1, 'frame', -0.05) for d in (1.55, 4.75)]
    after += [words(*N, d, 1.45, 'ORLO', 0.15, 'gold', 0.2) for d in (1.55, 4.75)]
    # The pale edge over its brick, and the lamps at the corner.
    after += [on_wall(*w, l / 2, 2.98 - 0.16, box(0, 0, l, 0.3), l, 'white', 0.13) for w, l in ((E, 6.6), (N, 5.8))]
    for x, z in ((577.1, 401.5), (576.5, 400.9)): after.append(boxes((x, z, 2, 0.2, 0.2, 0.42, 'frame'), (x, z, 2.08, 0.23, 0.23, 0.26, 'canvas'), at=(577.5, 400.5), hangs=True))
    # Hoops for bicycles.
    for x in (565.6, 566.2, 566.8, 567.4, 568, 568.6): after.append(boxes((x, 398.7, 0, 0.06, 0.06, 0.8, 'metal'), (x, 399.5, 0, 0.06, 0.06, 0.8, 'metal'), (x, 399.1, 0.76, 0.06, 0.86, 0.06, 'metal')))
    return after

def front():
    """What stands out from it: the roof over the way in with the building's name on it, the small ones beside it, the number and the lamps."""
    from weat_costco import boxes, letters, on_wall, words
    a, b = FRONT_A, FRONT_B
    DOOR, LIGHTS = 18.97, 0.02
    at = lambda d, out=0.0: (a[0] + (b[0] - a[0]) * d / math.dist(a, b), a[1] + (b[1] - a[1]) * d / math.dist(a, b) + out)
    after = []
    def roof(*of): after.extend(canopy(a, b, *of))
    for i in range(3): roof(LIGHTS + 0.8 + 3.9 * i, LIGHTS + 3.15 + 3.9 * i, 3.35, 1.1, 0.14, (LIGHTS + 0.95 + 3.9 * i, LIGHTS + 2.95 + 3.9 * i))
    roof(DOOR + 1.0, DOOR + 3.2, 3.35, 1.1, 0.14, (DOOR + 1.15, DOOR + 3.0))
    roof(DOOR + 10.8, DOOR + 13.5, 3.35, 1.1, 0.14, (DOOR + 11, DOOR + 13.25))
    roof(DOOR + 3.7, DOOR + 10.1, 3.75, 1.6, 0.26, (DOOR + 3.95, DOOR + 9.8))
    # The glass of the way in, in small lights as a workshop's door has them.
    bars = lambda x0, x1, n, y0, y1, *ys: [*[box(x0 + (x1 - x0) * i / n - 0.035, y0, x0 + (x1 - x0) * i / n + 0.035, y1) for i in range(1, n)], *[box(x0, y - 0.035, x1, y + 0.035) for y in ys]]
    bars = unary_union([*bars(0.05, 1.35, 2, 0.3, 2.65, 1.03, 2.2), *bars(4.05, 5.35, 2, 0.3, 2.65, 1.03, 2.2), *bars(0.05, 5.35, 6, 4.05, 6.6, 4.5, 6.0)])
    after.append(on_wall(a, b, DOOR + 6.9, 0, bars, 5.4, 'frame', -0.05))
    # Its name in brass, standing on that roof, and its number on the brick.
    for out, tone in ((0.98, 'goldDark'), (1.12, 'gold')):
        shape, long = letters('ORLO', 1.45, 0.24)
        after.append(on_wall(a, b, DOOR + 5.9, 4.01, affinity.scale(shape, 0.7, 1, origin=(0, 0)), long * 0.7, tone, out))
    after += [on_wall(a, b, DOOR + 3.65, 1.75, box(0, 0, 0.9, 0.6), 0.9, 'frame', 0.05), words(a, b, DOOR + 3.65, 1.93, '1200', 0.24, 'white', 0.22)]
    # The lamps on the brick, racks for bicycles, and the flag by the crossing that says where to rent.
    for d in (LIGHTS + 0.45, LIGHTS + 7.8, LIGHTS + 15.3, DOOR + 0.6, DOOR + 10.45, DOOR + 14.4):
        x, z = at(d, 0.1)
        after.append(boxes((x, z, 2.5, 0.2, 0.2, 0.5, 'frame'), at=at(d, 1), hangs=True))
    for x in (551.6, 552.6, 553.6): after.append(boxes((x, 507.2, 0, 0.07, 0.07, 0.85, 'metal'), (x, 508, 0, 0.07, 0.07, 0.85, 'metal'), (x, 507.6, 0.8, 0.07, 0.87, 0.07, 'metal')))
    after.append(boxes((521.4, 508.6, 0, 0.5, 0.5, 0.1, 'frame'), (521.4, 508.6, 0.1, 0.06, 0.06, 3.5, 'frame'), (521.76, 508.6, 0.9, 0.66, 0.06, 2.6, 'plum')))
    return after

# Its stairs down to a door: the ground they are cut in, and row by row (cells, from and up to) how far down each is; the way up along them.
STAIRS_DOWN = [
    dict(shape=box(572.4, 443.7, 577, 447), up=(0, 1), rows=[((572, 446, 577, 447), 0.5), ((572, 444, 577, 446), 1)]),
    dict(shape=unary_union([box(469.6, 498.4, 472, 501.9), box(470, 501.8, 472, 505)]), up=(0, 1), rows=[((470, 504, 472, 505), 0.5), ((470, 503, 472, 504), 1), ((470, 502, 472, 503), 1.5), ((470, 498, 472, 502), 2)]),
]

def stairwell(fine, cells, level, flat, model, stair, tools):
    """Digs a stair down to a door at a building's foot: the walls beside it go down with it, and the door is at its bottom."""
    from weat_fine import PIECES, SIDES
    base, concrete = model['base'], fine.tones.cells['pale']
    down = {(x, z): d for (x0, z0, x1, z1), d in stair['rows'] for x in range(x0, x1) for z in range(z0, z1)}
    low = math.ceil(max(down.values()))
    for (x, z), d in down.items():
        y = base - d
        f = math.floor(y)
        c = cells[x, z]
        c[base - low - 1:base + 4] = 0
        c[base - low - 1:f] = concrete
        if y > f: c[f] = concrete | 1 << 6
        level[x, z] = y
        if flat is not None: flat[x - 1:x + 2, z - 1:z + 2] = True
        for y2 in range(2 * base - 2, 2 * base + 3): fine.tops.pop((x, z, y2), None)
    fine.lay(stair['shape'], [('pale', stair['shape'].buffer(1))], {q: round(2 * (base - d)) for q, d in down.items()})
    # The building's walls beside it.
    for p in fine.pieces:
        if p['y'] != base or p.get('is_hidden') or not any((x + SIDES[k][0], z + SIDES[k][1]) in down for x, z, k in p['columns']) and stair['shape'].distance(Point((p['a'][0] + p['b'][0]) / 2, (p['a'][1] + p['b'][1]) / 2)) > 0.1: continue
        kind = PIECES[p['kind']]
        assert kind in ('blank', 'door'), (kind, p['a'], p['b'])
        p['y'], p['h'] = base - low, p['h'] + low
        for x, z, _ in p['columns']:
            c = cells[x, z, base - low:base]
            c[(c > 0) & (c >> 11 == 0)] = concrete
        if kind == 'blank': continue
        for x, z, k in p['columns']:
            if (x + SIDES[k][0], z + SIDES[k][1]) not in down: continue
            for i in range(3): cells[x - SIDES[k][0] * i, z - SIDES[k][1] * i, base - low:base + 2] = 0
            cells[x, z, base - low - 1] = concrete
    # Where it is cut in the ground: a wall down, and a rail along its top.
    for k, (dx, dz) in enumerate(SIDES):
        beside = sorted((x + dx, z + dz) for x, z in down if (x + dx, z + dz) not in down and not model['high'].get((x + dx, z + dz)) and base - down[(x, z)] < level[x + dx, z + dz] - (0.6 if (dx, dz) == stair['up'] else 0))
        while beside:
            line = [beside.pop(0)]
            while beside and beside[0] == (line[-1][0] + abs(dz), line[-1][1] + abs(dx)): line.append(beside.pop(0))
            for q in line:
                c = cells[q][base - low:base - 1]
                c[:] = concrete
            # (From the left to the right of who stands in it; the wall faces the other way than the side does.)
            ends = [(line[0][0] + (dx < 0), line[0][1] + (dz < 0)), (line[-1][0] + (dx < 0 or dz != 0), line[-1][1] + (dz < 0 or dx != 0))]
            a, b = ends if (ends[1][0] - ends[0][0]) * -dz + (ends[1][1] - ends[0][1]) * dx > 0 else ends[::-1]
            # (By the building it goes on behind its wall.)
            ux, uz = -dz, dx
            into = lambda q: 0.4 if model['high'].get(q) else 0
            first, last = (line[0], line[-1]) if ux + uz > 0 else (line[-1], line[0])
            e, g = into((first[0] - ux, first[1] - uz)), into((last[0] + ux, last[1] + uz))
            fine.pieces.append(dict(kind=0, tone=fine.tones['pale'], trim=fine.tones['frame'], flags=0, a=(a[0] - ux * e, a[1] - uz * e), b=(b[0] + ux * g, b[1] + uz * g), y=base - low, h=low, columns=[(*q, (k + 2) % 4) for q in line]))
            l, x, z = len(line), (a[0] + b[0]) / 2 + dx * 0.12, (a[1] + b[1]) / 2 + dz * 0.12
            s = (line[l // 2][0], base - 1, line[l // 2][1])
            size = lambda along, thick: (along, thick) if dz else (thick, along)
            fine.box(x, z, base, *size(l, 0.24), 0.14, 'pale', 0, s)
            for y in (0.5, 0.92): fine.box(x, z, base + y, *size(l, 0.05), 0.05, 'frame', 0, s)
            n = max(1, round(l / 1.3))
            for i in range(n + 1):
                o = (l - 0.06) * (i / n - 0.5)
                fine.box(x + (o if dz else 0), z + (o if dx else 0), base + 0.14, 0.05, 0.05, 0.8, 'frame', 0, s)
    # Its steps: three to each row.
    ux, uz = stair['up']
    for (x0, z0, x1, z1), d in stair['rows']:
        ahead = down.get((x1 if ux else x0, z1 if uz else z0), 0)
        for k in (1, 2):
            w = 1 - k / 3
            x, z = (x1 - w / 2, (z0 + z1) / 2) if ux else ((x0 + x1) / 2, z1 - w / 2)
            fine.box(x, z, base - d, *((w, z1 - z0 - 0.02) if ux else (x1 - x0 - 0.02, w)), (d - ahead) * k / 3, 'pale', 0, (math.floor(x), math.ceil(base - d) - 1, math.floor(z)))

def orlo():
    outline = [(469.7, 501.9), (469.4, 491.6), (469.4, 490.1), (468.7, 468.9), (498.6, 450.0), (517.0, 481.1), (516.7, 493.3), (516.5, 498.2), (516.5, 501.7), (577.0, 501.5), (577.0, 401.0), (543.3, 401.1), (522.5, 413.5), (532.7, 430.6), (548.5, 421.2), (556.7, 421.3), (557.1, 482.1), (528.1, 482.0), (528.1, 476.6), (533.9, 471.5), (506.0, 423.3), (451.5, 455.6), (451.5, 460.8), (449.6, 460.8), (449.6, 502.0)]
    podium = [(449.6, 502), (449.6, 460.8), (451.5, 460.8), (451.5, 455.6), (522.5, 413.5), (543.3, 401.1), (577, 401), (577, 501.5), (516.5, 501.7), (516.5, 498.2), (507.6, 498.2), (507.6, 501.8)]
    sixth = [
        [(449, 491), (469.6, 491), (469.6, 502.5), (449, 502.5)],
        [(490.6, 431.0), (505.8, 422.6), (511.6, 432.9), (503.9, 437.3), (496.0, 440.0)],
        [(522.1, 413.2), (531.7, 407.4), (536.8, 415.8), (527.4, 421.4)],
        [(568, 436), (577.6, 436), (577.6, 443.7), (568, 443.7)],
        [(568, 450), (577.6, 450), (577.6, 457.9), (568, 457.9)],
    ]
    G2 = ('l', GREY)
    strips = [
        strip((577, 401), (543.3, 401.1), [run(5.8, 'gg', 'dark', base=('-', LIGHT), low=1, foot=CORNER_N, high=2), run(5, '-n', LIGHT), run(3.6, 'b', 'dark'), run(15.8, 'wwww', LIGHT, base=('wwww', LIGHT)), run(3.5, 'b', 'dark')]),
        strip((543.3, 401.1), (522.5, 413.5), [run(12.6, 'www', LIGHT, attic='dark', base=('lll', LIGHT)), run(10.9, 'www', LIGHT, base=('lll', LIGHT))]),
        strip((522.5, 413.5), (506, 423.3), [run(16, 'llll', 'charcoal')]),
        strip((506, 423.3), (451.5, 455.6), [run(15.7, 'wwww', RED, base=('llll', RED)), run(2, '-', 'dark'), run(3.8, '-n', 'dark'), run(3.6, 'b', 'dark'), run(15.8, 'wwww', BROWN, base=('llll', RED)), run(3.6, 'b', 'dark'), run(15.9, 'wwww', BROWN, attic='dark', base=('wwww', RED)), run(4.4, 'gg', 'dark', base=('rr', RED))]),
        strip((577, 501.5), (577, 401), [run(5.6, 'bn', 'dark', base=('rr', ORANGE), awning=True), run(19.2, 'wwwww', 'terracotta', base=('rrrrr', ORANGE), infill=True, awning=True), run(7.9, 'bw', 'dark', base=('--', 'dark'), foot=[(7.9, 'G')]),
            run(18.7, 'wwwww', GREY, attic='dark', base=('wwwww', GREY), awning=True, foot=[(0.9, '-'), (6.4, 'l'), (1, '-'), (2.6, 'l'), (1, '-'), (6.2, 'l'), (0.6, '-')]), run(5.8, '-n', 'rose'),
            run(20.2, 'wwwww', GREY, base=('wwwww', GREY), awning=True, foot=[(1.2, '-'), (6.4, 'l'), (1.2, '-'), (2.3, 'l'), (7.8, 'G'), (1.3, '-')]), run(3, 'b', 'dark', foot=[(3, 'l')]),
            run(12, 'www', GREY, base=('www', GREY), foot=[(1.4, '-'), (5.7, 'd'), (1.2, '-'), (0.4, '-'), (2, 'Sw'), (1.3, '-')], high=2), run(6.5, 'gb', 'dark', base=('-', LIGHT), low=1, foot=CORNER_E, high=2)]),
        strip((449.6, 501.8), (577, 501.5), [run(20.2, 'bwwww', RED, base=('rrrrr', RED), awning=True), run(7.4, '-', 'dark'), run(30.2, 'rrrrrrrr', RED, base=('r', RED), awning=True, foot=POOL_SHOPS, high=2), run(9.1, 'gg', 'dark', base=('gg', 'dark'), foot=[(0.4, '-'), (2, 'Dg'), (6.7, 'gg')]), run(15.7, 'wwww', FAWN, foot=FRONT_LIGHTS, high=4), run(3, 'b', 'dark'), run(15.7, 'wwww', FAWN, attic='wallTaupe', foot=FRONT_DOOR, high=2), run(1.9, 'n', 'wallTaupe', foot=[(1.9, 'D')]), run(5.1, 'n-', 'terracotta'), run(3.7, 'w', 'dark'), run(15, 'wwwb', 'terracotta', infill=True, awning=True, foot=FRONT_SHOPS, high=3)]),
        strip((449.6, 455.6), (449.6, 502), [run(6, 'gb', 'dark', base=('rr', RED)), run(19.2, 'wwwww', BROWN, base=('lllll', RED)), run(5.4, 'b', 'dark'), run(3.7, '-', BROWN), run(2.4, 'n', 'dark'), run(8.4, 'ww', RED, base=('ll', RED))]),
        strip((469.4, 501.9), (468.7, 468.9), [run(9, 'bw', RED, foot=[(1.3, '-'), (1.6, 'S'), (6.1, '-')]), run(3.6, 'b', 'dark'), run(19.2, 'wwwww', 'rust')], 2),
        strip((468.7, 468.9), (498.6, 450), [run(1.6, '-', 'dark'), run(14, 'wwww', 'rust', attic='dark'), run(2, 'n', 'dark'), run(17.8, 'wwwww', 'rust')], 2),
        strip((498.6, 450), (517, 481.1), [run(2.6, 'w', 'dark'), run(11, 'www', 'rust', attic='dark'), run(4.3, 'w', 'dark'), run(14.5, 'wwww', 'rust'), run(3.8, 'b', 'dark')], 2),
        strip((516.8, 481.1), (516.5, 501.7), [run(20.6, 'wwwwb', FAWN)], 2),
        strip((533.9, 471.5), (506, 423.3), [run(5, 'w', 'dark'), run(15.7, 'wwww', 'rust', attic='dark'), run(2.6, 'w', 'dark'), run(19, 'wwwww', 'rust'), run(5.7, 'b', 'dark'), run(10.9, 'www', RED)], 2),
        strip((528.1, 482), (557.1, 482.1), [run(3.9, 'w', 'dark'), run(25.1, 'wwwwwww', 'stucco')], 2),
        strip((557.1, 482.1), (556.7, 421.3), [run(14.6, 'wwww', 'stucco', attic='dark'), run(2, '-', 'dark'), run(15.7, 'wwww', 'stucco'), run(5.5, 'b', 'dark'), run(15.7, 'wwww', 'stucco', attic='dark'), run(4, 'w', 'dark')], 2),
        strip((556.7, 421.3), (532.7, 430.6), [run(4, 'b', 'dark'), run(4.2, 'w', 'stucco'), run(18.4, 'wwwww', 'stucco')], 2),
        strip((532.7, 430.6), (522.5, 413.5), [run(19.9, 'wwwww', LIGHT)], 2),
        # The two places where a stair goes down to a door.
        strip((477.4, 498.4), (477.4, 501.8), [run(3.4, '-', RED)], 1),
        strip((572.4, 443.7), (577, 443.7), [run(4.6, '-', GREY, foot=[(1.2, '-'), (1.6, 'S'), (1.8, '-')])], 1), strip((577, 450), (572.4, 450), [run(4.6, '-', GREY)], 1),
        strip((572.4, 450), (572.4, 443.7), [run(6.3, '-', 'wallTaupe')], 1),
    ]
    paths = lambda pts, w: LineString(pts).buffer(w, join_style='round')
    court = Polygon([(469.6, 490), (468.7, 468.9), (498.6, 450), (517, 481.1), (516.7, 501.8), (469.6, 501.8)])
    round_pool = court.buffer(-1.4)
    garden = Polygon([(506, 423.3), (522.5, 413.5), (532.7, 430.6), (548.5, 421.2), (556.7, 421.3), (557.1, 482.1), (528.1, 482), (528.1, 476.6), (533.9, 471.5)])
    walk = [paths([(514.3, 419.4), (516.2, 425.5), (519.5, 430.4), (525.5, 434.2), (533, 437.5), (541.5, 440.8), (547, 446), (549.8, 453), (549.4, 460.5), (546.2, 467), (541, 472), (535, 474.8), (528, 476.6)], 1.15), Point(521.3, 429.8).buffer(3.4)]
    roofs = {0: [('plaza', box(440, 400, 590, 510))], 7: [
        ('deck', court.buffer(0.5)),
        ('bed', round_pool.difference(court.buffer(-3.4)).difference(box(470, 483, 520, 503))),
        ('deck', paths([(478, 466), (482, 470)], 1.4)),
        ('turf', Polygon([(484.6, 475.4), (490, 477.2), (496, 476.6), (500.2, 478.6), (501, 482.4), (485, 482)]).buffer(0.6)),
        ('bed', paths([(484, 474.2), (490, 475.4), (496.5, 474.8), (502.4, 478)], 0.55)),
        ('kerb', box(483.2, 484.3, 504.4, 496.0)), ('pool', box(484, 485.1, 503.6, 495.2)),
        ('mulch', garden), ('bed', garden.buffer(-1).difference(box(519, 446, 552, 470))),
        ('turf', Polygon([(531.5, 441.5), (538, 443.2), (543.6, 447.5), (546.6, 453.5), (546, 460.5), (542.8, 465.8), (538.8, 466.5), (536.4, 461), (535.9, 452), (532.4, 446)]).buffer(0.8)),
        ('turf', Polygon([(534.5, 433.6), (541.5, 431.2), (548, 432.5), (551.4, 437.5), (547.5, 443), (542.8, 438.6), (537, 436.6)]).buffer(0.7)),
        *[('deck', g) for g in walk], ('bed', Point(521.3, 429.8).buffer(1.6)),
        ('deck', box(550.6, 450.8, 555.6, 455.8)), ('deck', affinity.rotate(box(549, 460.6, 553.6, 465), 20)), ('deck', affinity.rotate(box(543, 467.4, 547.2, 471.4), 40)),
        ('deck', Polygon([(556.5, 443), (552.6, 444.2), (549, 448.4), (550.6, 449.8), (553.6, 446.4), (556.5, 445.6)])),
    ]}
    masses = [(podium, 7), (outline, 23), *[(p, 20) for p in sixth],
        ([(449.6, 487.4), (456.6, 487.4), (456.6, 491), (449.6, 491)], 26),
        ([(486.3, 435.1), (491.2, 432.2), (494.6, 438.0), (489.7, 440.9)], 26),
        ([(566.2, 401.034), (571.2, 401.019), (571.2, 404.5), (566.2, 404.5)], 26),
        ([(552.4, 495.2), (557.8, 495.2), (557.8, 501.6), (552.4, 501.6)], 26),
        ([(568, 443.7), (572.4, 443.7), (572.4, 450), (568, 450)], 26),
        ([(572.4, 443.7), (577.6, 443.7), (577.6, 450), (572.4, 450)], 0), ([(469.6, 498.4), (477.4, 498.4), (477.4, 502.6), (469.6, 502.6)], 0)]
    return dict(base=12, storeys=[0, 3, 7, 10, 13, 17, 20, 23], roof=23, masses=masses, strips=strips, roofs=roofs, style=run(1, 'w', 'dark') | dict(bay='w'), outline=Polygon(podium), after=[*front(), *corner()], stairs=STAIRS_DOWN, garage=dict(
        room=Polygon([(452, 489), (452, 462), (506, 428), (524, 416.5), (545, 404), (561, 404), (574, 424), (574, 440), (570.6, 440), (570.6, 451.6), (574, 451.6), (574, 477), (559, 477), (559, 489)]), floors=[0, 3],
        rows=[(495.5, 430.9, 561, 441.3, 0), (479, 449, 561, 459.4, 0), (452, 466.7, 553, 477.1, 0), (452, 484.4, 531, 489.4, 0), (516.8, 418, 545, 423.6, 0), (568.4, 431, 574, 439.6, 1), (568.4, 452, 574, 467.6, 1)],
        ramp=((576, 472.7), (563, 472.7), 7.4, 0, 3), signs=[((577.1, 472.7), 2.98), ((577.1, 429.3), 2.98)]))

def alba():
    outer = box(604.5, 446.4, 692, 588.2)
    cut = [box(623.8, 465.7, 639.3, 510.2), box(657.5, 465.7, 672.8, 510.2), unary_union([box(604, 529.5, 672.8, 554), Polygon([(624.9, 553), (672.8, 553), (672.8, 568), (623.8, 568), (624.9, 563.8)])])]
    seven = outer.difference(unary_union([*cut, box(647.3, 446, 653.9, 450.4), box(688, 485.5, 693, 492.4), box(686.5, 532, 693, 539.5), box(658.8, 584, 665.4, 589), box(604, 511.8, 605.8, 518.4)]))
    podium = unary_union([outer, box(602.2, 477.7, 605, 515.6), box(602.3, 530.1, 605, 563)])
    sixth = [Polygon([(604, 554), (624.9, 554.4), (624.9, 563.8), (623.8, 568), (637.3, 568), (638, 589), (604, 589)]), box(681, 446, 693, 455.7), box(680.7, 578.9, 693, 589)]
    TAN = 'brickTan'
    strips = [
        strip((604.5, 446.4), (604.5, 588.2), [run(4.4, 'gb', 'dark', base=('rr', TAN)), run(4.6, 'nw', 'dark'), run(4, '-', 'brown'), run(2.4, 'n', 'dark'), run(12.1, 'wwww', 'brown', base=('rrrr', TAN)), run(3.4, 'b', 'dark'), run(30.1, 'wwwwwwww', 'cream', attic='grey', base=('rrrrrrrr', TAN), infill=True, awning=True), run(4, 'w', 'grey'), run(5.7, 'n-', TAN), run(2.4, 'n', 'grey'), run(8.4, 'ww', 'cream', base=('rD', TAN), infill=True), run(23.6, 'rrrrrr', TAN, awning=True), run(8.6, 'ww', 'peach', base=('ww', 'peach'), infill=True), run(2.1, 'n', 'dark'), run(4, 'n', TAN), run(3.5, 'b', 'dark'), run(12.5, 'www', 'peach', base=('rrr', TAN), infill=True, awning=True), run(3.1, 'g', 'dark', base=('r', TAN))]),
        strip((604.5, 588.2), (692, 588.2), [run(3.6, 'g', 'dark', base=('r', TAN)), run(12.2, 'www', 'peach', base=('rrr', TAN), infill=True, awning=True), run(5.6, 'bw', 'dark', base=('rD', TAN)), run(23, 'wwwwww', 'peach', attic='dark', base=('rrrrrr', TAN), infill=True, awning=True, foot=[(4.4, 'r'), (4.4, 'r'), (4.4, 'r'), (4.4, 'r'), (0.6, '-'), (4.8, 'G')]), run(5, 'b', 'dark', foot=[(5, 'G')]), run(4, 'n', TAN), run(6.4, 'ww', 'dark', base=('Dr', TAN)), run(15.7, 'wwww', 'peach', base=('llll', TAN), infill=True), run(2.3, 'n', 'dark'), run(8.6, 'wb', 'peach', base=('ll', TAN), foot=[(1.5, '-'), (5.9, 'G'), (1.2, '-')])]),
        strip((692, 588.2), (692, 446.4), [run(21, 'wwwwww', 'rust', base=('llllll', TAN)), run(3.7, 'b', 'dark'), run(15.7, 'wwww', 'rust', base=('llll', TAN), infill=True), run(7.7, 'wb', 'dark', base=('ll', TAN)), run(7, '-n', TAN), run(15.6, 'wwww', 'cream', base=('llll', TAN), infill=True), run(6, 'b', 'dark'), run(15.7, 'wwww', 'cream', attic='grey', base=('llll', TAN), infill=True), run(8.4, 'ww', 'dark', base=('l-', TAN)), run(30, 'wwwwwwww', 'cream', base=('llllllll', TAN), infill=True), run(8.4, 'wwb', 'grey', base=('lll', TAN))]),
        strip((692, 446.4), (604.5, 446.4), [run(7.1, 'wb', 'grey', base=('ll', TAN)), run(30.2, 'wwwwwwww', 'cream', base=('rDllllll', TAN), infill=True), run(6.9, 'ww', 'grey', base=('--', TAN)), run(15.6, 'wwww', 'brown', base=('lrDr', TAN)), run(3.5, 'b', 'dark'), run(17.7, 'nnnnnnnn', 'brown', base=('nnnnnnnn', TAN), foot=[(1.3, '-'), (6.4, 'G'), (1.2, '-'), (4.2, 'l'), (1.4, '-'), (3.2, 'l')]), run(5.2, 'gb', 'dark', base=('rr', TAN))]),
        # The wells, and the court of the pool.
        *[s for x0, x1 in ((623.8, 639.3), (657.5, 672.8)) for s in (
            strip((x0, 510.2), (x0, 465.7), [run(14, 'wwww', 'grey'), run(16.5, 'wwDww', 'cream', infill=True), run(14, 'wwww', 'grey')], 2),
            strip((x1, 465.7), (x1, 510.2), [run(14, 'wwww', 'grey'), run(16.5, 'wwwww', 'cream', infill=True), run(14, 'wwww', 'grey')], 2),
            strip((x0, 465.7), (x1, 465.7), [run(15.4, 'wwww', 'cream', infill=True)], 2),
            strip((x1, 510.2), (x0, 510.2), [run(15.4, 'wwww', 'grey')], 2))],
        strip((604.5, 529.5), (672.8, 529.5), [run(8, 'ww', 'cream', infill=True), run(30, 'wwwDwwww', 'cream', attic='grey', infill=True), run(4, 'b', 'dark'), run(26, 'wwwwwww', 'cream', infill=True)], 2),
        strip((672.8, 529.5), (672.8, 568), [run(8, 'ww', 'dark'), run(26, 'wwwwwww', 'peach', infill=True), run(4.5, 'b', 'dark')], 2),
        strip((672.8, 568), (624, 568), [run(20, 'wwwww', 'peach', attic='dark', infill=True), run(4.5, 'b', 'dark'), run(24, 'wwwwww', 'peach', infill=True)], 2),
        strip((624.9, 568), (624.9, 554.2), [run(13.8, 'wwDw', 'peach')], 2),
        strip((624.9, 554.4), (604.5, 554), [run(20.4, 'wwwww', 'peach')], 2),
    ]
    court = box(604.9, 529.5, 672.8, 568)
    roofs = {8: [
        ('roofPad', unary_union(cut[:2]).buffer(1)), ('bed', unary_union([box(626, 468, 637, 508), box(660, 468, 670.6, 508)])),
        *[('deck', g) for g in (box(630, 466, 633.4, 510), box(663.4, 466, 666.8, 510), box(626, 484, 637, 490), box(660, 484, 670.6, 490))],
        ('deck', court), ('bed', unary_union([box(604.9, 531, 607.4, 552), box(609, 545, 622, 551.6), box(626, 564, 670, 566.6), box(669.6, 533, 671.6, 562)])),
        ('turf', box(612, 534, 624, 542)),
        ('kerb', box(641.7, 540, 662.5, 550.8)), ('pool', box(642.5, 540.8, 661.7, 550)),
    ]}
    masses = [(podium, 8), (seven, 24), *[(p, 21) for p in sixth],
        (box(605.8, 511.8, 608.9, 518.4), 28), (box(604.5, 455.5, 613.6, 459.1), 28), (box(604.5, 565.6, 613.6, 568.4), 25),
        (box(673.4, 446.4, 676.5, 451.3), 28), (box(682.9, 532, 686.5, 539.5), 28), (box(655.7, 578.9, 658.8, 588.2), 28)]
    return dict(base=13, storeys=[0, 4, 8, 11, 14, 18, 21, 24], roof=24, masses=masses, strips=strips, roofs=roofs, style=run(1, 'w', 'grey') | dict(bay='w'), outline=podium, garage=dict(
        room=Polygon([(622, 449), (689, 449), (689, 584), (675, 584), (675, 575), (645, 575), (645, 566), (622, 566)]), floors=[0, 4],
        rows=[(653.5, 459.5, 678, 469.3, 0), (645, 476.8, 678, 487, 0), (629, 494.8, 678, 505, 0), (629, 511.8, 678, 522, 0), (629, 530.4, 644, 540.6, 0), (654, 530.4, 678, 540.6, 0), (629, 547.4, 644, 557.6, 0), (654, 547.4, 678, 557.6, 0), (614.5, 449, 620, 517, 1), (684, 456, 689.6, 528, 1), (684, 541, 689.6, 570, 1)],
        ramp=((649.3, 575), (649.3, 535), 7, 0, 4), signs=[((649.3, 588.3), 3.42), ((623.6, 446.3), 3.42)]))

# ── The streets ──

COLEMAN_S = [(447, 441.5), (457, 436), (480, 423), (505, 408.3), (520, 399.5), (540, 388.5), (560, 378.5), (570, 374), (583, 369), (600, 365), (612, 362), (625, 360), (660, 357.5), (694, 357.5), (699, 361), (703, 367)]
COLEMAN_N = [(449, 403.6), (456, 400.5), (470, 396.7), (490, 385.8), (510, 374.2), (530, 362.6), (548, 354), (560, 349.4), (586.7, 343.3), (606.7, 336.7), (630, 332.5), (660, 331.7), (703, 331.4)]
# Its yellow lines, the one over the other across the lane between them.
YELLOW_N = [(495, 396.2), (506.7, 389.4), (530, 376.2), (553.3, 364.3), (576.7, 354.8), (600, 348.9), (630, 344.4), (652, 343.4)]
YELLOW_S = [(450, 426.6), (470, 414.8), (490, 404.0), (513.3, 391.2), (540, 376.2), (563.3, 364.6), (586.7, 356.4), (613.3, 350.8), (652, 347.4)]
ISLAND = [(651, 345.4), (654, 343.6), (690, 343.7), (695, 345.6), (690, 347.2), (654, 347.2)]
BROKAW_E = [(431, 609), (432.5, 588), (433.2, 584), (432.5, 576), (433.5, 560), (437, 545), (438, 520), (438, 500), (440.5, 470), (441.5, 455), (443.5, 449.5), (447, 441.5)]
BROKAW_W = [(414.2, 609), (415.6, 588), (416.4, 575), (418.6, 545), (422.2, 520), (424, 500), (424.4, 484), (425.4, 470), (425.6, 456)]
CHASTAIN_W = [(570, 374), (577, 384), (583, 395), (586, 403), (587, 411), (587.2, 505)]
CHASTAIN_E = [(589.4, 367.6), (593, 383), (597, 395), (598.5, 405), (599, 420), (599, 429), (601, 432)]

def curve(points, n=6):
    """A line through points, rounded (Catmull-Rom)."""
    p = np.array([points[0], *points, points[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.linspace(0, 1, n, endpoint=False): out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)))
    return [*out, tuple(points[-1])]

def dashes(line, w, on, gap, start=0.0):
    from shapely.ops import substring
    out, d = [], start
    while d < line.length:
        out.append(substring(line, d, min(d + on, line.length)).buffer(w / 2, cap_style='flat'))
        d += on + gap
    return unary_union(out)

def rough(g, most=1.6, seed=0):
    """A shape as nature leaves it: its edge wandering, by so much at most."""
    out = []
    for p in polygons(g):
        ring = LineString(p.exterior.coords)
        n = max(12, int(ring.length / 1.2))
        at = [ring.interpolate(i / n, normalized=True) for i in range(n)]
        way = lambda x, z: (math.sin(x * 0.61 + z * 0.37 + seed) + math.sin(x * 0.23 - z * 0.71 + seed * 2.3) + 0.7 * math.sin(x * 1.31 + z * 1.73 + seed * 5.1)) / 2.7
        out.append(Polygon([(q.x + most * way(q.x, q.y), q.y + most * way(q.y + 40, q.x)) for q in at]).buffer(0))
    return unary_union(out)

def ladder(a, b, wide, bar=0.6, gap=0.6):
    """A crossing's bars, from one kerb to the other."""
    l = math.hypot(b[0] - a[0], b[1] - a[1])
    ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    out, d = [], gap
    while d + bar < l:
        p, q = (a[0] + ux * d, a[1] + uz * d), (a[0] + ux * (d + bar), a[1] + uz * (d + bar))
        nx, nz = -uz * wide / 2, ux * wide / 2
        out.append(Polygon([(p[0] - nx, p[1] - nz), (q[0] - nx, q[1] - nz), (q[0] + nx, q[1] + nz), (p[0] + nx, p[1] + nz)]))
        d += bar + gap
    return unary_union(out)

def arrow(x, z, way, turn=0):
    """A lane's arrow, 3 m long, pointing to `way` (degrees from +x to +z); `turn`: -1 left, 1 right, 0 straight on."""
    shaft = box(-1.9, -0.13, 0.7, 0.13)
    head = Polygon([(0.6, -0.55), (1.9, 0), (0.6, 0.55)])
    if turn: shaft, head = unary_union([box(-1.9, -0.13, 0.9, 0.13), box(0.64, min(0, turn * 0.6), 0.9, max(0, turn * 0.6))]), Polygon([(0.15, turn * 0.55), (1.39, turn * 0.55), (0.77, turn * 1.5)])
    return affinity.translate(affinity.rotate(unary_union([shaft, head]), way, origin=(0, 0)), x, z)

def bay_marks(a, b, n, deep):
    """Along a kerb: the corners between the places to park along it."""
    l = math.hypot(b[0] - a[0], b[1] - a[1])
    ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    nx, nz = -uz * deep, ux * deep
    out = []
    for k in range(n + 1):
        x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
        out += [LineString([(x, z), (x + nx * 0.5, z + nz * 0.5)]).buffer(0.06, cap_style='flat'), LineString([(x - ux * 0.5, z - uz * 0.5), (x + ux * 0.5, z + uz * 0.5)]).buffer(0.06, cap_style='flat')]
    return unary_union(out)

def streets():
    south, north = curve(COLEMAN_S), curve(COLEMAN_N)
    coleman = Polygon([*south, *north[::-1], (444.5, 407), (444, 401), (444.6, 394), (433.8, 392), (433.4, 405), (430.6, 415), (424, 421.5), (418, 425), (418, 463), (425.6, 456), (441.5, 455), (443.5, 449.5)]).buffer(0)
    brokaw = Polygon([*BROKAW_E, *BROKAW_W[::-1]]).buffer(0)
    chastain = Polygon([*curve(CHASTAIN_W), (587.2, 512), (587.5, 526), (587.5, 565), (587, 573), (584, 579.5), (579, 581), (586, 589), (592, 587), (591, 583), (594.5, 577), (594.5, 447), (595.5, 443), (598.5, 439.5), *curve(CHASTAIN_E)[::-1]]).buffer(0)
    corcoran = Polygon([(592, 432), (703, 432), (703, 439.5), (592, 439.5)])
    rickabaugh = unary_union([box(436, 511.7, 590, 519.5), Polygon([(584, 512.5), (589, 507), (589, 524), (584, 518.7)])])
    wondo = Polygon([(431, 576.5), (563, 576.5), (571, 578), (579, 581), (585, 582), (592, 584), (592, 587), (597, 591), (606, 596), (620, 597.5), (703, 597.5), (703, 605), (615, 605), (603, 603.5), (592, 600), (582, 595), (576, 590), (568, 585.5), (560, 584), (431, 584)]).buffer(0)
    return dict(road=unary_union([coleman, brokaw]).buffer(1).buffer(-1), street=unary_union([chastain, rickabaugh, corcoran]).buffer(1.6).buffer(-1.6), lane=wondo)

# Where cars cross the walks to their garages, and lorries to where they are unloaded.
DRIVES = [box(576, 468.9, 588, 476.7), box(576, 425.4, 588, 433.2), box(576, 413.6, 588, 419.8), box(620.2, 438.6, 626.8, 447.4), box(643.6, 587.2, 654.2, 598.6), box(684.6, 587.2, 691.4, 598.6)]

BAYS = [((476, 511.7), (506, 511.7), 5, 2.3, -1), ((521, 511.7), (578, 511.7), 9, 2.3, -1), ((448, 519.5), (506, 519.5), 9, 2.6, 1), ((446, 584), (463, 584), 3, 2.6, 1), ((487, 584), (546, 584), 9, 2.6, 1)]

def region():
    north = curve(COLEMAN_N)
    outer = LineString(north).parallel_offset(2.8, 'right')
    top = [p for p in outer.coords]
    if top[0][0] > top[-1][0]: top = top[::-1]
    return Polygon([(702, 608), (414, 608), (415.4, 575), (417.6, 545), (421, 520), (423, 500), (423.4, 484), (424.4, 470), (424, 460), (420, 463), (420, 424), (426.5, 418.5), (432, 411), (433, 398), (444.6, 398), (447, 401), *top, (702, 329)]).buffer(0)

# What grows before the front of the first building, between the ways to its doors.
FRONT_BEDS = [box(a, 502.4, b, 505.2) for a, b in ((450.5, 468.8), (473.6, 475.8), (478.2, 482.4), (485, 496.2), (498.9, 507), (518, 528.2), (531.2, 537.8))]

def ground():
    """What lies where, each over those before it; and what is painted on it."""
    R = region()
    S = streets()
    walk = lambda pts, w=1.5: LineString(pts).buffer(w)
    lot = Polygon([(599.6, 374), (603, 371), (625, 367), (660, 365), (692, 365), (696, 368), (696.4, 430.3), (603.6, 430.6), (603, 412), (601.6, 398)])
    layers = [('walk', R)]
    # The lot no one has built on.
    wild = lambda name, g, most=2.0, seed=0: (name, rough(g, most, seed).intersection(lot))
    oval = lambda x, z, r, w=1.0, h=1.0, turn=0: affinity.rotate(affinity.scale(Point(x, z).buffer(r), w, h), turn)
    layers += [('dry', lot), wild('dirt', Polygon([(604, 380), (640, 372), (692, 370), (693, 410), (670, 418), (640, 412), (606, 414)]), 3),
        wild('dust', Polygon([(622, 392), (650, 380), (690, 376), (690, 392), (668, 404), (640, 402), (624, 404)]), 3, 2), wild('dust', oval(676, 402, 9, 1.4, 0.7), 2, 5),
        *[wild('scrub', oval(*o), 2.4, i) for i, o in enumerate(((616, 377, 6, 1.6, 0.7, 20), (623, 386, 5, 1.1, 0.8), (610, 396, 4, 1, 1.6), (680, 424, 5, 2.4, 0.8), (652, 425, 4, 3, 0.6), (690, 381, 3, 0.8, 2.4), (634, 371, 3, 3, 0.7)))],
        *[wild('dry', oval(*o), 1.6, i + 9) for i, o in enumerate(((632, 394, 4, 1.6, 0.6), (660, 409, 4, 2, 0.5), (606, 406, 3, 1, 1.4)))],
        wild('mulch', oval(677.6, 383, 4, 0.8, 1.9, -10), 0.6)]
    # Round the first building: beds along its walls and before the avenue, its plaza.
    beds = [[(535.4, 396.8), (545.9, 390.8), (554.4, 386.8), (568.2, 381.1), (570, 381.5), (573, 384.6), (576.8, 391.4), (564.5, 396.1), (553, 396.7)], [(532.3, 398.7), (518.4, 406.6), (521.8, 412.1), (540.4, 401.1), (555, 401.1), (555, 398.8)], [(516.6, 407.6), (493, 421.5), (494, 423.2), (487.4, 426.9), (489.6, 430.4), (506.9, 420.4), (508, 422.1), (520.8, 414.5)], [(485.2, 426.1), (456.6, 442.9), (459.1, 447.2), (456.7, 448.7), (458.1, 451), (457.3, 452.2), (487.3, 434.5), (486.3, 432.7), (488.4, 431.4)], [(455.2, 452.1), (455.8, 453.1), (451.5, 455.6), (451.5, 460.8), (449.6, 460.8), (449.6, 487.6), (442.8, 487.4), (444.6, 457.9), (450.1, 457.7), (450, 455.1)], [(443.5, 507.7), (477.4, 507.5), (477.5, 508.6), (474.9, 511.1), (443.1, 511.1), (442.7, 508.5)], [(504.9, 507.5), (512.5, 507.4), (512.3, 511.1), (507.3, 511.1), (504.9, 508.7)], [(516, 507.5), (525.7, 507.3), (523.8, 508.6), (520.4, 511.1), (516.1, 511.1)]]
    layers += [('bed', Polygon(b)) for b in beds]
    layers += [('lawn', Polygon([(540, 395.6), (556, 387.6), (567.6, 383), (570.4, 383.4), (574.6, 390.6), (564, 394.8), (553, 395.4)]))]
    layers += [('bed', LineString([(515, 404.8), (559, 380.6)]).buffer(0.7, cap_style='flat')), ('bed', LineString([(455, 439.6), (478, 426.6)]).buffer(0.7, cap_style='flat'))]
    layers += [('plaza', unary_union([box(577.2, 474, 586.6, 505), box(560, 502, 586, 505.4)])), ('plaza', box(577, 404, 581, 470).intersection(R))]
    layers += [('plaza', box(570.5, 396.5, 582, 425))]
    # What grows before its front, and the ways through to its doors.
    layers += [('bed', b) for b in FRONT_BEDS]
    layers += [('plaza', box(538.4, 501, 546.6, 511))] + [('mulch', box(x - 0.8, 505, x + 0.8, 506.6)) for x in (529.4, 536.4, 548.6, 557.2, 565.8, 574.4)]
    layers += [('bed', box(577.6, a, 580.4, b)) for a, b in ((429.6, 437), (439.4, 447), (450.4, 458), (460.4, 468.6), (417, 424.6))]
    layers += [('bed', box(583.6, a, 586.4, b)) for a, b in ((434, 440), (447, 453), (456, 462), (478, 484), (492, 498))]
    layers += [('bay', unary_union(DRIVES))]
    # Round the second.
    layers += [('bed', box(595.4, a, 598, b)) for a, b in ((450, 458), (464, 474), (481, 492), (498, 504), (530, 540), (546, 556), (562, 572))]
    layers += [('bed', box(a, 588.6, b, 590.4)) for a, b in ((612, 624), (630, 648), (668, 690))] + [('bed', box(692.6, a, 696.6, b)) for a, b in ((448, 484), (494, 531), (541, 586))] + [('bed', box(a, 441, b, 445.4)) for a, b in ((607, 644), (656, 690))]
    layers += [('bed', Polygon([(604, 592.6), (612, 593.4), (622, 594.6), (690, 594.6), (690, 596), (620, 596), (606, 594.4)]))]
    layers += [('bay', unary_union(DRIVES))]
    # The park: a lawn in the middle, beds round it, where children play, and the paths.
    park = Polygon([(443, 526), (580.4, 526), (580.6, 555), (579.6, 570), (573, 571), (443, 570.4)])
    lawn = Polygon(curve([(464, 556), (471, 551.5), (479, 547.6), (487, 546.4), (496, 548.6), (507, 552), (517, 551.4), (526, 550), (536, 554), (545, 559.6), (550, 565), (546, 567.6), (500, 568.2), (467, 567.6), (462.6, 562), (464, 556)]))
    lawn_e = Polygon(curve([(524, 530), (540, 528.8), (560, 529), (574, 531), (577, 540), (576, 552), (568, 555.6), (556, 552), (545, 546), (534, 541), (526, 537), (524, 530)]))
    play = Polygon(curve([(462, 530), (476, 528.6), (494, 528.6), (509, 529.6), (513.6, 535), (511.6, 541), (504, 543.4), (494, 540.4), (482, 539.8), (470, 542), (462, 543), (460.6, 536), (462, 530)]))
    layers += [('bed', park), ('lawn', lawn), ('turf', lawn_e), ('play', play), ('dirt', box(443.6, 550, 455.4, 570)), ('play', box(444.4, 535.6, 455.4, 547))]
    layers += [('walk', g) for g in (walk([(438.1, 524.6), (582.2, 523.9)], 1.7), walk([(582.2, 523.8), (582.4, 540), (582, 570.8), (579, 577)], 1.7), walk([(433.7, 572.6), (552, 572.3), (566, 572.2), (575, 573.6), (582, 577)], 1.7), walk([(457.2, 524.6), (457.2, 572)], 1.3),
        walk(curve([(457.2, 549), (470.3, 545.4), (477.2, 543.6), (485.7, 543.1), (492.5, 543.8), (503, 547.1), (509.9, 548.5), (515.3, 547.9), (521.4, 545.9)]), 1.3),
        walk(curve([(514.1, 524.2), (514.4, 532), (516.4, 539), (521.4, 545.9), (530, 549.4), (541, 553.4), (549, 559), (553.6, 566), (555.4, 572)]), 1.4), walk([(438, 531), (449.5, 533.6), (457.2, 533.7)], 1), Point(521.4, 545.6).buffer(4.2))]
    layers += [('plaza', Point(521.4, 545.6).buffer(2.6))]
    # The far side of the last street, and the avenue's.
    layers += [('dry', box(436, 588.8, 582, 610)), *[('dirt', rough(affinity.scale(Point(x, 606).buffer(5), w, 0.8), 2, x)) for x, w in ((452, 1.6), (480, 1), (512, 2), (548, 1.3), (574, 1.2))], ('walk', walk([(432.4, 588.2), (559.8, 588.2), (570.7, 590), (582.9, 597.1), (599.1, 605.4), (619.1, 607.4), (702, 607.4)], 1.5))]
    islands = [Polygon([(445.9, 397), (445.1, 405.8), (444.7, 410.7), (447.6, 408.3), (454.7, 402.5), (451.4, 400.5)])]
    asphalt = unary_union(list(S.values()))
    bays = []
    for a, b, n, deep, way in BAYS:
        z = (a[1], a[1] + deep * way)
        bays.append(Polygon([(a[0] - 2, a[1]), (a[0], z[1]), (b[0], z[1]), (b[0] + 2, b[1])]))
    paved = unary_union([asphalt, *bays])
    isle = Polygon(curve([*ISLAND, ISLAND[0]]))
    kerb = lambda g: g.boundary.buffer(0.17).difference(unary_union(DRIVES).buffer(-0.1))
    layers += [('bay', b) for b in bays] + [('road', S['road']), ('street', S['street'].difference(S['road'])), ('lane', S['lane'].difference(S['road']).difference(S['street'].buffer(0.01)))]
    layers += [('crossing', box(587, 431.6, 599, 439.4)), ('crossing', box(587.4, 511.6, 594.6, 519.6)), ('bay', Polygon([(481, 422.5), (505, 408.4), (506.6, 411.0), (482.6, 425.1)]).intersection(asphalt))]
    layers += [('walk', g) for g in islands] + [('dirt', isle)]
    layers += [('gutter', paved.boundary.buffer(0.42).intersection(asphalt)), ('kerb', unary_union([kerb(paved), *[kerb(g) for g in (*islands, isle)]]))]
    # What the roads cut off at the edge has no kerb.
    edge = R.boundary.buffer(0.6)
    layers = [(n, g.difference(edge) if n in ('kerb', 'gutter') else g) for n, g in layers]

    white, yellow, green, red = [], [], [], []
    line = lambda pts, w=0.13: LineString(pts).buffer(w / 2, cap_style='flat')
    north, south = LineString(curve(YELLOW_N)), LineString(curve(YELLOW_S))
    # The two-way lane between: a solid line outside, a broken one inside.
    from shapely.ops import substring
    both = substring(south, 62, south.length)
    yellow += [north.buffer(0.07, cap_style='flat'), both.buffer(0.07, cap_style='flat'), dashes(LineString(north.parallel_offset(0.32, 'left')), 0.13, 3, 6), dashes(LineString(both.parallel_offset(0.32, 'right')), 0.13, 3, 6)]
    turning = substring(south, 0, 62)
    yellow += [turning.buffer(0.07, cap_style='flat'), LineString(turning.parallel_offset(0.32, 'right')).buffer(0.07, cap_style='flat')]
    left = LineString([(450.2, 421.6), (470, 410.4), (495, 396.2)])
    white += [left.buffer(0.07, cap_style='flat')]
    full_n = LineString([*left.coords[:-1], *north.coords])
    for k in (1, 2): white.append(dashes(LineString(full_n.parallel_offset(3.2 * k, 'right')), 0.13, 3, 6, k * 1.5))
    white.append(LineString(full_n.parallel_offset(9.1, 'right')).buffer(0.06, cap_style='flat'))
    long_s = LineString([*south.coords, (694, 347.2)])
    for k in (1, 2): white.append(dashes(LineString(long_s.parallel_offset(3.3 * k, 'left')), 0.13, 3, 6, k * 1.5))
    bike = LineString(long_s.parallel_offset(9.7, 'left'))
    white.append(bike.buffer(0.07, cap_style='flat'))
    green += [dashes(LineString([(642, 356.6), (694, 356)]), 1.3, 1.4, 2.6), Polygon([(447.6, 439.4), (454, 435.9), (454.8, 437.2), (448.4, 440.8)])]
    # At the crossing: where one stops, and where one walks.
    white += [line([(450.7, 408.2), (449.3, 426.4)], 0.35)]
    for a, b in (((444.6, 443.6), (447.4, 409.4)), ((426.6, 456.4), (440.8, 450.6)), ((427.2, 418.8), (444.2, 406.6)), ((423.4, 455.6), (426.6, 420.4))):
        l = LineString([a, b])
        white += [LineString(l.parallel_offset(1.4, s)).buffer(0.15, cap_style='flat') for s in ('left', 'right')]
    white += [line([(440.4, 459.4), (431.8, 463)], 0.35)]
    for (x, z), t in (((459, 419), -1), ((470, 412.6), -1), ((484, 404.8), -1)): white.append(arrow(x, z, 149, t))
    # The cross street: two yellow lines, and a lane for bicycles at each side.
    mid = LineString([(434.4, 463), (433.4, 480), (431.7, 500), (430.3, 516), (427.6, 548), (425.4, 572)])
    yellow += [LineString(mid.parallel_offset(o, 'left')).buffer(0.065, cap_style='flat') for o in (0.18, -0.18)] + [line([(423.8, 591), (423, 608)]), line([(424.2, 591), (423.4, 608)])]
    for o in (4.9, 6.4): white.append(LineString(mid.parallel_offset(o, 'left')).buffer(0.06, cap_style='flat'))
    for o in (3.1, 5.0): white.append(LineString(mid.parallel_offset(o, 'right')).buffer(0.06, cap_style='flat'))
    white += [arrow(436.6, 482, -86, -1), arrow(435.4, 497, -86, -1), arrow(431.2, 556, 94), arrow(422.6, 556, 94, 1)]
    for a, b in (((433.6, 575.4), (433.2, 584.8)), ((417, 575.4), (432, 575.6)), ((416.4, 588.2), (432, 588.4)), ((417.4, 575), (416.4, 588))):
        l = LineString([a, b])
        white += [LineString(l.parallel_offset(1.4, s)).buffer(0.15, cap_style='flat') for s in ('left', 'right')]
    # The quiet streets.
    for a, b in (((591.4, 372.4), (583.4, 374.2)), ((594.3, 444), (590.8, 444)), ((587.4, 505), (590.8, 505)), ((591.1, 526.5), (594.4, 526.6)), ((580.2, 515.8), (580.1, 519.3)), ((440.4, 515.6), (440.6, 512)), ((437.4, 577), (437.2, 580.2)), ((571.6, 586.6), (572.6, 582.4))): white.append(line([a, b], 0.35))
    white += [ladder((514.2, 509.8), (514.2, 519.4), 2.6), ladder((581.8, 511.8), (581.8, 519.4), 2.6)]
    for a, b, n, deep, way in BAYS: white.append(bay_marks((a if way > 0 else b), (b if way > 0 else a), n, deep))
    red += [paved.boundary.buffer(0.17).intersection(g) for g in (box(507, 508, 520, 512), box(579, 370, 590, 392), box(584, 504, 588, 512), Polygon([(448, 440), (470, 427), (471, 429), (449, 443)]), box(589, 575, 612, 600), box(594, 440, 604, 450))]
    pads = [box(445.2, 444.6, 446.6, 446), box(441.6, 450.4, 443, 451.8), box(513.2, 507.4, 515.2, 508.6), box(513.2, 520.6, 515.2, 521.8), box(581, 509, 582.8, 510.4), box(581, 520.6, 582.8, 522), box(585, 505.6, 586.4, 507.4), box(595.4, 505.6, 596.8, 507.4), box(585, 523.2, 586.4, 525), box(595.4, 523.2, 596.8, 525), box(599.2, 429.4, 601, 430.8), box(599.2, 440.4, 601, 441.8), box(566.6, 377, 568.4, 378.6)]
    paint = [('white', unary_union(white)), ('yellow', unary_union(yellow)), ('green', unary_union(green)), ('redKerb', unary_union(red)), ('pads', unary_union(pads))]
    return R, S, layers, paint, isle

# ── What grows and stands there ──

def rows():
    """Trees in rows: from where to where, how far apart, how tall, how wide, and of what kind."""
    return [
        ((557, 381.6), (516, 404.2), 7.4, 7, 2.2, 1), ((510, 413.8), (490, 425.4), 7.6, 6, 2, 1), ((484, 430), (458, 445.4), 7.6, 6, 2, 1), ((477, 427.2), (456, 439), 7.6, 7, 2.2, 1),
        ((446, 460), (446, 486), 8, 6.5, 2, 1), ((447, 509.4), (475, 509.4), 7, 5.5, 1.7, 1), ((509, 509.3), (520, 509.3), 9, 5.5, 1.7, 1), ((529.4, 505.8), (536.4, 505.8), 7, 5, 1.6, 1), ((548.6, 505.8), (574.4, 505.8), 8.6, 5, 1.6, 1),
        ((579, 419), (579, 467), 5.2, 5.5, 1.6, 1), ((585, 436), (585, 498), 7.4, 6, 1.9, 1), ((580.6, 477), (580.6, 500), 5.6, 5, 1.6, 1),
        ((596.7, 452), (596.7, 572), 9.4, 6, 1.9, 1), ((612, 443), (688, 443), 9.6, 6, 1.9, 1), ((694.6, 450), (694.6, 584), 8.8, 6, 2, 1), ((614, 594), (688, 595.2), 9.6, 5.5, 1.7, 1),
        ((444, 521.9), (506, 521.9), 8.2, 0, 0, 1), ((462, 526.8), (510, 526.8), 7.4, 5.5, 1.8, 1), ((520, 527), (578, 527), 7.8, 5.5, 1.8, 1), ((579.4, 531), (579.4, 569), 7.6, 5.5, 1.8, 1), ((462, 569.6), (572, 569.6), 7.8, 6, 2, 1), ((443.4, 528), (443.4, 568), 8, 5.5, 1.8, 1),
        ((459.4, 552), (459.4, 566), 6.6, 5, 1.7, 1), ((524, 552.6), (550, 566), 7, 5, 1.7, 1), ((440, 590.8), (560, 590.8), 9.4, 5, 1.6, 1),
    ]
PALMS = [(476, 482), (481, 498.4), (490, 498.4), (499, 498.4), (507, 495), (507, 486), (479, 490), (511, 478), (620, 543.6), (628, 541), (634, 552), (666, 541), (667, 551)]
COURT_TREES = [(511, 424.4, 5), (516.6, 419.6, 4), (522, 438.6, 5), (527, 443, 4), (530.4, 451, 5), (532.6, 459, 4), (534.4, 466, 5), (553.6, 426, 5), (546, 426.4, 4), (538, 430, 4), (553.8, 434.6, 5), (554, 470, 5), (548, 476.6, 5), (540, 478.4, 4), (533, 479, 4), (521.3, 429.8, 4), (472, 472, 4), (478, 467.6, 4), (486, 462, 4), (494, 457, 4), (502, 462.6, 4), (508, 473, 4), (628, 474, 5), (635.4, 480, 4), (628, 496, 4), (635.6, 503, 5), (661.4, 474, 4), (669, 481, 5), (661.4, 497, 5), (669, 503, 4), (606.2, 534, 4), (606.2, 541, 4), (606.2, 548, 4), (613, 548.6, 4), (619, 548.6, 4), (670.6, 536, 4), (670.6, 556, 4), (640, 565.2, 4), (655, 565.2, 4)]
CARS = [((476, 510.5), (506, 510.5), 5, 90), ((521, 510.5), (578, 510.5), 9, 90), ((448, 520.8), (506, 520.8), 9, 90), ((446, 585.3), (463, 585.3), 3, 90), ((487, 585.3), (546, 585.3), 9, 90), ((612, 433.4), (690, 433.4), 12, 90), ((593.2, 455), (593.2, 498), 7, 0), ((593.2, 536), (593.2, 572), 6, 0)]
# Where in the row of chances the cars begin.
CARS_FROM = 7111
# On the roofs, the rows of what cools the rooms under them: from where to where.
UNITS = {23: [(543.3, 412.5, 561.7, 412.5), (472.5, 453.3, 489.2, 447.5), (502.5, 444.2, 505, 451.7), (510.8, 461.7, 515, 465.8), (516.7, 470, 520, 475.8), (560.4, 425, 560.8, 430.8), (560.8, 435, 560.8, 451.7), (563.3, 462.5, 566, 462.5), (562.5, 470.8, 562.5, 484.2), (565.8, 484.2, 565.8, 490), (524.2, 493.3, 538.3, 493.3), (522.5, 486.7, 522.5, 491.7), (460.8, 478.3, 462, 486), (462, 464, 462, 474), (543, 407, 560, 407)],
    24: [(640, 579.2, 653, 579.2), (672.5, 570, 672.5, 576), (678.3, 516.7, 678.3, 530), (678.3, 541, 678.3, 576), (615, 462, 615, 505), (648.4, 468, 648.4, 508), (680, 460, 680, 500), (612, 520.4, 660, 520.4), (616, 456.6, 640, 456.6), (656, 456.6, 670, 456.6)], 21: [(608, 578, 630, 578), (610, 560, 620, 560)]}

def furniture(fine, bases):
    """What stands about: a list of boxes (weat_fine.Fine.box)."""
    b12, b13 = bases
    put = fine.box
    for top, rows_ in UNITS.items():
        base = b12 if top == 23 else b13
        for x0, z0, x1, z1 in rows_:
            l = math.hypot(x1 - x0, z1 - z0)
            n = max(1, round(l / 1.35))
            for i in range(n + 1):
                x, z = x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n
                y = base + top
                put(x, z, y, 0.85, 0.85, 0.95, 'unit', math.atan2(z1 - z0, x1 - x0))
                put(x, z, y + 0.95, 0.55, 0.55, 0.06, 'fan', math.atan2(z1 - z0, x1 - x0), (math.floor(x), y - 1, math.floor(z)))
    for x, z, w, d, h in ((490, 443, 4.4, 3, 1.6), (463, 458, 3, 3.6, 1.2), (546, 495, 5, 2.4, 1.5), (571, 470, 2.4, 4, 1.4), (571, 415, 3, 3, 1.2)): put(x, z, b12 + (23), w, d, h, 'metal')
    for x, z, w, d, h in ((648, 517, 5.4, 5, 2.2), (684, 470, 3, 4, 1.4), (684, 560, 3, 4, 1.4), (616, 483, 3, 3, 1.4), (650, 574, 4, 3, 1.4)): put(x, z, b13 + 24, w, d, h, 'metal')
    # The decks: loungers by the pools, parasols, planters, and roofs of slats to sit under.
    for base, y, z, xs in ((b12, 7, 497.4, np.arange(486, 503, 1.5)), (b12, 7, 483.2, np.arange(486, 503, 1.5)), (b13, 8, 552.4, np.arange(643, 661, 1.5)), (b13, 8, 538.6, np.arange(643, 661, 1.5))):
        for x in xs: put(x, z, base + y + 0.1, 0.62, 1.7, 0.22, 'canvas')
    for base, y, x, z in ((b12, 7, 481.4, 486.6), (b12, 7, 481.4, 493), (b12, 7, 506, 490), (b13, 8, 639.6, 543), (b13, 8, 639.6, 549), (b13, 8, 665, 546)):
        put(x, z, base + y, 0.08, 0.08, 2.2, 'metal'); put(x, z, base + y + 2.2, 2.3, 2.3, 0.14, 'canvas', 0.4, (math.floor(x), base + y - 1, math.floor(z)))
    for base, y, x, z, w, d in ((b12, 7, 474.6, 494, 3.6, 5), (b12, 7, 553, 453.2, 4, 4), (b12, 7, 488, 470.6, 5, 3.4), (b13, 8, 616, 537.6, 5, 4), (b13, 8, 630, 560, 4, 5)):
        for i in (-1, 1):
            for k in (-1, 1): put(x + i * w * 0.45, z + k * d * 0.45, base + y, 0.16, 0.16, 2.6, 'bronze')
        for i in range(int(w / 0.5) + 1): put(x - w / 2 + i * 0.5, z, base + y + 2.6, 0.2, d + 0.5, 0.14, 'timber', 0, (math.floor(x), base + y - 1, math.floor(z)))

def garage(fine, cells, model, rng, tools):
    """Where the cars of a building stand: its storeys' floors with their marked places, cars in some, and the way up."""
    g, base, cell, nd = model['garage'], model['base'], tools['cell'], tools['nd']
    floor_cell = fine.tones.cells['bay']
    solid = lambda v: v and (v & 63) != cell('lamp') & 63
    (ax, az), (bx, bz), wide, low, high = g['ramp']
    long = math.hypot(bx - ax, bz - az)
    ux, uz = (bx - ax) / long, (bz - az) / long
    slope = affinity.rotate(box(ax, az - wide / 2, ax + long, az + wide / 2), math.degrees(math.atan2(uz, ux)), origin=(ax, az))
    n = 0
    s, a = coverage(slope)
    on_slope = {(int(x) + s[0].start, int(z) + s[1].start) for x, z in np.argwhere(a >= 0.5)}
    for x, z in on_slope:
        d = ((x + 0.5 - ax) * ux + (z + 0.5 - az) * uz) / long
        up = min(2 * (high - low), math.ceil(d * 2 * (high - low)))
        c = cells[x, z]
        c[base + low:base + high + 2] = 0
        c[base + low:base + low + up // 2] = floor_cell
        if up % 2: c[base + low + up // 2] = floor_cell | 1 << 6
    for storey, f in enumerate(g['floors']):
        s, a = coverage(g['room'])
        y = base + f
        mine = {}
        for x, z in np.argwhere(a >= 0.5):
            x, z = int(x) + s[0].start, int(z) + s[1].start
            if (x, z) not in on_slope and cells[x, z, y - 1] == tools['floor'] and not cells[x, z, y]: mine[(x, z)] = 2 * y
        lines = []
        for x0, z0, x1, z1, across in g['rows']:
            row = box(x0, z0, x1, z1)
            l, deep = (z1 - z0, x1 - x0) if across else (x1 - x0, z1 - z0)
            both = deep > 8
            k = round(l / 2.65)
            for i in range(k + 1):
                d = l * i / k
                lines.append(box(x0, z0 + d - 0.05, x1, z0 + d + 0.05) if across else box(x0 + d - 0.05, z0, x0 + d + 0.05, z1))
                if i % 3 == 1 and both:
                    x, z = (math.floor((x0 + x1) / 2), math.floor(z0 + d)) if across else (math.floor(x0 + d), math.floor((z0 + z1) / 2))
                    if (x, z) in mine:
                        h = 0
                        while not cells[x, z, y + h] and h < 6: h += 1
                        cells[x, z, y:y + h] = cell('concrete', 0, 'pillar')
            if both: lines.append(box(x0, (z0 + z1) / 2 - 0.05, x1, (z0 + z1) / 2 + 0.05) if not across else box((x0 + x1) / 2 - 0.05, z0, (x0 + x1) / 2 + 0.05, z1))
            for i in range(k):
                for side in ((0.26, 0.74) if both else (0.5,)):
                    if rng.random() > 0.4: continue
                    d, e = l * (i + 0.5) / k, deep * side
                    x, z = (x0 + e, z0 + d) if across else (x0 + d, z0 + e)
                    if affinity.scale(slope, 1.3, 1.3).contains(Point(x, z)): continue
                    n += park(cells, x, z, math.radians((90 if across else 0) + (180 if rng.random() < 0.4 else 0)), int(rng.choice(8, p=[0.24, 0.17, 0.14, 0.14, 0.12, 0.05, 0.06, 0.08])) | (8 if rng.random() < 0.48 else 0), tools, y)
        floor = unary_union([shapely_box(x, z) for x, z in mine])
        fine.lay(floor, [('bay', floor)], mine, [('white', unary_union(lines))])
        for x, z in mine: cells[x, z, y - 1] = floor_cell
    return n

LETTERS = {' ': '00 00 00 00 00', 'S': '0111 1000 0110 0001 1110', 'T': '111 010 010 010 010', 'C': '0111 1000 1000 1000 0111', 'L': '100 100 100 100 111', 'P': '1110 1001 1110 1000 1000', 'A': '0110 1001 1111 1001 1001', 'R': '1110 1001 1110 1010 1001', 'K': '1001 1010 1100 1010 1001', 'I': '1 1 1 1 1', 'N': '1001 1101 1011 1001 1001', 'G': '0111 1000 1011 1001 0111'}

def sign(fine, text, x, z, y, model, dot=0.12):
    """Letters that stand out over a way in, as they are read by who comes to it."""
    ring = model['outline'].exterior
    d = ring.project(Point(x, z))
    p, q = ring.interpolate(d - 0.5), ring.interpolate(d + 0.5)
    ux, uz = q.x - p.x, q.y - p.y
    # (From the left to the right of who sees it from outside.)
    if model['outline'].contains(Point(x + -uz * 0.6, z + ux * 0.6)): ux, uz = -ux, -uz
    nx, nz = -uz, ux
    wide = sum(len(LETTERS[c].split()[0]) + 1 for c in text) - 1
    at = -wide / 2
    inner = (math.floor(x - nx * 0.6), math.floor(y) + 1, math.floor(z - nz * 0.6))
    for c in text:
        lines = LETTERS[c].split()
        for i, line in enumerate(lines):
            k = 0
            while k < len(line):
                if line[k] == '0': k += 1; continue
                e = k
                while e < len(line) and line[e] == '1': e += 1
                u = (at + (k + e) / 2) * dot
                fine.box(x + ux * u + nx * 0.14, z + uz * u + nz * 0.14, y + (4 - i) * dot, (e - k) * dot, 0.1, dot, 'white', math.atan2(uz, ux), inner)
                k = e
        at += len(lines[0]) + 1

def street_things(fine, level):
    """Benches, bins, signals, and what stands in the park."""
    put = lambda x, z, y, *a, **k: fine.box(x, z, level(x, z) + y, *a, **{'under': (math.floor(x), math.ceil(level(x, z)) - 1, math.floor(z)), **k})
    def bench(x, z, turn=0.0):
        put(x, z, 0.36, 1.8, 0.5, 0.09, 'timber', turn)
        put(x, z, 0, 1.5, 0.3, 0.36, 'frame', turn)
    for x, z, t in ((578.4, 480.6, 1.57), (578.4, 485.4, 1.57), (578.4, 490.2, 1.57), (563, 504.4, 0), (571, 504.4, 0), (597, 559.6, 1.57), (597, 509, 1.57), (517.4, 546, 1.57), (525.4, 546, 1.57), (521.4, 541.8, 0), (470, 543.8, -0.3), (500, 544.6, 0.3), (532, 548, 0.5), (544, 554, 0.6), (470, 525.6, 0), (490, 525.6, 0), (540, 525.4, 0), (560, 525.4, 0)): bench(x, z, t)
    # The signals over the crossing.
    for x, z, way, l in ((445.6, 446.6, -2.45, 11), (447, 406.4, 2.25, 9), (426.6, 417.4, 0.55, 11), (424.4, 458.6, -0.9, 11), (434.6, 587, 3.1, 7), (434.4, 574.2, -3.1, 7)):
        put(x, z, 0, 0.26, 0.26, 6.2, 'metal')
        put(x + math.cos(way) * l / 2, z + math.sin(way) * l / 2, 6, l, 0.16, 0.16, 'metal', way, under=(math.floor(x), math.ceil(level(x, z)) - 1, math.floor(z)))
        for d in (0.55, 0.95): put(x + math.cos(way) * l * d, z + math.sin(way) * l * d, 5.3, 0.34, 0.34, 0.95, 'frame', way, under=(math.floor(x), math.ceil(level(x, z)) - 1, math.floor(z)))
    # The tower the children climb, its slide, and logs to step along.
    for k in range(9):
        a = k / 9 * math.tau
        put(487 + math.cos(a) * 2.2, 534.6 + math.sin(a) * 2.2, 0, 1.45, 0.22, 4.2 + 1.7 * math.sin(a * 0.5), 'timber', a + math.pi / 2)
    put(493, 535.4, 0.5, 5.4, 0.7, 0.18, 'metal', 0.1)
    for x, z, h in ((468, 533, 1.1), (470, 534.6, 1.6), (472.2, 533.2, 0.8), (474, 535.4, 1.3), (476.4, 533.8, 1), (500, 532, 0.7), (502, 534, 1), (504.4, 532.6, 0.6)): put(x, z, 0, 0.36, 0.36, h, 'timber', x)
    for x, z, w, t in ((466, 539, 7, 0.1), (501, 538.6, 6, 0.4), (478, 531, 5, -0.2)): put(x, z, 0, w, 0.55, 0.5, 'planter', t)

# ── All of it ──

def make(fine, cells, lines, meta, level, tools, town):
    """Makes the block anew in the land's cells, over what the `town` round it has there: its edge goes on into the rest."""
    nd, cell = tools['nd'], tools['cell']
    rng = np.random.default_rng(11)
    tones = fine.tones
    R, S, layers, paint, isle = ground()
    models = [orlo(), alba()]
    s, c = coverage(R)
    mine = np.zeros((SIZE_, SIZE_), bool)
    mine[s] = c >= 0.5
    # How high the ground is: as it was, without its small steps, and level round each building.
    old = level.copy()
    soft = nd.gaussian_filter(old, 5)
    weight = np.zeros_like(soft)
    target = np.zeros_like(soft)
    for m in models:
        q, a = coverage(m['outline'])
        far = np.zeros((SIZE_, SIZE_), bool)
        far[q] = a > 0
        d = nd.distance_transform_edt(~far)
        w = np.clip(1.6 - d / 8, 0, 1)
        target = np.where(w > weight, m['base'], target)
        weight = np.maximum(weight, w)
    inside = nd.distance_transform_edt(mine)
    high = soft * (1 - weight) + target * weight
    k = np.clip((inside - 1) / 8, 0, 1)
    high = high * k + nd.gaussian_filter(old, 1) * (1 - k)
    new = np.round(nd.gaussian_filter(high, 1.5) * 2) / 2
    new = np.round(nd.median_filter(new, 9) * 2) / 2
    level[mine] = new[mine]
    cells[mine] = 0
    lines[:] = [l for l in lines if not mine[l[0], l[1]]]
    whole, tops = [], {}
    for m in models:
        g, t = fine.raise_model(cells, level, m, tools)
        whole.append(g)
        tops.update(t)
        m['high'] = t
    built = np.zeros_like(mine)
    for x, z in tops: built[x, z] = True
    free = mine & ~built
    at = {(int(x), int(z)): round(level[x, z] * 2) for x, z in np.argwhere(free)}
    # (To the edge of its last cells.)
    land = unary_union([shapely_box(x, z) for x, z in np.argwhere(mine & ~nd.binary_erosion(mine, iterations=3))] + [R])
    near = lambda gs: [(n, g) for n, g in ((n, g.intersection(land)) for n, g in gs) if not g.is_empty]
    layers = [*near(town['layers']), *layers]
    paint = [*near((n, g.difference(R)) for n, g in town['paint'] if g.intersects(land)), *paint]
    cover = fine.lay(land.difference(unary_union(whole).buffer(-0.06, join_style='mitre')), layers, at, paint, unary_union(whole))
    for (x, z), y2 in at.items():
        v = tones.cells[cover.get((x, z), 'walk')]
        f = y2 // 2
        c = cells[x, z]
        c[:f - 4], c[f - 4:f - 1] = tools['stone'], cell('dirt')
        c[f - 1] = v
        if y2 % 2: c[f] = v | 1 << 6
    # What grows.
    def top_of(x, z): return tops[(x, z)] if (x, z) in tops else None
    def stand(x, z, value, on=None):
        x, z = math.floor(x), math.floor(z)
        filled = np.flatnonzero(cells[x, z])
        y = int(filled[-1]) + 1
        if on is None and built[x, z] or (cells[x, z, y - 1] & 63) in (50, 51, 52, 54, 55, 56, 9, 41): return False
        cells[x, z, y] = value
        return True
    tree = lambda h, r, look=0, kind='tree': tools['tree'](h, r, kind) | look << 9
    n = 0
    for a, b, gap, h, r, look in rows():
        if not h: continue
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        for i in range(int(l / gap) + 1):
            x, z = a[0] + (b[0] - a[0]) * i * gap / l + rng.uniform(-0.3, 0.3), a[1] + (b[1] - a[1]) * i * gap / l + rng.uniform(-0.3, 0.3)
            if S['road'].contains(Point(x, z)) or S['street'].contains(Point(x, z)) or any(g.buffer(0.8).contains(Point(x, z)) for g in DRIVES): continue
            n += stand(x, z, tree(h + rng.uniform(-0.8, 0.8), r, look))
    for x, z in PALMS: stand(x, z, tree(9 + rng.uniform(-1, 1), 1.6, 0, 'palm'), True)
    for x, z, h in COURT_TREES: stand(x, z, tree(h, 1.6, 1), True)
    beds = {k for k, v in cover.items() if v == 'bed'}
    # (Those of the front by a chance of their own: the rest of the block, the parked cars too, stays as it was.)
    own = np.random.default_rng(12)
    before = unary_union(FRONT_BEDS)
    for (x, z) in sorted(beds):
        if (own if before.contains(Point(x + 0.5, z + 0.5)) else rng).random() < 0.3: stand(x, z, cell('bush'))
    for x, z in np.argwhere(built):
        t = int(np.flatnonzero(cells[x, z])[-1])
        if cells[x, z, t] == tones.cells['bed'] and rng.random() < 0.34: cells[x, z, t + 1] = cell('bush')
    # Cars along the kerbs: by chance from a place of their own on, so that they stay where they are when what grows changes.
    rng = np.random.Generator(np.random.PCG64(11).advance(CARS_FROM))
    cars = 0
    for a, b, k, way in CARS:
        for i in range(k):
            if rng.random() > 0.62: continue
            x, z = a[0] + (b[0] - a[0]) * (i + 0.5) / k, a[1] + (b[1] - a[1]) * (i + 0.5) / k
            cars += park(cells, x, z, math.radians(way + (180 if rng.random() < 0.3 else 0)), int(rng.choice(8, p=[0.24, 0.17, 0.14, 0.14, 0.12, 0.05, 0.06, 0.08])) | (8 if rng.random() < 0.48 else 0), tools)
    # The street lights.
    lamps = [(461, 436.6), (489, 420.4), (519.6, 402.2), (548, 386.4), (443.6, 474), (442, 498), (460, 522), (488, 522), (516.6, 522), (546, 522), (574, 522), (535, 508.4), (563, 508.4), (585.8, 439.4), (585.8, 457), (585.8, 486), (597, 446), (597, 476), (597, 508), (597, 540), (597, 574), (585.4, 534), (585.4, 560), (462, 574.4), (500, 574.4), (538, 574.4), (622, 595), (656, 595), (688, 595), (630, 430.8), (664, 430.8), (694, 474), (694, 512), (694, 556), (612, 363.6), (646, 361.2), (680, 360.6)]
    for x, z in lamps:
        x, z = math.floor(x), math.floor(z)
        y = int(np.flatnonzero(cells[x, z])[-1]) + 1
        if y > level[x, z] + 1 or built[x, z]: continue
        cells[x, z, y:y + 5] = cell('steel', 0, 'pillar')
        cells[x, z, y + 5] = cell('lamp')
    for m in models:
        for stair in m.get('stairs', ()): stairwell(fine, cells, level, town.get('flat'), m, stair, tools)
    furniture(fine, [m['base'] for m in models])
    for m in models:
        cars += garage(fine, cells, m, rng, tools)
        for (x, z), y in m['garage']['signs']: sign(fine, 'PARKING', x, z, m['base'] + y, m)
    for m in models:
        for f in m.get('after', ()): f(fine, cells, m, m['high'], tools)
    street_things(fine, lambda x, z: float(level[math.floor(x), math.floor(z)]))
    # What the land begins with stands on the new ground.
    for t in meta['tablets']:
        if mine[t['x'], t['z']]:
            c = cells[t['x'], t['z']]
            y = math.ceil(level[t['x'], t['z']])
            c[y:] = 0
            c[y] = cell('tablet')
            t['y'] = y
    bx, bz = math.floor(meta['birthplace']['x']), math.floor(meta['birthplace']['z'])
    for x, z in ((bx, bz), *((t['x'], t['z']) for t in meta['tablets'])):
        for i in range(x - 2, x + 3):
            for k in range(z - 2, z + 3):
                c = cells[i, k]
                c[(c & 63) == 52] = 0
    clear = lambda x, z: not cells[x - 1:x + 2, z - 1:z + 2, math.ceil(level[x, z]):math.ceil(level[x, z]) + 3].any()
    assert clear(bx, bz)
    meta['roads'] = [p for p in meta['roads'] if not mine[p[0], p[1]] or not built[p[0], p[1]] and clear(*p)]
    meta['sheep'] = [q for q in meta['sheep'] if not cells[math.floor(q['x']), math.floor(q['z']), math.ceil(level[math.floor(q['x']), math.floor(q['z'])])]]
    print('block: tones', len(tones.list), 'trees', n, 'cars', cars, 'tops', len(fine.tops), 'pieces', len(fine.pieces), 'boxes', len(fine.boxes), 'sheep', len(meta['sheep']))

SIZE_ = 1024

def shapely_box(x, z): return box(x, z, x + 1, z + 1)

def park(cells, x, z, way, look, tools, y=None):
    X, Z = math.floor(x), math.floor(z)
    ux, uz = math.sin(way), math.cos(way)
    found = [(i, k) for i in range(X - 3, X + 4) for k in range(Z - 3, Z + 4) if abs((i - X) * ux + (k - Z) * uz) < 2.35 and abs((i - X) * uz - (k - Z) * ux) < 0.95]
    if y is None: y = int(np.flatnonzero(cells[X, Z])[-1]) + 1
    if any(cells[i, k, y] or not cells[i, k, y - 1] for i, k in found): return False
    for i, k in found: cells[i, k, y] = 55 | (X - i + 3) << 6 | (Z - k + 3) << 9
    cells[X, Z, y] = 54 | look << 6 | (round(way * 16 / math.pi) % 32) << 11
    return True
