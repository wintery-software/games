"""
The buildings of Weat's land told by hand after photographs of them, with the ground and the things round them, and what
is known of others that no open data tells (weat_town.py). Where things are is from OpenStreetMap and NAIP, how high they are
from lidar; the photographs are only looked at.
"""
import math
import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from weat_part import IS_FIRST

from weat_fine import polygons
from weat_block import park, run, strip
from weat_costco import COSTCO

STYLE = lambda wall: run(1, '-', wall) | dict(bay='-')

# ── What is built of parts ──

def bays(w, code, wall, wide, **more):
    """A stretch of wall `w` long, of one kind of bay, each about so `wide`."""
    n = max(1, round(w / wide))
    more = {k: (v[0] * n, v[1]) if k == 'base' else [(w / max(1, round(w / v[1])), v[0])] * max(1, round(w / v[1])) if k == 'foot' else v for k, v in more.items()}
    return run(w, code * n, wall, **more)

def lid(shape, base, top, tone, edge='dark', after=(), has_parapet=False, roofs=()):
    """Something flat held up in the air, a metre thick: a deck, or a roof over nothing."""
    return dict(base=base, storeys=[0, top - 1], roof=top, masses=[(shape, top)], strips=[], roofs={top: list(roofs)}, style=STYLE(edge), is_lid=True, has_parapet=has_parapet, plain=tone, after=list(after))

def rail(points, y, base, tone='rust', gap=2.0):
    """A rail along a deck's edge: a post now and then, a bar along the top, and thinner ones under it."""
    def lay(fine, cells, model, high, tools):
        for a, b in zip(points, points[1:]):
            l = math.dist(a, b)
            turn = math.atan2(b[1] - a[1], b[0] - a[0])
            at = lambda d: (a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l)
            def under(x, z):
                for i, k in ((0, 0), (0.7, 0), (-0.7, 0), (0, 0.7), (0, -0.7)):
                    X, Z = math.floor(x + i), math.floor(z + k)
                    if cells[X, Z, base + y - 1] >> 11: return (X, base + y - 1, Z)
            for i in range(int(l / gap) + 1):
                p = at(min(l, i * gap))
                if u := under(*p): fine.box(*p, base + y, 0.09, 0.09, 1.05, tone, turn, u)
            n = max(1, math.ceil(l / 8))
            for i in range(n):
                p = at((i + 0.5) * l / n)
                if not (u := under(*p)): continue
                fine.box(*p, base + y + 1.0, l / n, 0.12, 0.09, tone, turn, u)
                for h in (0.2, 0.45, 0.7): fine.box(*p, base + y + h, l / n, 0.04, 0.04, tone, turn, u)
    return lay

def pillars(spots, foot, top, value=('steel', 0, 'pillar')):
    def lay(fine, cells, model, high, tools):
        for x, z in spots:
            c = cells[math.floor(x), math.floor(z)]
            y0, y1 = model['base'] + foot, model['base'] + top
            if not c[y0:y1].any(): c[y0:y1] = tools['cell'](*value)
    return lay

