"""
The warehouse shop by the avenue, its tire centre and its filling station, told by hand (weat_near.py): where each thing is
from OpenStreetMap and NAIP, how high from lidar, and how its walls look from what can be seen of it from the street in a
newspaper's photograph and from others of the same chain, which are only looked at.
"""
import math
import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from weat_block import run, strip
from weat_fine import polygons

WHITE, TAUPE, RED, BLUE = 'wallPearl', 'wallStone', 'signRed', 'signBlue'
PLAIN = lambda wall: run(1, '-', wall, trim='joint') | dict(bay='-')

# ── Letters ──

def _arc(x0, y0, x1, y1, r, *sides):
    """A round-cornered frame's sides, one after another: 't', 'l', 'b' and 'r'."""
    c = {'t': [(x1 - r, y1), (x0 + r, y1)], 'l': [(x0, y1 - r), (x0, y0 + r)], 'b': [(x0 + r, y0), (x1 - r, y0)], 'r': [(x1, y0 + r), (x1, y1 - r)]}
    return [p for s in sides for p in c[s]]

# Each letter as strokes in a frame a metre high: how wide it is, and its lines.
GLYPHS = {
    '0': (0.62, [[*_arc(0, 0, 0.62, 1, 0.18, 't', 'l', 'b', 'r'), (0.44, 1)]]),
    '1': (0.2, [[(0, 0.8), (0.2, 1), (0.2, 0)]]),
    '2': (0.62, [[(0, 0.8), (0.16, 1), (0.46, 1), (0.62, 0.84), (0.62, 0.62), (0, 0), (0.62, 0)]]),
    'A': (0.72, [[(0, 0), (0, 0.8), (0.18, 1), (0.54, 1), (0.72, 0.8), (0.72, 0)], [(0, 0.4), (0.72, 0.4)]]),
    'C': (0.68, [[(0.68, 0.74), (0.68, 0.82), *_arc(0, 0, 0.68, 1, 0.18, 't', 'l', 'b'), (0.68, 0.18), (0.68, 0.26)]]),
    'E': (0.6, [[(0.6, 1), (0, 1), (0, 0), (0.6, 0)], [(0, 0.5), (0.52, 0.5)]]),
    'G': (0.7, [[(0.7, 0.76), (0.7, 0.82), *_arc(0, 0, 0.7, 1, 0.18, 't', 'l', 'b'), (0.7, 0.18), (0.7, 0.46), (0.4, 0.46)]]),
    'H': (0.7, [[(0, 0), (0, 1)], [(0.7, 0), (0.7, 1)], [(0, 0.5), (0.7, 0.5)]]),
    'I': (0, [[(0, 0), (0, 1)]]),
    'L': (0.56, [[(0, 1), (0, 0), (0.56, 0)]]),
    'N': (0.72, [[(0, 0), (0, 1), (0.72, 0), (0.72, 1)]]),
    'O': (0.72, [[*_arc(0, 0, 0.72, 1, 0.18, 't', 'l', 'b', 'r'), (0.54, 1)]]),
    'P': (0.66, [[(0, 0), (0, 1), (0.48, 1), (0.66, 0.84), (0.66, 0.58), (0.48, 0.42), (0, 0.42)]]),
    'R': (0.68, [[(0, 0), (0, 1), (0.5, 1), (0.68, 0.84), (0.68, 0.6), (0.5, 0.44), (0, 0.44)], [(0.34, 0.44), (0.68, 0)]]),
    'S': (0.66, [[(0.66, 0.8), (0.5, 1), (0.16, 1), (0, 0.84), (0, 0.66), (0.16, 0.52), (0.5, 0.48), (0.66, 0.34), (0.66, 0.16), (0.5, 0), (0.16, 0), (0, 0.2)]]),
    'T': (0.7, [[(0, 1), (0.7, 1)], [(0.35, 1), (0.35, 0)]]),
    'W': (0.94, [[(0, 1), (0.22, 0), (0.47, 0.8), (0.72, 0), (0.94, 1)]]),
    'a': (0.54, [[(0.06, 0.68), (0.4, 0.68), (0.54, 0.54), (0.54, 0)], [(0.54, 0.38), (0.14, 0.38), (0, 0.27), (0, 0.11), (0.14, 0), (0.54, 0)]]),
    'l': (0, [[(0, 0), (0, 1)]]),
    'n': (0.52, [[(0, 0), (0, 0.68)], [(0, 0.68), (0.38, 0.68), (0.52, 0.54), (0.52, 0)]]),
    'r': (0.34, [[(0, 0), (0, 0.68), (0.34, 0.68)]]),
    't': (0.36, [[(0.12, 0.95), (0.12, 0.12), (0.22, 0), (0.36, 0)], [(0, 0.68), (0.36, 0.68)]]),
    'X': (0.7, [[(0, 0), (0.7, 1)], [(0, 1), (0.7, 0)]]),
}