def steps(x0, x1, z0, z1, high, way, tone='bay'):
    """Steps, solid under each: `way` is where they go up to ('+x', '-x', '+z' or '-z'), half a metre to each."""
    def lay(fine, cells, model, _, tools):
        base = model['base']
        for x in range(x0, x1):
            for z in range(z0, z1):
                i = dict(zip(('+x', '-x', '+z', '-z'), (x - x0, x1 - 1 - x, z - z0, z1 - 1 - z)))[way] + 1
                n = (x1 - x0) if 'x' in way else (z1 - z0)
                h = min(2 * high, math.ceil(i * 2 * high / n))
                c = cells[x, z]
                v = fine.tones.cells[tone]
                c[base:base + high] = 0
                c[base:base + h // 2] = v
                if h % 2: c[base + h // 2] = v | 1 << 6
    return lay

def machines(spots, y):
    """What stands on a roof: (x, z, wide, deep, high[, tone[, fans across]])."""
    def lay(fine, cells, model, high, tools):
        for x, z, w, d, h, *more in spots:
            X, Z = math.floor(x), math.floor(z)
            at = (X, model['base'] + y - 1, Z)
            tone, fans = (*more, 'unit', 1)[:2] if len(more) != 1 else (more[0], 0)
            fine.box(x, z, model['base'] + y, w, d, h, tone, 0, at)
            for i in range(fans): fine.box(x + (i - (fans - 1) / 2) * w / fans, z, model['base'] + y + h, min(w / fans, d) * 0.62, min(w / fans, d) * 0.62, 0.12, 'fan', 0, at)
    return lay

def screen(x0, z0, x1, z1, y, h=2.2, tone='screen'):
    """A screen round machines on a roof."""
    out = []
    for a, b in (((x0, z0), (x1, z0)), ((x0, z1), (x1, z1)), ((x0, z0), (x0, z1)), ((x1, z0), (x1, z1))):
        l = math.dist(a, b)
        n = max(1, math.ceil(l / 12))
        for i in range(n):
            x, z = a[0] + (b[0] - a[0]) * (i + 0.5) / n, a[1] + (b[1] - a[1]) * (i + 0.5) / n
            out.append((x, z, l / n if b[0] > a[0] else 0.16, l / n if b[1] > a[1] else 0.16, h, tone))
    return machines(out, y)

def umbrellas(spots, tone='canvas'):
    """Where one sits in the shade: a table under a square of canvas."""
    def lay(fine, cells, model, high, tools):
        for i, (x, z) in enumerate(spots):
            at = (math.floor(x), model['base'] - 1, math.floor(z))
            y = at[1] + (0.5 if (cells[at[0], at[2], at[1]] >> 6) & 7 == 1 else 1)
            turn = (i * 37 % 90) * math.pi / 180
            fine.box(x, z, y, 0.07, 0.07, 2.5, 'metal', 0, at)
            fine.box(x, z, y + 0.7, 0.95, 0.95, 0.06, 'timber', turn, at)
            fine.box(x, z, y + 2.35, 2.3, 2.3, 0.1, tone, turn, at)
            fine.box(x, z, y + 2.45, 1.3, 1.3, 0.14, tone, turn, at)
    return lay

def trees(spots, h=5.5, r=1.8, look=0):
    def lay(fine, cells, model, high, tools):
        for i, (x, z) in enumerate(spots):
            c = cells[math.floor(x), math.floor(z)]
            if not c[model['base']:].any(): c[model['base']] = tools['tree'](h + (i * 7 % 5 - 2) * 0.35, r, 'tree') | look << 9
    return lay

def parked(rows, floors, seed):
    """Cars in the stalls of a garage: rows (from, to, which way they stand, how full), on each of its floors."""
    def lay(fine, cells, model, high, tools):
        rng = np.random.default_rng(seed)
        for f in floors:
            for (x0, z0), (x1, z1), way, full in rows:
                l = math.hypot(x1 - x0, z1 - z0)
                n = int(l / 2.7)
                for i in range(n):
                    if rng.random() > full: continue
                    d = (i + 0.5) / n
                    park(cells, x0 + (x1 - x0) * d, z0 + (z1 - z0) * d, math.radians(way + (180 if rng.random() < 0.25 else 0)), int(rng.choice(8, p=[0.24, 0.17, 0.14, 0.14, 0.12, 0.05, 0.06, 0.08])) | (8 if rng.random() < 0.48 else 0), tools, model['base'] + f)
    return lay

# ── Coleman Highline ──

WHITE, DARK = 'wallWhite', 'frame'

def highline(p, base, about):
    """The offices round the court: glass with dark blades over a foot of white concrete, a walk along the top of that."""
    foot = Polygon([(727.1, 463.8), (727.1, 371.2), (860, 370.6), (860, 409.7), (854.5, 409.7), (854.5, 413.4), (840.9, 413.4), (840.9, 411.0), (826.1, 411.1), (826.1, 413.4), (773.4, 413.4), (773.4, 440.1), (769.9, 440.1), (769.9, 463.6)])
    north = Polygon([(727.1, 371.2), (853.4, 370.63), (853.4, 385.2), (860, 385.2), (860, 409.7), (727.1, 409.9)])
    west = Polygon([(727.1, 399), (767.5, 399), (767.5, 463.611), (727.1, 463.8)])
    grid = dict(base=('r', WHITE), low=3)
    court = dict(foot=('r', 9.0), low=2, base=('r', WHITE))
    strips = [
        # Along the avenue, and along the street at the other end.
        strip((860, 370.6), (727.1, 371.2), [bays(16, 'v', DARK, 2.0), bays(55.2, 'f', DARK, 4.6, **grid), run(4.6, 'f', DARK, base=('D', WHITE), low=3), bays(57.1, 'f', DARK, 4.6, **grid)]),
        strip((727.1, 371.2), (727.1, 463.8), [bays(78, 'f', DARK, 4.6, **grid), bays(14.6, 'v', DARK, 2.0)]),
        strip((727.1, 463.8), (769.9, 463.6), [bays(40.4, 'v', DARK, 2.0), bays(2.4, '-', WHITE, 3)]),
        strip((860, 409.7), (860, 370.6), [bays(39, 'v', DARK, 2.0)], 7),
        # Round the court.
        strip((773.4, 413.4), (854.5, 413.4), [bays(39.6, 'f', DARK, 3.6, **court), run(3.6, 'f', DARK, base=('D', WHITE)), bays(37.9, 'f', DARK, 3.6, **court)]),
        strip((773.4, 463.6), (773.4, 413.4), [bays(18, 'f', DARK, 3.6, **court), run(3.6, 'f', DARK, base=('D', WHITE)), bays(28.6, 'f', DARK, 3.6, **court)], 7),
    ]
    fans = [(788.5 + i * 6.4, 387.3, 4.6, 4.6, 1.6, 'unit', 1) for i in range(7)] + [(788.5 + i * 6.4, 394.0, 4.6, 4.6, 1.6, 'unit', 1) for i in range(5)]
    roof19 = [(731.5, 383, 5.4, 2.4, 1.8, 'unit', 3), (731.5, 387.6, 5.4, 2.4, 1.8, 'unit', 3), (732.4, 395.4, 8.4, 3.4, 1.7, 'unit', 3), (745, 385, 5, 4, 1.4, 'unit', 1), (833, 393, 3, 3, 2.2, 'unit', 1), (756, 376, 22, 5, 0.8, 'unit', 0)]
    roof28 = [(731.5, 407.5, 9, 7, 2.4, 'unit', 0), (731.5, 417, 7, 7, 2.2, 'unit', 0), (743, 404.4, 5.4, 2.4, 1.8, 'unit', 3), (743, 408.4, 5.4, 2.4, 1.8, 'unit', 3), (733, 450, 7, 6, 1.8, 'unit', 2), (745, 456.6, 10, 2, 0.8, 'unit', 0)]
    beds = [box(776, 411.6, 824, 412.6), box(843, 411.2, 853, 412.6), box(770.9, 415, 772.4, 437)]
    model = dict(base=base, storeys=[0, 3, 6, 10, 15, 19, 23], roof=19, masses=[(foot, 6), (north, 19), (west, 28)], strips=strips, roofs={6: [('deck', foot), *[('bed', b) for b in beds]]}, style=STYLE(WHITE), plain='roof', after=[
        machines(fans, 19), screen(784.6, 383.6, 829.6, 398.2, 19), machines(roof19, 19), machines(roof28, 28), screen(727.9, 401.2, 751, 422.6, 28),
        steps(770, 773, 440, 452, 6, '-z'), steps(827, 839, 411, 413, 6, '-x'),
        umbrellas([(811.5 + 3 * i, 418.4) for i in range(9)] + [(789.5 + 3.1 * i, 424.6 + 0.85 * i) for i in range(8)] + [(820.6, 440 + 3.1 * i) for i in range(7)] + [(797.8, 451 + 3.1 * i) for i in range(3)] + [(803.8, 451 + 3.1 * i) for i in range(3)] + [(786.6 + 3.3 * i, 460.2) for i in range(4)] + [(822.4 + 3.2 * i, 434.8 + 0.8 * i) for i in range(7)]),
        umbrellas([(790.5, 418.6), (794, 419.2), (799.5, 418.6), (808.5, 418.6)], 'peach'),
        trees([(783, 420.6), (793, 421), (801.5, 421), (811, 421), (820.3, 421), (829, 421), (784.8, 427), (788.6, 432), (792.6, 436.8), (797.4, 440.8), (805.6, 441.6), (810.6, 437.8), (815, 433.6), (820, 430), (824.2, 426)], 5.5, 2.0),
        trees([(803.4, 436), (833, 427), (839, 429), (830.6, 432.6), (836, 434.4), (842, 436), (808, 449.6), (811.6, 454), (815, 451)], 6.5, 2.2, 1),
    ])
    # The walk on from it, over the court's far side and across to where the cars are.
    walk = Polygon([(767.9, 463.6), (769.9, 463.6), (769.9, 462.4), (864.7, 462.2), (864.7, 468.0), (786.2, 468.9), (786.2, 465.8), (772.2, 465.8), (772.2, 507.0), (768.2, 507.0)]).buffer(0)
    under = [(x, z) for x in range(778, 866, 10) for z in (463.5, 467.2) if x > 786 or z < 465] + [(x, z) for z in range(472, 506, 8) for x in (768.6, 771.6)]
    deck = lid(walk, base, 6, 'deck', 'rust', [pillars(under, 0, 5), rail([(770.2, 462.5), (864.5, 462.4), (864.5, 467.9)], 6, base), rail([(786, 466), (772.1, 466), (772.1, 506.5)], 6, base), rail([(768.4, 464.2), (768.4, 506.5)], 6, base)], roofs=[('bed', box(790, 462.9, 860, 463.9))])
    return [model, deck]

def pavilion(p, base, about):
    """A room of glass under a thin roof that reaches out over it."""
    room = Polygon([(847.4, 427.2), (861, 427), (861.4, 456.4), (848, 456.6)])
    x0, z0, x1, z1 = room.bounds
    walls = [strip(a, b, [bays(math.dist(a, b), 'g', DARK, 2.8)]) for a, b in (((861, 427), (847.4, 427.2)), ((848, 456.6), (861.4, 456.4)))]
    walls += [strip((847.4, 427.2), (848, 456.6), [bays(10, 'g', DARK, 2.8), run(3, 'D', DARK), bays(16, 'g', DARK, 2.8)]), strip((861.4, 456.4), (861, 427), [bays(13, 'g', DARK, 2.8), run(3, 'D', DARK), bays(6, 'g', DARK, 2.8), bays(7, '-', 'planter', 7)])]
    glass = dict(base=base, storeys=[0], roof=4, masses=[(room, 4)], strips=walls, roofs={}, style=STYLE(DARK), plain='roofPad', is_hall=True, no_stairs=True, has_parapet=False, after=[])
    corners = [(x, z) for x in (846, 862) for z in (426, 434, 442, 450, 457.6)]
    return [glass, lid(p, base, 5, 'roofPad', DARK, [pillars(corners, 0, 4)])]

def commons(p, base, about):
    """Where those who work there eat and train: two low storeys and a high one, open to the walk along it."""
    q = Polygon([(786.2, 469.1), (864.7, 468.2), (865.3, 496.0), (786.2, 496.6)])
    white = dict(base=('r', WHITE), low=2)
    walls = [
        strip((864.7, 468.2), (786.2, 469.1), [bays(24, 'g', DARK, 3.4, **white), run(3.4, 'D', DARK, base=('r', WHITE)), bays(24, 'g', DARK, 3.4, **white), run(3.4, 'D', DARK, base=('D', WHITE)), bays(23.7, 'g', DARK, 3.4, **white)]),
        strip((786.2, 469.1), (786.2, 496.6), [bays(27.5, 'g', DARK, 3.4, base=('r', 'rust'), low=2)]),
        strip((786.2, 496.6), (865.3, 496.0), [bays(30, 'w', WHITE, 3.8), bays(8, 'd', WHITE, 4), bays(41, 'w', WHITE, 3.8)]),
        strip((865.3, 496.0), (864.7, 468.2), [bays(27.8, 'g', DARK, 3.4, **white)]),
    ]
    return [dict(base=base, storeys=[0, 3, 6], roof=10, masses=[(q, 10)], strips=walls, roofs={}, style=STYLE(WHITE), plain='roof', after=[screen(815, 488, 832, 495, 10, 1.6), machines([(819, 491.5, 5, 3, 1.4, 'unit', 2), (827, 491.5, 6, 3, 1.4, 'unit', 3)], 10)])]

def plant(p, base, about):
    """The engines of it all, behind a wall, and their store beside them."""
    yard, store = box(741.6, 468.1, 751.4, 486.6), Polygon([(751.4, 468), (764, 467.8), (764.3, 494.8), (751.4, 495)])
    return [dict(base=base, storeys=[0, 3], roof=6, masses=[(yard.union(store), 3), (store, 6)], strips=[
        strip((764.3, 494.8), (764, 467.8), [bays(27, '-', WHITE, 4.5)]), strip((751.4, 495), (764.3, 494.8), [run(8.6, 'dd', WHITE), run(1.1, '-', WHITE), run(2.2, 'D', WHITE), run(1, '-', WHITE)]),
        strip((741.6, 468.1), (741.6, 486.6), [bays(18.5, 'l', 'wallSlate', 4.6)])], roofs={}, style=STYLE(WHITE), plain='roofGrey', is_hall=True, no_stairs=True,
        after=[machines([(746.5, 471.5, 7, 2.6, 1.8, 'unit', 3), (746.5, 476, 7, 2.6, 1.8, 'unit', 3), (746.5, 481.5, 6, 3, 1.5, 'unit', 2)], 3)])]

def structure4(p, base, about):
    """Parking Structure 4: five floors of cars behind bands of pale concrete, and a roof of panels to the sun over the last."""
    body = Polygon([(723.1, 508.2), (884.5, 507.0), (884.5, 511.6), (887.7, 511.6), (888.1, 581.8), (736.8, 582.7), (736.8, 566.7), (723.3, 566.5)])
    tower = box(726.5, 570, 736.8, 582)
    C = 'stucco'
    def side(l, gates=()):
        """Bays open at every floor, with a whole slab of wall now and then; `gates`: which are ways in."""
        n = round(l / 9.4)
        code = ''.join('-' if n > 5 and i in (1, n - 2) else 'o' for i in range(n))
        return run(l, code, C, foot=[(l / n, 'G' if i in gates else code[i]) for i in range(n)] if gates else None)
    strips = [
        strip((884.5, 507.0), (723.1, 508.2), [side(161.4)]), strip((723.1, 508.2), (723.3, 566.5), [side(58.3, (4, 5))]),
        strip((736.8, 582.7), (888.1, 581.8), [side(151.3, (6, 7))]), strip((888.1, 581.8), (887.7, 511.6), [side(70.2, (4, 5))]),
        strip((736.8, 566.7), (736.8, 582.7), [run(16, '-', C)]), strip((723.3, 566.5), (736.8, 566.7), [run(13.5, 'o', C)]),
        strip((726.5, 570), (726.5, 582), [run(12, 'lll', 'charcoal')], 1.5), strip((726.5, 582), (736.8, 582), [run(10.3, 'll', 'charcoal')], 1.5), strip((736.8, 570), (726.5, 570), [run(10.3, 'll', 'charcoal')], 1.5),
    ]
    rows = []
    for k, z in enumerate((511.6, 527.2, 531.6, 545.4, 549.8, 561.0)):
        rows.append(((726, z), (884, z), 0 if k % 2 else 180, 0.42 if k in (0, 5) else 0.1))
    rows.append(((740, 579), (884, 579), 0, 0.45))
    model = dict(base=base, storeys=[0, 3, 6, 9], roof=12, masses=[(body, 12), (tower, 15)], strips=strips, roofs={}, style=STYLE(C), plain='bay', bay=9.4, after=[parked(rows, [0, 3, 6, 9, 12], 4)])
    # The panels, on their posts.
    top = Polygon([(722.2, 505.6), (888.6, 504.8), (888.9, 583.4), (735.6, 584), (735.6, 567.6), (722.2, 567.6)])
    posts = [(x, z) for x in (725, 736, 747, 759, 770, 782, 792, 802, 814, 825, 837, 849, 860, 872, 884) for z in (510, 529, 547, 564, 580) if x > 737 or z < 566]
    def panels(fine, cells, model, high, tools):
        y = base + 16.12
        for x0, x1 in ((722.2, 803.2), (804, 888.9)):
            fine.slope(top.intersection(box(x0, 500, x1, 590)), lambda u, v: (u, y + (v - 504) * 0.004, v), 'solar', lambda x, z: next(((X, base + 15, Z) for i, k in ((0, 0), (0.8, 0), (-0.8, 0), (0, 0.8), (0, -0.8)) for X, Z in [(math.floor(x + i), math.floor(z + k))] if cells[X, Z, base + 15]), None), tile=3)
    return [model, lid(top, base, 16, 'roofGrey', 'charcoal', [pillars(posts, 12, 15), panels]), *ramp(base)]

def ramp(base):
    """The way up to its third floor from outside: a long slope, and round to the building at the top."""
    level = Polygon([(887.9, 511.7), (904.2, 511.7), (904.4, 523.4), (887.9, 523.4)])
    slope = box(895, 523, 904, 582)
    def lay(fine, cells, model, high, tools):
        height = lambda z: 6 * (582 - z) / 59
        tone = fine.tones.cells
        for z in range(523, 582):
            h = math.floor(height(z + 1) * 2) / 2
            for x in range(895, 904):
                c = cells[x, z]
                y = base + math.ceil(h)
                low = base if h < 2.6 else y - 1
                c[base:base + 8] = 0
                if h <= 0: continue
                c[low:y] = tone['pale']
                if h % 1: c[y - 1] = tone['pale'] | 1 << 6
        for z in range(526, 556, 8):
            for x in (896, 902):
                c = cells[x, z]
                y = int(np.flatnonzero(c[base:base + 8])[0]) + base
                c[base:y] = tools['cell']('concrete', 2, 'pillar')
        under = lambda x, z: next(((X, int(np.flatnonzero(cells[X, Z] >> 11)[-1]), Z) for X, Z in [(min(903, max(895, math.floor(x))), min(581, max(523, math.floor(z))))] if cells[X, Z, base:base + 8].any()), None)
        fine.slope(box(895, 0, 904, 59), lambda u, v: (u, base + height(582 - v) + 0.08, 582 - v), 'pale', under, grid=6)
        # Its walls, inside and out.
        for x, sign in ((895, -1), (904, 1)):
            for q, way in ((x, sign), (x - sign * 0.3, -sign)):
                fine.slope(Polygon([(0, -0.9), (59, 5.1), (59, 7.0), (0, 1.0)]) if way == sign else Polygon([(0, 0), (59, 6), (59, 7.0), (0, 1.0)]), lambda u, v, q=q: (q, base + max(0, v), 582 - u), 'stucco', under, out=(way, 0, 0), grid=8)
            fine.slope(box(0, 0, 0.3, 59), lambda u, v, x=x, sign=sign: (x - sign * u, base + height(582 - v) + 1.0, 582 - v), 'stucco', under, grid=8)
    return [lid(level, base, 6, 'pale', 'stucco', [pillars([(896, 513), (903, 513), (903, 521), (896, 521), (889, 513), (889, 521)], 0, 5, ('concrete', 2, 'pillar')), lay], has_parapet=False)]

# ── By the railway ──

def roof(a, b, half, eave, rise, tile, trim='cream', hips=(False, False), over=0.5, ends=None, gable=None):
    """A roof along the line from `a` to `b`, reaching `half` to each side of it (weat_town.roof_over)."""
    from weat_town import roof_over
    turn = math.atan2(b[1] - a[1], b[0] - a[0])
    c, s = math.cos(turn), math.sin(turn)
    u0, u1, v = a[0] * c + a[1] * s, b[0] * c + b[1] * s, -a[0] * s + a[1] * c
    lay = roof_over(dict(turn=turn), dict(at=(u0, u1, v - half, v + half), is_along=True, eave=eave, rise=rise, hips=hips), eave, (gable or trim, None, trim), tile, over, ends)
    return lay

def depot(p, base, about):
    """The old depot: brown boards with yellow round its windows, under eaves held by brackets."""
    B, Y = 'board', 'trimYellow'
    west, east = box(515.6, 851.7, 530.3, 859.9), box(530.3, 851.4, 581.2, 862.6)
    s_ = lambda l, code: run(l, code, B, trim=Y)
    strips = [
        strip((515.6, 851.7), (515.6, 859.9), [s_(8.2, 's-s')]),
        strip((515.6, 859.9), (530.3, 859.9), [s_(14.7, 'sDss')]), strip((530.3, 862.6), (581.2, 862.6), [s_(50.9, 's-D-l--l--l--l-s')]),
        strip((581.2, 862.6), (581.2, 851.4), [s_(11.2, 's-s')]),
        strip((581.2, 851.4), (530.3, 851.4), [s_(50.9, 's-l--l--l--l-D-ss')]), strip((530.3, 851.7), (515.6, 851.7), [s_(14.7, 'ssDs')]),
    ]
    arms = []
    for x0, x1, z0, z1 in ((516.4, 529.5, 851.7, 859.9), (531.2, 580.4, 851.4, 862.6)):
        n = round((x1 - x0) / 3.3)
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            for z, k in ((z0, -1), (z1, 1)): arms.append((x, z, k))
    def brackets(fine, cells, model, high, tools):
        for x, z, k in arms:
            at = (math.floor(x), base + 4, math.floor(z - k * 0.6))
            for d, y, l in ((1.05, 4.75, 1.9), (0.75, 4.45, 1.3), (0.45, 4.15, 0.8)): fine.box(x, z + k * d * 0.95, base + y, 0.13, l, 0.16, Y, 0, at)
    from weat_block import sign
    return [dict(base=base, storeys=[0], roof=6, masses=[(west.union(east), 6)], outline=west.union(east), strips=strips, roofs={}, style=run(1, '-', B, trim=Y) | dict(bay='-'), plain='roofDark', is_hall=True, no_stairs=True, has_parapet=False, is_pitched=True, gable=B, after=[
        roof((530.3, 857.0), (581.2, 857.0), 5.6, 6, 3.1, 'shingleBrown', Y, over=2.2, ends=1.1, gable=B), roof((515.6, 855.8), (531, 855.8), 4.1, 6, 2.25, 'shingleBrown', Y, over=2.2, ends=1.1, gable=B), brackets,
        lambda fine, cells, model, high, tools: sign(fine, 'SANTA CLARA', 515.6, 855.8, base + 4.1, model, 0.1)])]

def tower(p, base, about):
    """Where the points were set from: a room of windows over a small yellow house."""
    Y = 'boardYellow'
    c = list(p.exterior.coords)
    sides = [((a, b) if Polygon([a, b, p.centroid]).exterior.is_ccw is False else (b, a)) for a, b in zip(c, c[1:])]
    sides = [(a, b) if not p.contains(Point((a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.05, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.05)) else (b, a) for a, b in sides]
    walls = [strip(a, b, [run(1, 'g', 'trimWood', base=('-s-' if i % 2 else '-s-D', Y), low=1, trim='cream')]) for i, (a, b) in enumerate(sides)]
    for w, (a, b) in zip(walls, sides): w['bays'] = strip(a, b, [run(1, 'ggg', 'trimWood', base=('s-s' if math.dist(a, b) > 7 else '-s-', Y), low=1, trim='cream')])['bays']
    m = p.centroid
    a, b = ((c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2), ((c[2][0] + c[3][0]) / 2, (c[2][1] + c[3][1]) / 2)
    half = math.dist(c[0], c[1]) / 2
    if math.dist(a, b) < half * 2: a, b, half = ((c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2), ((c[3][0] + c[0][0]) / 2, (c[3][1] + c[0][1]) / 2), math.dist(c[1], c[2]) / 2
    return [dict(base=base, storeys=[0, 3], roof=6, masses=[(p, 6)], strips=walls, roofs={}, style=STYLE(Y), plain='roofDark', has_parapet=False, is_pitched=True, after=[roof(a, b, half, 6, 1.8, 'shingleBrown', 'trimWood', (True, True), 0.9)])]

def shelter(p, base, about):
    """A roof on the platform: a post in the middle, and a slope to each side."""
    x0, z0, x1, z1 = p.bounds
    z = (z0 + z1) / 2
    spots = [(x, z) for x in np.linspace(x0 + 2, x1 - 2, max(2, round((x1 - x0) / 5)))]
    return [lid(box(x0, z0, x1, z1), base, 4, 'roofDark', 'rose', [pillars(spots, 0, 3, ('brick', 0, 'pillar')), roof((x0, z), (x1, z), (z1 - z0) / 2, 4, 0.9, 'ribGrey', 'grey', over=0.5)])]

def control(p, base, about):
    """The airport's tower: a white shaft, and over it the room of dark glass all planes are seen from."""
    m = p.centroid
    ring = lambda r: Polygon([(m.x + r * math.cos((i + 0.5) * math.pi / 4), m.y + r * math.sin((i + 0.5) * math.pi / 4)) for i in range(8)])
    shaft = dict(base=base, storeys=[0, 4, 8, 12, 16, 20, 23, 26], roof=29, masses=[(ring(4.0), 29)], strips=[], roofs={}, style=run(1, '-', DARK, base=('-', WHITE), low=6) | dict(bay='g'), plain='roofGrey', bay=3.4, has_parapet=False, after=[machines([(m.x, m.y, 2.4, 2.4, 1.2, 'unit', 0), (m.x + 0.6, m.y, 0.14, 0.14, 5, 'metal', 0)], 30)])
    ribs = lambda fine, cells, model, high, tools: [fine.box(m.x + 4.1 * math.cos(i * math.pi / 4), m.y + 4.1 * math.sin(i * math.pi / 4), base + y, 0.5, 0.9, h, 'wallGrey', i * math.pi / 4, (math.floor(m.x + 3.2 * math.cos(i * math.pi / 4)), base + int(y) + 1, math.floor(m.y + 3.2 * math.sin(i * math.pi / 4)))) for i in range(8) for y, h in ((0, 11.5), (11.5, 11.3))]
    shaft['after'].append(ribs)
    hole = ring(3.2)
    return [shaft, lid(ring(5.3).difference(hole), base, 23, 'roofPad', WHITE, [rail(list(ring(5.0).exterior.coords), 23, base, 'metal')]), lid(ring(4.9), base, 30, 'roofGrey', WHITE, [shaft['after'].pop(0)])]

def highline_ground():
    """What lies on the court and round it (each over those before)."""
    at = lambda *p: Polygon(p)
    path = lambda w, *p: LineString(p).buffer(w, cap_style='flat', join_style='mitre')
    out = [('plaza', at((769, 413), (853.6, 413), (846, 425), (846, 459), (865, 459), (865, 469), (786, 469), (786, 503), (736, 503), (736, 466), (769, 466)))]
    out += [('walk', path(1.6, (775.4, 414), (775.4, 461.5))), ('walk', path(1.6, (774, 460.6), (864, 460.6))), ('walk', path(1.4, (774, 415.6), (853, 415.2)))]
    out += [('deck', at((787, 417.4), (831, 417.4), (827, 424), (814.4, 432), (787.4, 425.6)))]
    out += [('turf', at((822.0, 438.0), (843.6, 443.8), (838.5, 459.2), (822.1, 459.2))), ('turf', at((779.1, 433.7), (781.7, 433.6), (790.6, 450.2), (797.5, 450.0), (797.6, 459.4), (779.2, 459.3))), ('turf', box(772.5, 466.6, 779.3, 480.7)), ('turf', box(772.5, 483.8, 779.4, 494.8)), ('turf', at((855.3, 416.3), (874.6, 415.7), (876, 423.6), (855, 423.9)))]
    out += [('path', at((812.4, 445.4), (821, 437.4), (822, 438), (822, 459.4), (815.4, 459.4), (814.2, 451.6))), ('path', at((820.9, 433.8), (844.4, 440.2), (843.4, 443.6), (820, 437.2))), ('pale', at((781.7, 433.6), (786.4, 433.8), (797.5, 450), (790.6, 450.2)))]
    for g in (at((831.3, 424), (844.8, 423.9), (844.6, 440.1), (820.9, 433.8)), at((787.7, 425.9), (814.2, 432.2), (803.2, 440.9), (801.6, 433.5), (795.9, 433.7)), at((805.3, 448.5), (808.1, 445.8), (814, 451.9), (814.1, 459.1), (805.3, 459.3))): out += [('kerb', g), ('bed', g.buffer(-0.2))]
    return out

NEAR = dict(
    # What a building is, where the map does not say.
    kinds={},
    # Its colours: its wall, its foot, its trim.
    tones={},
    # What a roof that slopes is laid with.
    tiles={},
    models={941651813: highline, 1075452741: pavilion, 941651814: commons, 1075452749: plant, 997047340: structure4,
        95542838: depot, 368341771: tower, 614129592: control, 353731031: shelter, 353731032: shelter, 353731034: shelter, 407637623: shelter, 407637624: shelter, 407637625: shelter, **COSTCO['models']},
    # What lies on the ground, over what the map has.
    ground=[*highline_ground(), *COSTCO['ground']()],
    # What is painted on that, and where nothing else is.
    paint=COSTCO['paint'](), bare=COSTCO['bare'](),
    gone=(),
)
# (All of it is told by hand, and lies in the first part.)
if not IS_FIRST: NEAR = dict(kinds={}, tones={}, tiles={}, models={}, ground=[], paint=[], bare=Polygon(), gone=())