def letters(text, high, thick=0.2, slant=0.0):
    """A line of letters `high` metres high, from (0, 0): its shape, and how long it is."""
    parts, at = [], 0.0
    t = thick / 2
    for c in text:
        if c == ' ': at += 0.5; continue
        w, lines = GLYPHS[c]
        # (The strokes stay within the letter's own height.)
        for l in lines: parts.append(LineString([(at + t + x, t + y * (1 - thick)) for x, y in l]).buffer(t, cap_style='flat', join_style='mitre', mitre_limit=1.6))
        at += w + thick + 0.14
    g = affinity.affine_transform(unary_union(parts), [high, high * slant, 0, high, 0, 0])
    return g, (at - 0.14) * high

def on_wall(a, b, d, y, shape, long, tone, out=0.12):
    """A shape on the wall from `a` to `b` (left to right, as it is seen from outside), its middle `d` along it and its foot at `y`."""
    def lay(fine, cells, model, high, tools):
        from weat_town import column_under
        under = column_under(cells, high, model['base'])
        l = math.dist(a, b)
        ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
        fine.slope(shape, lambda u, v: (a[0] + ux * (d - long / 2 + u) - uz * out, model['base'] + y + v, a[1] + uz * (d - long / 2 + u) + ux * out), tone, under, out=(-uz, 0, ux), grid=6)
    return lay

def skirt(corners):
    """The foot of a building's walls where the ground lies lower than its floor."""
    return [band(b, a, -1.05, 1.07, 'wallGrey', out=0.02) for a, b in zip(corners, corners[1:] + corners[:1])]

def words(a, b, d, y, text, high, tone, thick=0.2, slant=0.0):
    shape, long = letters(text, high, thick, slant)
    return on_wall(a, b, d, y, shape, long, tone, 0.14)

def logo(a, b, d, y, high, second='WHOLESALE'):
    """The chain's name over what follows it, with three lines before that."""
    first, long = letters('COSTCO', high, 0.27, 0.16)
    small, wide = letters(second, high * 0.42, 0.24, 0.16)
    lines = unary_union([box(0, high * k, max(0.3, long - wide - high * 0.25), high * (k + 0.09)) for k in (0.02, 0.165, 0.31)])
    after = affinity.translate(small, long - wide, 0)
    return [on_wall(a, b, d, y + high * 0.58, first, long, RED, 0.14), on_wall(a, b, d, y, unary_union([lines, after]), long, BLUE, 0.14)]

def band(a, b, y, high, tone, d0=0.0, d1=None, out=0.05):
    """A band painted along a wall."""
    l = math.dist(a, b)
    d1 = l if d1 is None else d1
    return on_wall(a, b, (d0 + d1) / 2, y, box(0, 0, d1 - d0, high), d1 - d0, tone, out)

# ── Small things ──

def ground_of(cells, x, z, base):
    """How high the ground is before a building, which may stand a little over it."""
    return next((y for y in range(base, base - 3, -1) if cells[x, z, y - 1]), base)

def boxes(*list_, at=None, hangs=False):
    """Boxes that stand on the ground (at `at`, not each on its own), or hang so high over it if it were level: (x, z, how high from it, wide, deep, high, tone[, turn])."""
    def lay(fine, cells, model, high, tools):
        for x, z, y, w, d, h, tone, *turn in list_:
            X, Z = (math.floor(v) for v in at or (x, z))
            foot = ground_of(cells, X, Z, model['base'])
            is_half = (cells[X, Z, foot - 1] >> 6) & 7 == 1
            fine.box(x, z, foot + y - (0.5 if is_half and not hangs else 0), w, d, h, tone, turn[0] if turn else 0, (X, foot - 1, Z))
    return lay

def solid(x0, z0, x1, z1, y0, y1, value=('steel', 0, 'pillar')):
    """What is drawn as boxes is there to walk into too."""
    def lay(fine, cells, model, high, tools):
        c = cells[x0:x1, z0:z1, model['base'] + y0:model['base'] + y1]
        c[c == 0] = tools['cell'](*value) if isinstance(value, tuple) else fine.tones.cells[value]
    return lay

def bollards(spots, tone=RED, high=1.1): return boxes(*[(x, z, 0, 0.22, 0.22, high, tone) for x, z in spots])

def carts(x0, z0, x1, z1):
    """A row of trolleys pushed into one another."""
    along = abs(x1 - x0) > abs(z1 - z0)
    l = max(abs(x1 - x0), abs(z1 - z0))
    out = []
    n = max(1, round(l / 0.42))
    for i in range(n):
        x, z = x0 + (x1 - x0) * (i + 0.5) / n, z0 + (z1 - z0) * (i + 0.5) / n
        put = lambda u, y, w, d, h, tone: out.append((x + (u if along else 0), z + (0 if along else u), y, w if along else d, d if along else w, h, tone))
        put(0, 0.5, 0.06, 0.6, 0.48, 'metal'); put(0.2, 0.46, 0.4, 0.56, 0.05, 'grey'); put(-0.16, 0.98, 0.07, 0.62, 0.07, RED); put(0, 0.06, 0.05, 0.5, 0.42, 'grey')
    return boxes(*out)

def tires(x, z, n=5, turn=0.0): return [(x, z, i * 0.23, 0.66 - 0.03 * (i % 2), 0.66 - 0.03 * (i % 2), 0.21, 'charcoal', turn + i * 0.35) for i in range(n)]

def door(a, b, d, tone='grey', wide=1.0):
    """A door of plain metal in a wall."""
    return [on_wall(a, b, d, 0, box(0, 0, wide + 0.2, 2.25), wide + 0.2, 'joint', 0.03), on_wall(a, b, d, 0.02, box(0, 0, wide, 2.12), wide, tone, 0.06)]

# ── The warehouse ──

FRONT_L, FRONT_R = (118.0, 594.9), (41.9, 594.3)
CORNER = [(149.6, 589.7), (159.7, 599.9)]

def solar(photo, shape):
    """The panels on its roof, in rows along x, as they are seen from the air."""
    from scipy import ndimage as nd
    x0, z0, x1, z1 = (int(v) for v in shape.bounds)
    a = photo[x0 * 2:x1 * 2, z0 * 2:z1 * 2, :3].astype(float)
    X, Z = np.meshgrid(x0 + (np.arange(a.shape[0]) + 0.5) / 2, z0 + (np.arange(a.shape[1]) + 0.5) / 2, indexing='ij')
    light = a.mean(2)
    m = (light < 178) & (light > 8) & (a[..., 2] - a[..., 0] > 6) & shapely.contains_xy(shape, X, Z)
    lab, _ = nd.label(m)
    out = []
    for i, at in enumerate(nd.find_objects(lab), 1):
        w = lab[at] == i
        l, d = w.shape[0] / 2, w.shape[1] / 2
        if w.sum() < 4 or l < 1 or l < d * 0.6: continue
        rows = max(1, round((d - 1) / 2.1) + 1) if d > 2.2 else 1
        for k in range(rows):
            part = w if rows == 1 else w[:, int(k * w.shape[1] / rows):int((k + 1) * w.shape[1] / rows)]
            on = np.flatnonzero(part.any(1))
            if len(on) < 2: continue
            z = z0 + at[1].start / 2 + d * (k + 0.5) / rows
            out.append((x0 + (at[0].start + on[0]) / 2, x0 + (at[0].start + on[-1] + 1) / 2, z))
    return out

TRAILERS = [(27.9, 614.6, 629.8), (31.6, 614.6, 629.8), (17.6, 623.4, 634.6), (15.4, 608.4, 618.8)]

def warehouse(p, base, about):
    from weat_near import parked, trees
    hall = Polygon([(41.9, 594.3), (118, 594.9), (118, 596.1), (142, 596.3), (152.9, 607.8), (152.1, 693.8), (19.6, 692), (21, 630.6), (41.9, 631.1)])
    porch = Polygon([(143, 589.6), CORNER[0], CORNER[1], (159.7, 608), (152.9, 608), (142, 596.5), (143, 596.5)])
    beside = Polygon([(152.8, 607.9), (159.7, 608), (159.7, 619.8), (152.8, 619.8)])
    tire = Polygon([(152.7, 619.8), (164.9, 620), (164.9, 657.3), (164.8, 658.7), (152.7, 659)])
    dock = box(36.8, 608, 42.2, 631)
    # (The wall round the corner's roof goes up well over it.)
    rim = porch.difference(Polygon([(144.2, 590.9), (149.1, 590.9), (158.5, 600.4), (158.5, 606.8), (153.4, 606.8), (143.4, 596.2), (144.2, 596.2)]))
    w = lambda l, code=None: run(l, code or 'p' * max(1, round(l / 7.6)), WHITE, trim='joint')
    a, b = CORNER[1], CORNER[0]
    tire_a, tire_b = (164.9, 659), (164.9, 620)
    strips = [
        strip(FRONT_L, FRONT_R, [w(76.1)], 2), strip((152.1, 693.8), (152.9, 607.8), [w(86)], 2), strip((19.6, 692), (152.1, 693.8), [w(132.5)]), strip((21, 630.6), (19.6, 692), [w(61.4)]),
        # Where lorries back up, and the wall of it that stands out to the front.
        strip((36.8, 631), (21, 630.6), [run(0.8, '-', WHITE), run(15, 'kkk', WHITE)], 2), strip((36.8, 608), (36.8, 631), [w(23, 'ppp')], 2), strip((42, 608), (36.8, 608), [w(5.2, 'p')], 2),
        # The way in, and beside it the way out.
        strip(a, b, [run(14.35, '-', TAUPE, trim='frame', foot=[(1.0, '-'), (3.0, 'D'), (1.0, '-'), (5.2, 'G'), (0.9, '-'), (2.6, 'r'), (0.65, '-')])], 2),
        strip((149.6, 589.7), (143, 589.6), [run(6.6, '-', TAUPE, trim='frame', foot=[(0.8, '-'), (5, 'r'), (0.8, '-')])], 2),
        strip((159.7, 608), CORNER[1], [run(8.1, '-', TAUPE, trim='frame', foot=[(0.8, '-'), (6.5, 'r'), (0.8, '-')])], 2),
        strip((159.7, 619.8), (159.7, 608), [run(11.8, '--', WHITE, trim='joint')], 2),
        # The tire centre: four places to work on cars, its own shop, and a plain wall.
        strip(tire_a, tire_b, [run(39, '-----', WHITE, trim='frame', foot=[(0.5, '-'), *[(q, c) for c in 'dGdd' for q, c in ((3.5, c), (0.75, '-'))], (0.6, '-'), (3.2, 'r'), (2.0, 'D'), (3.2, 'r'), (12.5, '-')])], 2),
        strip((164.9, 620), (159.7, 619.8), [run(5.2, '-', WHITE, trim='joint')], 2), strip((152.7, 659), (164.8, 658.7), [w(12, 'pp')], 2),
    ]
    after = [cleared(unary_union([box(49, 574.5, 182, 594), walks(), *[box(x - 2.2, z0 - 1.5, x + 2.2, z1 + 1.5) for x, z0, z1 in TRAILERS]]), unary_union([box(41, 574.5, 182, 594.5), walks().buffer(1), box(174, 650, 206, 696), *[g.buffer(1) for g in islands()]]))]
    after += [floor(porch.buffer(-0.05)), floor(box(161, 636, 164.85, 658.6))]
    # Its name: along the front, over the way in, and on the wall towards the filling station.
    front = lambda d, y, text, h, tone: words(FRONT_L, FRONT_R, d, y, text, h, tone, 0.27, 0.16)
    after += [front(13.4, 6.0, 'COSTCO', 1.9, RED), front(29.6, 6.0, 'WHOLESALE', 1.9, BLUE)]
    after += logo(a, b, 7.17, 4.05, 1.8)
    after += [*logo((152.1, 693.8), (152.7, 659), 17, 5.4, 1.9)]
    # (The band is broken by nothing but what is built against the wall.)
    for q, r, d0, d1 in ((FRONT_L, FRONT_R, 0, 76.1), ((152.1, 693.8), (152.45, 659), 0, 34.8), ((19.6, 692), (152.1, 693.8), 0, 132.5), ((21, 630.6), (19.6, 692), 0, 61.4)): after.append(band(q, r, 4.0, 0.75, RED, d0, d1))
    after += [words(tire_a, tire_b, 20.5, 4.4, 'TIRE CENTER', 1.15, RED, 0.25)]
    for q, r in ((tire_a, tire_b), ((164.9, 620), (159.7, 619.8)), ((152.7, 659), (164.8, 658.7))): after.append(band(q, r, 6.02, 0.72, RED))
    for q, r in ((a, b), (b, (143, 589.6)), ((159.7, 608), a)): after.append(band(q, r, 7.0, 0.72, WHITE))
    after += [words(a, b, 7.6, 3.46, 'ENTRANCE', 0.42, 'white', 0.24), words(a, b, 2.5, 3.46, 'EXIT', 0.42, 'white', 0.24)]
    for x in (45.3, 70.1, 103.3, 138): after += [*door((19.6, 692), (152.1, 693.8), x - 19.6), bollards([(x - 0.9, 694.6), (x + 0.9, 694.6)])]
    after += door(FRONT_L, FRONT_R, 62)
    # What stands before its walls.
    gate = [(a[0] + (b[0] - a[0]) * d / 14.35 + 0.71 * 1.3, a[1] + (b[1] - a[1]) * d / 14.35 - 0.7 * 1.3) for d in (0.6, 4.6, 5.9, 9.3, 10.8, 13.6)]
    after += [bollards(gate), carts(160.6, 601.6, 160.6, 606.4), carts(161.5, 601.6, 161.5, 605.2)]
    after += [boxes(*[(163 + 0.5 * (i % 2), 611.6 + i * 0.9, 0, 0.07, 0.8, 0.85, 'metal') for i in range(5)])]
    after += [boxes(*tires(166.1, 641.2), *tires(166.1, 640.4, 4, 0.3), *tires(166.2, 629.2, 6), *tires(166.2, 628.4, 5, 0.2), *tires(166.2, 627.6, 6, 0.5)), bollards([(166.3, z) for z in (658.8, 654.3, 650.1, 645.8, 641.9)], 'yellow')]
    after += [boxes((159.7, 665.4, 0, 0.5, 0.4, 1.4, RED))]
    after += [machines_on_roof([(x, z) for x, z in ((64.6, 609), (104, 610), (136, 611), (28.6, 646), (65.4, 643.4), (98.8, 643.6), (132.6, 644), (80.4, 680), (126, 680.4), (148.8, 656.6), (145.6, 688.6))], 9), panels_on_roof(solar(about['photo'], hall.buffer(-1.2).intersection(box(0, 599.5, 200, 700))), 9)]
    after += [machines_on_roof([(161.4, 631), (159.2, 645.6)], 6, 1.7)]
    # Lorries' trailers, left where they are unloaded.
    for t in TRAILERS: after += trailer(*t)
    # (The yard they stand in lies a metre lower than its floor: its walls go down to that.)
    for q, r in (((42, 608), (36.8, 608)), ((36.8, 608), (36.8, 631)), ((36.8, 631), (21, 630.6)), ((41.9, 594.3), (41.9, 608))): after.append(band(q, r, -1.05, 1.07, 'wallGrey', out=0.02))
    # The cars along its front, and the trees at the ends of the rows before that.
    after += [parked([((50.4, 590), (113.6, 590), 0, 0.7)], [0], 11)]
    after += [trees([(x, 577.4) for x in (50, 57.6, 69.6, 77.4, 89.4, 97.6, 109.6, 117.4, 129.2, 137.6, 150.2, 159.2, 172.8, 179)], 4.4, 1.7)]
    body = dict(base=base, storeys=[0, 4], roof=9, masses=[(unary_union([p.intersection(box(118, 580, 170, 660)).difference(porch_roof()), hall, porch, beside, tire]), 6), (hall, 9), (dock, 8), (rim, 7)], strips=strips, roofs={}, style=PLAIN(WHITE), plain='roof', is_hall=True, no_stairs=True, has_parapet=True, after=[*after, hall_posts])
    # Where trolleys are kept, open to the front under a wall on posts.
    roof = porch_roof()
    posts = [(118.8 + 5.9 * i, 590.2) for i in range(5)]
    shade = dict(base=base, storeys=[0, 3, 5], hangs=3, roof=6, masses=[(roof, 6)], strips=[], roofs={6: []}, style=PLAIN(TAUPE), is_lid=True, has_parapet=True, plain='roof', after=[
        boxes(*[(x, z, 0, 0.95, 0.95, 3.05, TAUPE) for x, z in posts], *[(118.4, z, 0, 0.8, 0.8, 3.05, TAUPE) for z in (595.2,)]), *[solid(math.floor(x), 590, math.floor(x) + 1, 591, 0, 3, ('concrete', 1, 'pillar')) for x, _ in posts],
        *[carts(x, z, x + 9.6, z) for x in (120.4, 131.4) for z in (591.4, 592.4, 593.4, 594.4)]])
    # The roof over where lorries stand to be unloaded.
    over = dict(base=base, storeys=[0, 5], roof=6, masses=[(box(20.6, 628.6, 36.8, 630.4), 6)], strips=[], roofs={}, style=PLAIN('grey'), is_lid=True, has_parapet=False, plain='roofGrey', after=[])
    press = dict(base=base, storeys=[0], roof=4, masses=[(box(37.2, 597, 41.8, 607.4), 4)], strips=[], roofs={}, style=PLAIN('wallGrey'), plain='roofGrey', is_hall=True, no_stairs=True, has_parapet=False, after=[])
    return [body, shade, over, press]

def porch_roof(): return Polygon([(117.7, 589.3), (143, 589.6), (143, 596.4), (118, 596.1)])

def hall_posts(fine, cells, model, high, tools):
    from weat_town import hall
    hall(fine, cells, model, high, tools)

def machines_on_roof(spots, y, k=1.0):
    def lay(fine, cells, model, high, tools):
        for x, z in spots:
            at, top = (math.floor(x), model['base'] + y - 1, math.floor(z)), model['base'] + y
            fine.box(x, z, top, 3.6 / k, 2.7 / k, 0.3, 'grey', 0, at)
            fine.box(x, z, top + 0.3, 3.3 / k, 2.4 / k, 1.25 / k ** 0.3, 'unit', 0, at)
            for i in (-0.75, 0.75): fine.box(x + i / k, z, top + 0.3 + 1.25 / k ** 0.3, 1.1 / k, 1.1 / k, 0.1, 'fan', 0, at)
    return lay

def panels_on_roof(rows, y):
    """Rows of panels to the sun, each leaning a little to one side."""
    def lay(fine, cells, model, high, tools):
        from weat_town import column_under
        under = column_under(cells, high, model['base'])
        top = model['base'] + y
        for x0, x1, z in rows:
            fine.slope(box(0, 0, x1 - x0, 1.15), lambda u, v: (x0 + u, top + 0.42 - v * 0.22, z - 0.575 + v), 'solar', under, tile=2)
            fine.slope(box(0, 0, x1 - x0, 0.42), lambda u, v: (x0 + u, top + v, z - 0.575), 'grey', under, out=(0, 0, -1), grid=8)
    return lay

def trailer(x, z0, z1):
    l, m = z1 - z0, (z0 + z1) / 2
    def fill(fine, cells, model, high, tools):
        X, foot = math.floor(x - 0.5), ground_of(cells, math.floor(x), math.floor(m), model['base'])
        cells[X:X + 2, math.ceil(z0):math.floor(z1), foot + 1:foot + 3] = tools['cell']('steel', 0, 'pillar')
    return [boxes((x, m, 1.15, 2.6, l, 2.75, 'white'), (x, m, 0.95, 2.4, l - 0.4, 0.2, 'grey'), *[(x + s, z0 + d, 0, 0.5, 1.0, 1.0, 'charcoal') for s in (-0.95, 0.95) for d in (l * 0.12, l * 0.12 + 1.3)], *[(x + s, z0 + l * 0.74, 0, 0.14, 0.14, 1.0, 'grey') for s in (-0.8, 0.8)], at=(x, m)), fill]

def cleared(trees, cars):
    """What the map put where it is told here: trees, and cars (what is left of one goes with it)."""
    def lay(fine, cells, model, high, tools):
        for g, kinds in ((trees, (50, 51, 56)), (cars, (54,))):
            x0, z0, x1, z1 = (int(v) for v in g.bounds)
            xs, zs = np.mgrid[x0:x1 + 1, z0:z1 + 1]
            c = cells[x0:x1 + 1, z0:z1 + 1]
            c[np.isin(c & 63, kinds) & shapely.contains_xy(g, xs + 0.5, zs + 0.5)[..., None]] = 0
    return lay

def floor(shape, tone='roofPad'):
    def lay(fine, cells, model, high, tools):
        from weat_town import column_under
        fine.slope(shape, lambda u, v: (u, model['base'] + 0.03, v), tone, column_under(cells, high, model['base']), tile=2)
    return lay

# ── The filling station ──

ISLANDS = (658.4, 668.5, 678.8, 689.2)
PUMPS, POSTS = (185.6, 191.0, 196.4), (188.4, 193.6)

def pump(x, z):
    return [(x, z, 0.15, 1.0, 0.62, 0.42, BLUE), (x, z, 0.57, 0.96, 0.58, 1.13, 'wallWhite'), (x, z, 1.7, 1.06, 0.68, 0.3, RED), (x, z, 0.98, 0.62, 0.64, 0.52, 'frame'), (x - 0.42, z, 0.75, 0.07, 0.72, 0.7, 'charcoal'), (x + 0.42, z, 0.75, 0.07, 0.72, 0.7, 'charcoal'), (x, z, 2.0, 0.9, 0.12, 0.34, 'wallWhite')]

def station(p, base, about):
    roof = Polygon(p.exterior.coords)
    x0, z0, x1, z1 = roof.bounds
    c = {(sx, sz): max(roof.exterior.coords, key=lambda q: sx * q[0] + sz * q[1]) for sx in (-1, 1) for sz in (-1, 1)}
    # Its sides, each from left to right as it is seen: those cars come from and leave by, and the two ends.
    sides = [(c[1, 1], c[1, -1]), (c[-1, -1], c[-1, 1]), (c[-1, 1], c[1, 1]), (c[1, -1], c[-1, -1])]
    after = []
    for a, b in sides:
        l = math.dist(a, b)
        after += [band(a, b, 4.0, 0.16, RED, out=0.06)]
        h = 0.72
        one, w1 = letters('COSTCO', h, 0.27, 0.16)
        two, w2 = letters('GASOLINE', h, 0.24, 0.16)
        both = w1 + w2 + 0.35
        for at in ((0.2, 0.8) if l > 30 else (0.5,)): after += [on_wall(a, b, l * at - both / 2 + w1 / 2, 4.23, one, w1, RED), on_wall(a, b, l * at + both / 2 - w2 / 2, 4.23, two, w2, BLUE)]
    small, cells_ = [], []
    for z in ISLANDS:
        small += [((x0 + x1) / 2, z, 0, 14.6, 1.25, 0.15, 'coldKerb')]
        for x in PUMPS: small += pump(x, z); cells_ += [solid(math.floor(x), math.floor(z), math.floor(x) + 1, math.floor(z) + 1, 0, 2)]
        for x in POSTS:
            small += [(x, z, 0, 0.7, 0.7, 4.05, 'wallWhite'), (x, z, 0, 0.78, 0.78, 0.9, 'wallGrey'), (x, z, 2.3, 0.74, 0.74, 0.55, RED)]
            cells_ += [solid(math.floor(x), math.floor(z), math.floor(x) + 1, math.floor(z) + 1, 0, 4)]
        for x in (184.0, 187.1, 194.9, 198.2): small += [(x, z, 0.15, 0.5, 0.5, 0.85, BLUE if x in (187.1, 194.9) else 'charcoal')]
        small += [(x, z + d, 0, 0.2, 0.2, 1.15, RED) for x in (183.2, 199.0) for d in (-0.42, 0.42)]
    # The lamps let into it.
    lamps = [(x, z, 3.97, 0.5, 0.5, 0.05, 'white') for x in (186, 191, 196) for z in (656, 662.4, 666, 672.4, 676.4, 682.4, 686.6, 692)]
    # South of it: its keepers' booth, glass all round, vents, and what keeps cars off where tankers fill it.
    # (Its floor is as high as the ground before its door: one walks straight in.)
    low = math.ceil(float(np.median(about['level'][192:195, 696:699])))
    corners = [(186, 696), (192, 696), (192, 699), (186, 699)]
    wall = lambda a, b, *foot: strip(a, b, [run(sum(w for w, _ in foot), '-', 'wallWhite', foot=foot)], 2)
    house = dict(base=low, storeys=[0], roof=3, masses=[(box(186, 696, 192, 699), 3)], strips=[
        wall((186, 699), (192, 699), (3, 'w'), (3, 'w')), wall((192, 696), (186, 696), (1, '-'), (4, 'r'), (1, '-')), wall((192, 699), (192, 696), (0.5, '-'), (2, 'D'), (0.5, '-')), wall((186, 696), (186, 699), (3, 'w'))],
        roofs={}, style=PLAIN('wallWhite'), plain='roof', is_hall=True, no_stairs=True, has_parapet=False, after=[
        *skirt(corners), *[band(b, a, 2.55, 0.36, RED, out=0.06) for a, b in zip(corners, corners[1:] + corners[:1])],
        boxes((187.6, 700.4, 0, 1.6, 0.9, 1.5, RED), (201.6, 697.4, 0, 2.6, 1.7, 1.3, 'grey'), *[(196.6 + i * 0.35, 699.6, 0, 0.09, 0.09, 4.2, 'metal') for i in range(3)]),
        bollards([(204.4 + i * 1.6, 695.4) for i in range(8)] + [(221.6, 677), (221.6, 694.6), (203.6, 696.6), (200, 695.6), (199, 699.2)])])
    lid = dict(base=base, storeys=[0, 4], roof=5, masses=[(roof, 5)], strips=[], roofs={}, style=PLAIN('wallWhite'), is_lid=True, has_parapet=False, plain='roof', after=[*after, boxes(*small), boxes(*lamps, hangs=True), *cells_])
    return [lid, house]

# ── The ground ──

def islands():
    """What keeps the rows of parked cars apart, the last of them with trees and shrubs beside the tire centre."""
    r = lambda x0, z0, x1, z1, k=1.0: box(x0 + k, z0 + k, x1 - k, z1 - k).buffer(k, quad_segs=4)
    isles = [r(48, 575.6, 60, 579, 1.4), r(68, 575.6, 80, 579, 1.4), r(88, 575.6, 99.4, 579, 1.4), r(107.6, 575.6, 120, 579, 1.4), r(127, 575.6, 140, 579, 1.4), r(147.6, 575.6, 162, 579.4, 1.4), r(171.4, 575.6, 180.8, 579.4, 1.4)]
    isles += [Polygon([(28.4, 577.4), (37, 564.6), (40.6, 564.6), (41, 577.8)]).buffer(-0.5).buffer(0.5)]
    isles += [r(176.8, 604.6, 179.8, 616.6), r(176.8, 624.4, 179.8, 636.6), r(223.2, 605, 226.4, 617), r(222.6, 625, 225.8, 637), Polygon([(177, 652), (177, 645.6), (180.4, 645.6), (181, 649.6), (229, 649.8), (229, 652.2)]).buffer(-0.4).buffer(0.4)]
    isles += [Polygon([(177.6, 597), (177.6, 591.4), (181, 588.4), (229, 588.6), (229, 590.6), (182.4, 590.6), (180.4, 592.4), (180.4, 597)]).buffer(-0.4).buffer(0.4)]
    isles += [Polygon([(152.4, 659.4), (164.9, 659.4), (167.8, 659.4), (164.6, 664), (158.4, 676), (155.6, 692.6), (152.6, 693.6)])]
    return isles

def walks(): return Polygon([(143, 587.6), (150.6, 587.9), (155.4, 589.2), (160, 592), (163.8, 595.8), (166.6, 600.2), (167.8, 605.4), (168.2, 659), (152, 659), (152, 600), (143, 596)])

CROSSINGS = [((133.4, 579.4), (133.4, 587.6), 2.4), ((154.5, 579.6), (154.5, 588.6), 2.6), ((174.6, 579.6), (163.4, 594.6), 2.2), ((177.4, 595.4), (166.2, 600.8), 2.2), ((177, 610.4), (168.2, 610.2), 2.2)]

def bare():
    """Where nothing is painted but what is told here."""
    return unary_union([box(41, 575, 182, 594), box(174, 652, 230, 702), walks(), *[g.buffer(0.3) for g in islands()], *[LineString([a, b]).buffer(w, cap_style='flat') for a, b, w in CROSSINGS]])

def ground():
    """What lies round them (each over those before): the asphalt, the places kept from cars, the walks and the slabs."""
    lot = box(20, 579.5, 229, 700.6).union(Polygon([(24, 566), (182, 566), (182, 580), (24, 580)]))
    out = [('lot', lot)]
    ring = lambda g, tone='pale': [('kerb', g), (tone, g.buffer(-0.18, join_style='mitre'))]
    isles, walk = islands(), walks()
    for g in isles: out += ring(g, 'mulch' if g is isles[-1] else 'pale')
    out += [('bed', isles[-1].buffer(-0.7))]
    # The walk round the corner to the tire centre, and what lies before that.
    out += [*ring(walk, 'walk'), *ring(box(112.8, 588, 118, 593.8), 'walk'), ('walk', box(117.6, 587.8, 143.2, 596.4)), ('kerb', box(117.6, 587.6, 143.2, 587.8))]
    out += [('bay', box(165, 641.8, 168.3, 659))]
    # Where lorries turn in, the slabs of the filling station, and the strip south of it.
    out += [('bay', Polygon([(20.4, 601), (23, 595), (36.8, 594.4), (41.8, 594.4), (41.8, 631), (20.4, 630.6)]))]
    out += [('bay', box(181, 652.2, 204.2, 695.2)), ('bay', Polygon([(204.2, 676.2), (219.6, 676.2), (221.4, 678), (221.4, 695.2), (204.2, 695.2)]))]
    out += ring(Polygon([(180.2, 695.2), (227, 695.2), (229, 697), (229, 699), (227.6, 700), (227.6, 702.4), (180.2, 702)]), 'walk') + [('mulch', box(181, 699.8, 185.6, 701.4)), ('mulch', box(203.4, 699, 226.6, 701.4))]
    return out

def paint():
    """What is painted on it: where to wait for a pump and which way, where one stops, and the places to cross."""
    from weat_block import ladder
    white, yellow = [], []
    line = lambda a, b, w=0.13: LineString([a, b]).buffer(w / 2, cap_style='flat')
    for z in (655.1, 658.4, 661.8, 665.5, 668.9, 672.3, 675.5): white.append(line((204.4, z), (221, z)))
    for z in (679, 682.9, 686.2, 689.6, 692.9): white.append(line((204.4, z), (221, z)))
    arrow = lambda x, z: [Polygon([(x - 1.4, z), (x - 0.3, z - 0.5), (x - 0.3, z + 0.5)]), box(x - 0.3, z - 0.11, x + 1.1, z + 0.11)]
    for z in (656.8, 660.6, 667, 671, 677.3, 681.2, 687.8, 691.6): white += arrow(224, z) + arrow(214, z)
    # (Read by who drives out.)
    for z in ISLANDS:
        for d in (-2.6, 2.6):
            white.append(line((175.8, z + d - 1.6), (175.8, z + d + 1.6), 0.4))
            g, l = letters('STOP', 1, 0.16)
            white += polygons(affinity.affine_transform(g, [0, -2.2, -2.6 / l, 0, 178.9, z + d + 1.3]))
    white += [ladder(*c) for c in CROSSINGS]
    white += [line((50.4 + 2.75 * i, 587.2), (50.4 + 2.75 * i, 593)) for i in range(24)]
    pads = [box(131.8, 588, 135, 588.9), box(152.6, 588.8, 156.4, 590), Point(163.2, 596.2).buffer(0.9, quad_segs=2), Point(166, 601.6).buffer(0.9, quad_segs=2), box(166.7, 609, 167.6, 611.6), box(131.8, 577.8, 135, 578.8), box(152.8, 578.2, 156.4, 579.2), box(172.6, 578.2, 176, 579.2), box(177.2, 609, 178.1, 611.6), box(177.8, 594.4, 178.8, 596.8)]
    # No standing before the places where cars are worked on.
    k = [line((168.5, 642.2 + i * 1.4), (169.8, 643.4 + i * 1.4), 0.16) for i in range(12)]
    yellow += k + [line((168.45, 641.8), (168.45, 659.2)), line((169.9, 641.8), (169.9, 659.2))]
    red = [LineString([(150.8, 587.75), (155.4, 589.05), (160.1, 591.85), (163.95, 595.7), (166.8, 600.1), (168, 605.4), (168.35, 641.6)]).buffer(0.12, cap_style='flat')]
    return [('brickPink', box(160, 612.2, 163.6, 619.7))] + [('white', g) for g in white] + [('yellow', g) for g in yellow] + [('pads', g) for g in pads] + [('redKerb', g) for g in red]

COSTCO = dict(models={37907886: warehouse, 225007882: station}, ground=ground, paint=paint, bare=bare)
