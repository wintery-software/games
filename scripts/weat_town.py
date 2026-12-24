"""All of Weat's land drawn finely (weat_fine.py) but for the block told by hand (weat_block.py): what covers its ground
with its true edges, the lines on its streets, and its buildings.

What is measured or mapped: where each thing is and its shape (OpenStreetMap), how high each part of a roof is, what
stands on it and how it slopes (USGS lidar, 2020), and what covers the ground and the roofs (USDA NAIP, 2024). What no
open data tells, a wall's windows, doors and colour, is by rule, of what kind of building it is; but for those in
weat_near.py, which are told by hand after photographs of them.
"""
import math
from collections import defaultdict
import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

import weat_smooth
from weat_fine import SIZE, coverage, ease, polygons
from weat_block import ladder, rough, run, strip
from weat_part import IS_FIRST, IS_PAVED, PAD, PART, risen

# The photograph and the roofs' heights are kept so many to a metre.
K = 2
LAND = box(0, 0, SIZE, SIZE)
BUILT, WET = 'building', 'swimming_pool'

# ── What covers the ground ──

# What the photograph alone tells, each over those before it (its edge is one line with theirs).
WILD = ['apron', 'lot', 'pale', 'ballast', 'dust', 'dirt', 'dry', 'scrub', 'lawn']

def wild(photo, areas, nd):
    """What the ground looks to be of from the air, where the map does not say: a shape for each of WILD."""
    from contourpy import contour_generator, FillType
    red, green, blue, near = (photo[..., i].astype(np.float32) for i in range(4))
    ndvi = nd.gaussian_filter((near - red) / (near + red + 1), 1.6)
    bright = nd.gaussian_filter((red + green + blue) / 3, 1.6)
    warm = nd.gaussian_filter(red - blue, 2)
    at = {n: i for i, n in enumerate(WILD)}
    pick = np.select([ndvi > 0.2, ndvi > 0.1, (warm > 30) & (bright > 120), (warm > 20) & (bright > 100), (warm > 12) & (bright > 120), bright > 178, bright > 122], [at[k] for k in ('lawn', 'scrub', 'dry', 'dirt', 'dust', 'pale', 'apron')], at['lot'])
    paved = np.isin(pick, [at[k] for k in ('apron', 'lot', 'pale', 'dust')])
    for t, g, _ in areas:
        if t.get('landuse') == 'railway':
            s, c = coverage(affinity.scale(g.intersection(LAND), K, K, origin=(0, 0)), 2, SIZE * K)
            m = np.zeros_like(paved)
            m[s] = c > 0.5
            pick[m & paved] = at['ballast']
    # As most of it is round each place; and no patch smaller than a few metres.
    n = np.stack([nd.uniform_filter((pick == i).astype(np.float32), 7) for i in range(len(WILD))])
    pick = n.argmax(0)
    for _ in range(2):
        for i in range(len(WILD)):
            parts, many = nd.label(pick == i)
            small = np.bincount(parts.ravel(), minlength=many + 1) < 40 * K * K
            small[0] = False
            gone = small[parts]
            if gone.any():
                near_ = nd.distance_transform_edt(gone, return_distances=False, return_indices=True)
                pick = pick[tuple(near_)]
    out = []
    grid = (np.arange(-1, SIZE * K + 1) + 0.5) / K
    for i, name in enumerate(WILD):
        if not i: out.append((name, LAND)); continue
        f = np.pad(nd.gaussian_filter((pick >= i).astype(np.float32), 2.6), 1, mode='edge')
        shapes, holes = contour_generator(grid, grid, f.T, fill_type=FillType.OuterOffset).filled(0.5, 2)
        found = []
        for p, o in zip(shapes, holes):
            rings = [p[a:b] for a, b in zip(o, o[1:])]
            found.append(Polygon(rings[0], rings[1:]).simplify(0.22))
        out.append(('plaza' if IS_PAVED and name in ('dust', 'dirt', 'dry') else name, unary_union([g.buffer(0) for g in found])))
    return out

SPLIT = 32
def split(g):
    """A large shape in pieces, for each to be looked at only near where it is."""
    out = []
    for p in polygons(g):
        x0, z0, x1, z1 = p.bounds
        if x1 - x0 < SPLIT * 2 and z1 - z0 < SPLIT * 2: out.append(p); continue
        shapely.prepare(p)
        for x in range(int(x0 // SPLIT) * SPLIT, int(x1) + 1, SPLIT):
            for z in range(int(z0 // SPLIT) * SPLIT, int(z1) + 1, SPLIT):
                b = box(x, z, x + SPLIT, z + SPLIT)
                if p.contains(b): out.append(b)
                elif p.intersects(b): out += polygons(p.intersection(b))
    return out

def ground(town, photo, nd):
    """What lies where, each over those before it (a name and a shape)."""
    ways, areas, nodes, width_of = town['ways'], town['areas'], town['nodes'], town['width_of']
    layers = wild(photo, areas, nd)
    put = lambda name, g: layers.append((name, g))
    all_of = lambda gs: unary_union(list(gs))
    is_up = lambda t: t.get('bridge') == 'yes'
    roads = [(t, g) for t, g, _ in ways if (t.get('highway') == 'service' or t.get('highway') in town['WIDE']) and not is_up(t) and not t.get('tunnel')]
    # Runways and where aeroplanes stand.
    air = all_of([g for t, g, _ in areas if t.get('aeroway') == 'apron'] + [g.buffer({'taxiway': 9, 'taxilane': 6, 'runway': 23}[t['aeroway']]) for t, g, _ in ways if t.get('aeroway') in ('taxiway', 'taxilane', 'runway')])
    put('apron', air)
    # Where it is kept green.
    greens = [(t, g) for t, g, _ in areas if (t.get('landuse') in ('grass', 'flowerbed') or t.get('leisure') in ('park', 'garden', 'pitch') or t.get('natural') in ('grassland', 'scrub')) and BUILT not in t]
    lush = all_of([g for n, g in layers if n in ('scrub', 'lawn')][:1])
    beds = []
    for t, g in greens:
        kind = 'bed' if t.get('natural') == 'scrub' or t.get('landuse') == 'flowerbed' else 'lawn'
        if t.get('surface') in ('artificial_turf', 'tartan', 'asphalt', 'concrete'): put('turf' if t['surface'] == 'artificial_turf' else 'lot', g)
        elif kind == 'bed': put('mulch', g); put('bed', g.intersection(lush.buffer(0.4)))
        else: put('dry', g); put(kind, g.intersection(lush.buffer(0.4)))
        beds.append(g)
    beds = all_of(beds)
    # Where cars stand, whatever the trees over it look like from the air.
    lots = [g for t, g, _ in areas if (t.get('amenity') == 'parking' and t.get('parking') in (None, 'surface', 'street_side') or t.get('amenity') == 'parking_space') and BUILT not in t]
    aisles = [g.buffer(8.4, cap_style='flat') for t, g in roads if t.get('service') == 'parking_aisle' and not t.get('layer')]
    lot = all_of(lots + aisles).buffer(0.8, join_style='mitre').buffer(-0.8, join_style='mitre').difference(beds)
    # What one walks on.
    walks, paths, squares = [], [], []
    for t, g, _ in areas:
        if t.get('highway') in ('pedestrian', 'footway') and t.get('area') == 'yes' or t.get('area:highway') == 'footway': squares.append(g)
    for t, g, _ in ways:
        if t.get('highway') in ('footway', 'pedestrian', 'steps', 'path', 'cycleway') and t.get('footway') not in ('crossing', 'access_aisle', 'traffic_island') and t.get('area') != 'yes' and not is_up(t) and not t.get('tunnel') and not t.get('indoor'):
            (paths if t.get('surface') in ('gravel', 'ground', 'fine_gravel', 'dirt') else walks).append(g.buffer(2.2 if t['highway'] == 'pedestrian' else 1.0, cap_style='square'))
    from weat_under import cleared
    dug = cleared()
    walks = [g.difference(dug) for g in walks]
    by = defaultdict(list)
    for t, g in roads:
        k = t['highway']
        by['lane' if k == 'service' else 'street' if k in ('unclassified', 'residential') else 'road'].append(g.buffer(width_of(t) / 2, cap_style='flat' if k == 'service' else 'round', quad_segs=5))
    # (Corners as wide as what turns round them.)
    round_ = lambda g, r: g.buffer(r, quad_segs=5).buffer(-r, quad_segs=5).simplify(0.04)
    service = all_of(by['lane'])
    street = round_(all_of([*by['street'], *by['road']]), 3)
    turns = round_(unary_union([service, street]), 2.4).difference(street)
    asphalt = unary_union([lot, turns, street]).buffer(0.05, join_style='mitre').buffer(-0.05, join_style='mitre').simplify(0.05)
    ballast = all_of([g for t, g, _ in ways if t.get('railway') == 'rail' and not t.get('bridge')]).buffer(2.4)
    put('ballast', ballast)
    put('path', all_of(paths))
    put('lot', lot); put('lot', turns)
    put('plaza', all_of(squares)); put('walk', all_of(walks))
    put('lot', service)
    main = all_of(by['road'])
    put('street', street); put('road', round_(main, 3).intersection(street))
    islands = [g for t, g, _ in areas if t.get('area:highway') == 'traffic_island']
    islands = all_of(islands)
    put('pale', islands)
    walked = unary_union([*walks, *squares])
    # The kerbs: along what cars drive on, but where one of them leads out of another, and where aeroplanes are.
    edge = asphalt.difference(islands).boundary.difference(unary_union([air.buffer(1), ballast.buffer(0.5), LAND.boundary.buffer(0.5)]))
    put('gutter', edge.buffer(0.4, quad_segs=1, cap_style='flat').intersection(street))
    put('kerb', edge.buffer(0.16, quad_segs=1, cap_style='flat'))
    platforms = [g for t, g, _ in areas if t.get('railway') == 'platform']
    put('walk', all_of(platforms))
    from weat_near import NEAR
    for name, g in NEAR['ground']: put(name, g)
    for t, g, _ in areas:
        if t.get('leisure') == WET and BUILT not in t: put('kerb', g.buffer(0.5)); put('pool', g)
    return layers, dict(street=street, asphalt=asphalt, walked=walked, platforms=platforms, air=air, lush=lush, roads=roads)

def painted(lines, level, platforms, town):
    """What is painted on the ground: the lines `make` left, put together again; those over a bridge stay as they are."""
    paint, left = defaultdict(list), []
    names = {0: 'white', 1: 'yellow', 2: 'blue'}
    for l in lines:
        X, Z, x0, z0, x1, z1, y, w, kind = l
        if kind not in names or y - level[X, Z] > 0.6: left.append(l); continue
        d = math.hypot(x1 - x0, z1 - z0)
        nx, nz = -(z1 - z0) / d * w / 2, (x1 - x0) / d * w / 2
        paint[names[kind]].append(Polygon([(x0 - nx, z0 - nz), (x1 - nx, z1 - nz), (x1 + nx, z1 + nz), (x0 + nx, z0 + nz)]))
    out = [(k, g) for k, gs in paint.items() for g in gs]
    for g in platforms: out += [('pads', p) for p in polygons(g.buffer(-0.35).difference(g.buffer(-0.95)))]
    for t, g, _ in town['ways']:
        if t.get('aeroway') in ('taxiway', 'taxilane'): out += [('yellow', p) for p in split(g.buffer(0.15, cap_style='flat'))]
        if t.get('aeroway') == 'runway': out += [('white', p) for o in (-21, 21) for p in split(g.parallel_offset(abs(o), 'left' if o < 0 else 'right').buffer(0.45, cap_style='flat'))]
    # Where one stops.
    for t, p in town['nodes']:
        if t.get('highway') not in ('stop', 'traffic_signals'): continue
        near = [(g.distance(Point(p)), s, g) for s, g in town['roads'] if s['highway'] != 'service' and g.distance(Point(p)) < 0.5]
        if len(near) != 1: continue
        _, s, g = near[0]
        d = g.project(Point(p))
        if min(d, g.length - d) < 1: continue
        a, b = g.interpolate(d - 0.5), g.interpolate(d + 0.5)
        l = a.distance(b)
        if not l: continue
        ux, uz = (b.x - a.x) / l, (b.y - a.y) / l
        w = town['width_of'](s) / 2 - 0.4
        ends = (-w, w) if s.get('oneway') == 'yes' else (0.3, w) if t.get('direction', 'forward') != 'backward' else (-w, -0.3)
        q = [(p[0] - uz * e, p[1] + ux * e) for e in ends]
        out.append(('white', LineString(q).buffer(0.2, cap_style='flat')))
    return out, left

# ── Buildings, as they are measured ──

def frame_of(p):
    """Which way a building lies (rad): the way most of its walls go, and along the longer of its two."""
    c = list(p.exterior.coords)
    turn = np.angle(sum(math.dist(a, b) * np.exp(4j * math.atan2(b[1] - a[1], b[0] - a[0])) for a, b in zip(c, c[1:]))) / 4
    x0, z0, x1, z1 = affinity.rotate(p, -math.degrees(turn), origin=(0, 0)).bounds
    return turn + math.pi / 2 if x1 - x0 < z1 - z0 else turn

def survey(p, base, roof, nd):
    """
    The roof of a building: its parts, each a shape, how high it is over the ground and how it slopes; and what stands
    on them (boxes: middle, width, depth, how high from what, how high it is).
    """
    from rasterio import features
    turn = frame_of(p)
    away = lambda g: affinity.rotate(g, math.degrees(turn), origin=(0, 0))
    q = affinity.rotate(p, -math.degrees(turn), origin=(0, 0))
    s0, t0, s1, t1 = q.bounds
    s0, t0 = math.floor(s0 * K) / K - 1, math.floor(t0 * K) / K - 1
    ns, nt = int((s1 - s0 + 1.5) * K), int((t1 - t0 + 1.5) * K)
    S, T = np.meshgrid(s0 + (np.arange(ns) + 0.5) / K, t0 + (np.arange(nt) + 0.5) / K, indexing='ij')
    X, Z = S * math.cos(turn) - T * math.sin(turn), S * math.sin(turn) + T * math.cos(turn)
    xi, zi = np.clip((X * K).astype(int), 0, SIZE * K - 1), np.clip((Z * K).astype(int), 0, SIZE * K - 1)
    m = shapely.contains_xy(q, S, T)
    inner = shapely.contains_xy(q.buffer(-0.7), S, T)
    h = np.where(inner, roof[xi, zi] - base, np.nan)
    seen = np.isfinite(h)
    if seen.sum() < 0.4 * max(1, inner.sum()): return None
    h = h[tuple(nd.distance_transform_edt(~seen, return_distances=False, return_indices=True))]
    h = nd.median_filter(h, 3)
    # Its parts: where it goes on from one place to the next with no step.
    big = np.zeros(h.shape, int)
    parts = []
    steep = max(np.abs(np.diff(h, axis=0))[:, :-1].max(initial=0), 0)
    lab = join(h, m, 0.75, nd)
    sizes = np.bincount(lab.ravel())
    least = min(60, max(9, 0.12 * m.sum() / K ** 2)) * K * K
    large = [i for i in np.argsort(-sizes) if i and sizes[i] >= least]
    if not large: large = [int(np.argmax(sizes[1:])) + 1]
    # (What is thin, a screen or a wall that goes up over the roof, is no part of it.)
    large = [i for i in large if nd.binary_erosion(lab == i, np.ones((3, 3)), iterations=3).sum() > 8 * K * K] or large[:1]
    keep = np.isin(lab, large)
    near = nd.distance_transform_edt(~keep, return_distances=False, return_indices=True)
    big = np.where(m, lab[tuple(near)], 0)
    floor = h[tuple(near)]
    shape_of = lambda mask: unary_union([shapely.geometry.shape(g) for g, v in features.shapes(mask.T.astype(np.uint8), mask=mask.T) if v])
    to_m = lambda g: affinity.translate(affinity.scale(g, 1 / K, 1 / K, origin=(0, 0)), s0, t0)
    found = []
    for i in large:
        w = big == i
        if len(large) > 1: w = nd.binary_opening(nd.binary_closing(np.pad(w, 3), np.ones((3, 3))), np.ones((3, 3)))[3:-3, 3:-3]
        if not w.any(): continue
        g = q if len(large) == 1 else to_m(shape_of(w)).simplify(0.8).buffer(0)
        z = np.where((lab == i), h, np.nan)
        found.append(dict(local=g, h=float(np.nanmedian(z)), z=z, area=float(w.sum()) / K ** 2, mask=w))
    # What stands on it: steps up from the roof round it, one box each.
    things = []
    low = nd.minimum_filter(nd.median_filter(floor, 9), 3)
    up = m & inner & ~keep & (h - low > 0.35)
    on, n = nd.label(up)
    for i, at in enumerate(nd.find_objects(on), 1):
        w = on[at] == i
        a = w.sum() / K ** 2
        over = (h[at] - low[at])[w]
        l, d = w.shape[0] / K, w.shape[1] / K
        if a < 0.7 or over.max() > 9: continue
        if a / (l * d) > 0.45 and max(l, d) < 15:
            things.append((s0 + at[0].start / K + l / 2, t0 + at[1].start / K + d / 2, max(0.6, l - 0.3), max(0.6, d - 0.3), float(np.median(low[at][w])), float(np.clip(np.median(over), 0.35, 6))))
        elif a / (l * d) < 0.45 and min(l, d) > 3 and np.median(over) > 0.7:
            # A screen round what stands in it.
            c = (s0 + at[0].start / K, t0 + at[1].start / K)
            y, o = float(np.median(low[at][w])), float(np.clip(np.median(over), 0.6, 4))
            for (x, z, wide, deep), line in (((c[0] + l / 2, c[1] + 0.2, l, 0.16), w[:, :3]), ((c[0] + l / 2, c[1] + d - 0.2, l, 0.16), w[:, -3:]), ((c[0] + 0.2, c[1] + d / 2, 0.16, d), w[:3]), ((c[0] + l - 0.2, c[1] + d / 2, 0.16, d), w[-3:])):
                if line.any(1 if line.shape[0] > line.shape[1] else 0).mean() > 0.55: things.append((x, z, wide, deep, y, o, 'screen'))
    return dict(turn=turn, local=q, away=away, parts=found, things=things, S=S, T=T)

def join(h, m, most, nd):
    """The places of a roof one can walk between with no step higher than `most`, each such part a number."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = h.size
    at = np.arange(n).reshape(h.shape)
    a, b = [], []
    for p, q, r, t, u, v in ((at[:-1], at[1:], h[:-1], h[1:], m[:-1], m[1:]), (at[:, :-1], at[:, 1:], h[:, :-1], h[:, 1:], m[:, :-1], m[:, 1:])):
        w = u & v & (np.abs(r - t) < most)
        a.append(p[w]); b.append(q[w])
    a, b = np.concatenate(a), np.concatenate(b)
    _, lab = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (n, n)), False)
    lab = lab.reshape(h.shape)
    names, lab = np.unique(np.where(m, lab, -1), return_inverse=True)
    lab = lab.reshape(h.shape)
    return lab if names[0] == -1 else lab + 1

def pitched(part, S, T, nd):
    """A roof's slopes, if it has any: rectangles that together make the part, each with its eaves, its ridge and its ends."""
    z, w = part['z'], part['mask'] & np.isfinite(part['z'])
    if np.nanstd(z) < 0.45 or part['area'] < 20: return None
    left = nd.binary_closing(np.pad(w, 2), np.ones((3, 3)))[2:-2, 2:-2]
    whole = left.sum()
    out = []
    while left.sum() > 0.1 * whole and len(out) < 6:
        i0, i1, k0, k1 = largest(left)
        l, d = (i1 - i0) / K, (k1 - k0) / K
        if min(l, d) < 3.5: break
        left[max(0, i0 - 1):i1 + 1, max(0, k0 - 1):k1 + 1] = False
        out.append([i0, i1, k0, k1])
    # (Each as far as the others' far sides: the wings of one roof run into it.)
    roofs = []
    for i0, i1, k0, k1 in out:
        c = z[i0:i1, k0:k1]
        along = c.shape[0] >= c.shape[1]
        best = None
        for a in (True, False):
            v = c if a else c.T
            line = np.nanmedian(v[v.shape[0] // 4: max(v.shape[0] // 4 + 1, v.shape[0] * 3 // 4)], 0)
            n = len(line)
            if n < 6: continue
            u = np.abs(np.arange(n) - (n - 1) / 2) / (n / 2)
            fit = np.polyfit(u, line, 1)
            err = np.sqrt(np.nanmean((np.polyval(fit, u) - line) ** 2))
            if -fit[0] > 0.7 and err < 0.45 * -fit[0] and (best is None or -fit[0] > best[0] * (1.3 if along != a else 0.8)): best = (-fit[0], fit[1], a, v)
        if best is None: continue
        rise, ridge, a, v = best
        n = v.shape[1]
        mid = np.nanmedian(v[:, n // 2 - max(1, n // 10):n // 2 + max(1, n // 10) + 1], 1)
        hips = tuple(bool(np.nanmedian(e) < ridge - rise * 0.5) for e in (mid[:3], mid[-3:]))
        s = (S[i0, 0] - 0.5 / K - 0.35 * (i0 >= 0), S[i1 - 1, 0] + 0.5 / K + 0.35, T[0, k0] - 0.5 / K - 0.35, T[0, k1 - 1] + 0.5 / K + 0.35)
        roofs.append(dict(at=s, is_along=a, eave=ridge - rise, rise=rise, hips=hips))
    return roofs or None

def largest(m):
    """The largest rectangle in a grid of what is there: from where to where, each way."""
    high = np.zeros(m.shape[1], int)
    best, at = 0, (0, 1, 0, 1)
    for i, row in enumerate(m):
        high = np.where(row, high + 1, 0)
        stack = []
        for k in range(len(high) + 1):
            h = high[k] if k < len(high) else 0
            begin = k
            while stack and stack[-1][1] >= h:
                begin, g = stack.pop()
                if g * (k - begin) > best: best, at = g * (k - begin), (i + 1 - g, i + 1, begin, k)
            stack.append((begin, h))
    return at

# ── Buildings, as rules have them ──

# Each kind's walls: the colours it may have (its wall, its foot, its joints), and how high its storeys are.
SHED = [('wallWhite', 'wallGrey', 'joint'), ('wallSand', 'wallTaupe', 'joint'), ('wallGrey', 'wallSlate', 'joint'), ('wallWhite', 'wallBlue', 'joint'), ('wallTaupe', 'wallSand', 'joint'), ('stucco', 'wallClay', 'joint'), ('wallSand', 'wallSand', 'joint'), ('wallGrey', 'wallGrey', 'joint')]
HANGAR = [('ribWhite', 'ribWhite', 'ribGrey'), ('ribWhite', 'ribBlue', 'ribBlue'), ('ribSand', 'ribSand', 'ribWhite'), ('ribGrey', 'ribGrey', 'ribWhite')]
OFFICE = [('wallWhite', 'wallGrey', 'frame'), ('wallSand', 'wallTaupe', 'frame'), ('stucco', 'wallTaupe', 'frame'), ('wallGrey', 'wallSlate', 'frame')]
HOUSE = [('stucco', 'stucco', 'cream'), ('wallSand', 'wallSand', 'cream'), ('cream', 'cream', 'frame'), ('wallTaupe', 'wallTaupe', 'cream')]

# Those with nothing in their walls: a tank, a yard of machines, a roof to stand on between higher ones.
BARE = ('tank', 'machines', 'deck')

def kind_of(t, p, high, street):
    b = t['building']
    if b == 'roof': return 'canopy'
    if b in ('deck', 'machines'): return b
    if b == 'parking' or t.get('parking') == 'multi-storey': return 'parking'
    if b == 'storage_tank': return 'tank'
    if b == 'house' and high < 6: return 'house'
    if b == 'hangar': return 'hangar'
    if b in ('warehouse', 'industrial'): return 'depot'
    if b == 'retail' or 'shop' in t: return 'shop'
    if b in ('university', 'school', 'college') or 'University' in t.get('operator', ''): return 'office'
    if b in ('hotel', 'apartments', 'dormitory') or t.get('tourism') == 'hotel': return 'flats'
    if p.area < 420: return 'house' if high < 9 else 'office'
    if high > 8 and p.area < 6000: return 'office'
    return 'works' if high < 8.5 else 'depot'

def walls_of(p):
    """The sides of a shape, each from its left foot to its right one as it is seen from outside."""
    for g in polygons(p):
        for i, ring in enumerate((g.exterior, *g.interiors)):
            c = list(ring.simplify(0.05).coords)
            if ring.is_ccw != (i > 0): c = c[::-1]
            for a, b in zip(c, c[1:]):
                if math.dist(a, b) > 0.4: yield a, b

def beside(a, b, d):
    """The place so far out before the middle of a wall."""
    l = math.dist(a, b)
    return Point((a[0] + b[0]) / 2 - (b[1] - a[1]) / l * d, (a[1] + b[1]) / 2 + (b[0] - a[0]) / l * d)

# The ways in of shops with a room behind them (src/weat/rooms/shops.ts), where a wall is by rule: the middle of each, and its width.
WAYS_IN = [(-2197.7, -734, 3.3)]

def told_in(a, b, code):
    """What the foot of a wall is, from left to right, if one of WAYS_IN is in it."""
    l = math.dist(a, b)
    ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    for x, z, w in WAYS_IN:
        x, z = x - PART[0] + PAD - a[0], z - PART[1] + PAD - a[1]
        at = x * ux + z * uz - w / 2
        if abs(z * ux - x * uz) > 0.5 or at < 2.4 or at + w > l - 2.4: continue
        return [(at - 2.4, code), (2.4, 'r'), (w, 'D'), (2.4, 'r'), (l - at - w - 2.4, code)]
    return None

def facades(p, kind, high, storeys, tones, about, rng):
    """What each side of a building is, by its kind and what lies before it: strips (weat_block.strip)."""
    wall, foot, trim = tones
    sides = list(walls_of(p))
    if not sides: return []
    street = about['street']
    far = [street.distance(beside(a, b, 1)) for a, b in sides]
    long = [math.dist(a, b) for a, b in sides]
    is_yard = [about['yard'].contains(beside(a, b, 5)) or about['yard'].contains(beside(a, b, 9)) for a, b in sides]
    is_air = [about['air'].contains(beside(a, b, 12)) for a, b in sides]
    # Its front: a long side near a street. Its back: that where cars or lorries come up to it.
    # (Never one that another building stands before, nor one round its own court, nor at the land's edge.)
    filled = unary_union([Polygon(g.exterior) for g in polygons(p.buffer(1.2, join_style='mitre'))]).buffer(-1.2, join_style='mitre')
    before = [beside(a, b, 1.5) for a, b in sides]
    in_court = [filled.contains(q) for q in before]
    is_free = [not c and LAND.buffer(-3).contains(q) and not about['others'].intersects(q.buffer(0.5)) for c, q in zip(in_court, before)]
    front = max(range(len(sides)), key=lambda i: long[i] * (1 if long[i] > 7 else 0.2) / (12 + far[i]) * (1 if is_free[i] else 0.001) * (0.02 if kind == 'hangar' and is_air[i] else 1))
    # A court has a way into it too.
    # (But not where the court is a roof, higher up.)
    is_shut = [about['others'].intersects(q.buffer(0.5)) for q in before]
    courts = {max((i for i in range(len(sides)) if in_court[i] and not is_shut[i] and g.distance(before[i]) < 1e-6), key=lambda i: long[i], default=None) for g in polygons(filled.difference(p)) if g.area > 20} - {None}
    n = len(storeys)
    out = []
    for i, (a, b) in enumerate(sides):
        l = long[i]
        two = n > 1
        if kind in ('works', 'depot', 'shop', 'hangar'):
            k = max(1, round(l / (7.3 if kind != 'hangar' else 6)))
            w = l / k
            code = 'p' if kind != 'hangar' else '-'
            upper = code * k
            feet = []
            if kind == 'hangar' and is_air[i] and l > 24 and i != front or kind == 'hangar' and l > 60 and not any(is_air) and i != front:
                # Its doors, all along but for its ends.
                m = max(4, round((l - 6) / 5.5))
                out.append((strip(a, b, [run(3, '-', wall, trim=trim), run(l - 6, 'h' * m, wall, trim=trim), run(3, '-', wall, trim=trim)]), 'whole'))
                continue
            for j in range(k):
                is_end = j in (0, k - 1)
                if i in courts:
                    feet += [(w * 0.5, 'r'), (w * 0.5, 'D')] if j == k // 2 else [(w, code)]
                elif i == front and l > 3:
                    middle = k // 2
                    near = abs(j - middle)
                    glazed = 1 if kind == 'depot' else 2 if kind == 'works' else 1
                    if near == 0: feet += [(w * 0.5, 'r'), (w * 0.5, 'D')]
                    elif near <= glazed and not (is_end and k > 3): feet += [(w * 0.5, 'r'), (w * 0.5, 'r')]
                    elif kind == 'works' and j % 2 and w > 5: feet += [(w * 0.32, '-'), (w * 0.36, 'i'), (w * 0.32, '-')]
                    else: feet += [(w, code)]
                elif kind in ('works', 'shop') and l > 25 and j == k // 2: feet += [(w * 0.5, 'r'), (w * 0.5, 'D')]
                elif is_yard[i] and l > 9 and w > 4:
                    if kind == 'depot' and not is_end: feet += [(w * 0.5, 'k')] * 2
                    elif kind == 'works' and j % 3 != 2: feet += [(w * 0.2, '-'), (w * 0.6, 'd'), (w * 0.2, '-')]
                    elif kind == 'shop' and j == k - 2: feet += [(w * 0.2, '-'), (w * 0.6, 'k' if two else 'd'), (w * 0.2, '-')]
                    elif kind == 'hangar' and j % 4 == 1: feet += [(w * 0.2, '-'), (w * 0.6, 'd'), (w * 0.2, '-')]
                    else: feet += [(w, code)]
                else: feet += [(w, code)]
            feet = told_in(a, b, code) or feet
            if two: r = run(l, upper, wall, base=(upper, foot), low=1, foot=feet, trim=trim, awning=False)
            else: r = None
            out.append((strip(a, b, [r] if r else [run(q, c, wall if c in '-p' else wall, trim=trim) for q, c in feet]), None))
        elif kind in ('office', 'flats', 'house'):
            wide = {'office': 3.2, 'flats': 4.2, 'house': 3.6}[kind]
            if l < 2.4: out.append((strip(a, b, [run(l, '-', wall, base=('-', foot), low=1)]), None)); continue
            k = max(1, round((l - 1.6) / wide))
            code = {'office': 'i', 'flats': 'w', 'house': 'w'}[kind] if not about.get('window') else about['window']
            bays = [code] * k
            if kind == 'house' and k > 2: bays[k // 2] = '-'
            low = list(bays)
            if i == front or i in courts or kind == 'office' and l > 30: low[k // 2] = 'D'
            e = 0.8 if l > 4 else 0
            runs = [run(l - 2 * e, ''.join(bays), wall, base=(''.join(low), foot), low=1, trim=trim, infill=about.get('infill', False))]
            if e: runs = [run(e, '-', wall, base=('-', foot), low=1), *runs, run(e, '-', wall, base=('-', foot), low=1)]
            out.append((strip(a, b, runs), None))
        elif kind == 'parking' and l > 12:
            k = max(3, round(l / 8))
            code = '-' + 'o' * (k - 2) + '-'
            out.append((strip(a, b, [run(l, code, wall, foot=[(1, 'G' if i == front and j == k // 2 else c) for j, c in enumerate(code)])]), None))
        else: out.append((strip(a, b, [run(l, '-' * max(1, round(l / 6)), wall, base=('-', foot), low=1)]), None))
    return [s for s, _ in out]

def storeys_of(kind, high):
    """How high over the ground each storey of a wall begins."""
    if kind in ('works', 'depot', 'shop', 'hangar'): return [0, 4] if high >= 6 else [0]
    if kind in BARE: return [0]
    each = {'office': 4.4, 'flats': 3.1, 'house': 3, 'parking': 3}.get(kind, 4)
    # (None too low to stand up in.)
    n = max(1, min(round(high / each), int(high // 3)))
    return [round(high * i / n) for i in range(n)]

def roof_tone(photo, p):
    """What a roof is of, as it looks from the air."""
    inner = p.buffer(-1.5)
    s, c = coverage(affinity.scale(inner if inner.area > 10 else p, K, K, origin=(0, 0)), 1, SIZE * K)
    v = photo[s][c > 0.5][:, :3].astype(float)
    if not len(v): return 'roof'
    r, g, b = np.median(v, 0)
    light = (r + g + b) / 3
    if light > 222: return 'roof'
    if light < 110: return 'roofDark'
    return 'roofTan' if r - b > 14 else 'roofPad' if light > 196 else 'roofGrey'

def build(fine, cells, level, town, photo, roof, about, tools, taken):
    """Each building but those `taken`: raised in the land's cells, with its walls and its roofs."""
    from weat_near import NEAR
    nd = tools['nd']
    done, tops = [], {}
    every = [g for t, g, _ in town['areas'] if t.get(BUILT) not in (None, 'no', 'train', 'roof')]
    near = shapely.STRtree(every)
    for t, g, i in sorted((b for b in town['areas'] if b[0].get(BUILT) not in (None, 'no', 'train')), key=lambda b: -b[1].area):
        p = max(polygons(g.intersection(box(0.05, 0.05, SIZE - 0.05, SIZE - 0.05))), key=lambda q: q.area, default=None)
        if p is None or p.area < (5 if t[BUILT] == 'roof' else 14) or p.intersection(taken).area > 0.3 * p.area or i in NEAR.get('gone', ()): continue
        p = p.simplify(0.15).buffer(0)
        over = unary_union([q for q, _ in done if q.intersects(p)])
        if p.intersection(over).area > 0.5 * p.area and t[BUILT] != 'roof': continue
        p = max(polygons(p.difference(over.buffer(0.02))), key=lambda q: q.area, default=None)
        # (A canopy may lie all under another roof.)
        if p is None: continue
        about['others'] = unary_union([every[k] for k in near.query(p.buffer(8))]).difference(g.buffer(0.3))
        rng = np.random.default_rng(i % 2 ** 32)
        ring = [level[int(np.clip(q.x, 0, SIZE - 1)), int(np.clip(q.y, 0, SIZE - 1))] for q in (p.buffer(2.5).exterior.interpolate(d) for d in np.arange(0, p.buffer(2.5).exterior.length, 2))]
        base = int(round(float(np.median(ring))))
        if i in NEAR['models']: models = NEAR['models'][i](p, base, dict(roof=roof, survey=survey, photo=photo, level=level))
        else: models = [model_of(t, p, i, base, photo, roof, about, rng, nd)]
        for model in models:
            whole, high = fine.raise_model(cells, level, model, tools)
            for f in model.get('after', ()): f(fine, cells, model, high, tools)
            if not model.get('is_lid'): tops.update(high)
            done.append((whole, model))
    return done, tops

def model_of(t, p, i, base, photo, roof, about, rng, nd):
    seen = survey(p, base, roof, nd)
    levels = float(t.get('building:levels') or 0)
    if seen is None: parts, things = [dict(local=None, h=max(3, float(risen(base + levels * 3.3 + 0.6)) - base if levels else 4.5 if p.area > 40 else 3), area=p.area)], []
    else: parts, things = seen['parts'], seen['things']
    parts.sort(key=lambda q: -q['area'])
    main = parts[0]
    high = max(3, round(main['h']))
    street = about['street']
    kind = about['kinds'].get(i) or kind_of(t, p, main['h'], street)
    if kind == 'canopy':
        top = max(3, round(main['h']))
        m = dict(base=base, storeys=[0, top - 1], roof=top, masses=[(p, top)], strips=[strip(a, b, [run(math.dist(a, b), '-', 'white')]) for a, b in walls_of(p)], roofs={}, style=run(1, '-', 'white') | dict(bay='-'), is_lid=True, has_parapet=False, plain=roof_tone(photo, p), after=[posts])
        return m
    slopes = []
    if kind in ('house', 'flats'):
        for q in parts:
            if q.get('mask') is None: continue
            q['roofs'] = pitched(q, seen['S'], seen['T'], nd)
    tones = about['tones'].get(i) or {'hangar': HANGAR, 'office': OFFICE, 'flats': HOUSE, 'house': HOUSE, 'tank': [('wallWhite', 'wallWhite', 'joint')], 'machines': [('ribGrey', 'ribGrey', 'joint')], 'deck': [('wallGrey', 'wallGrey', 'joint')], 'parking': [('wallGrey', 'wallGrey', 'joint')]}.get(kind, SHED)
    if isinstance(tones, list): tones = tones[int(rng.integers(len(tones)))]
    # (Low roofs stand no higher than their eaves; what slopes over them is laid on after.)
    least = 2 if kind == 'deck' else 3
    height = lambda q: max(3, int(round(min(r['eave'] for r in q['roofs'])))) if q.get('roofs') else max(least, round(q['h']))
    masses = [(p, height(main))]
    is_pitched = bool(main.get('roofs'))
    storeys = storeys_of(kind, masses[0][1])
    for q in sorted(parts[1:], key=lambda q: q['h']):
        if abs(height(q) - masses[0][1]) < 1 and not q.get('roofs'): continue
        others = unary_union([o['local'] for o in parts if o is not q])
        g = q['local'].union(q['local'].buffer(2, join_style='mitre').difference(seen['local'].buffer(-1.4)).difference(others.buffer(0.3)))
        g = seen['away'](max(polygons(g), key=lambda v: v.area)).intersection(p).simplify(0.2)
        if g.area > 5: masses.append((g, height(q)))
    # (Its own whole shape at the foot, and each part to its own height.)
    storeys = sorted({*storeys, *[masses[0][1] + s for m in masses[1:] if m[1] > masses[0][1] + 2 for s in storeys_of('office' if kind == 'office' else 'house', m[1] - masses[0][1])]})
    storeys = [s for k, s in enumerate(storeys) if not k or s - storeys[k - 1] > 2 or s == masses[0][1]]
    storeys = [s for k, s in enumerate(storeys) if k + 1 == len(storeys) or storeys[k + 1] - s > 2 or not s]
    plain = roof_tone(photo, p)
    # (Of the towers most are all of glass; so is what is told to be.)
    about['window'] = 'g' if kind == 'office' and (main['h'] > 26 and i % 3 or t.get('building:material') == 'glass' or 'Rotunda' in t.get('name', '')) else None
    strips = facades(p, kind, masses[0][1], storeys_of(kind, masses[0][1]), tones, about, rng)
    for g, h in masses[1:]:
        if h > masses[0][1] + 2 and g.area > 150 and kind == 'office': strips += [dict(s, deep=1.0) for s in facades(g, 'office', h, storeys, tones, about, rng)]
    model = dict(base=base, storeys=storeys, roof=masses[0][1], masses=masses, strips=strips, roofs={}, plain=plain, bay=6 if kind != 'office' else 3.4,
        style=run(1, '-', tones[0], trim=tones[2]) | dict(bay='-'), is_hall=kind in ('works', 'depot', 'shop', 'hangar', *BARE), has_parapet=not is_pitched and kind not in ('hangar', *BARE), is_pitched=is_pitched, kind=kind, id=i, after=[])
    if kind == 'deck':
        # (What lies on it, as on the ground elsewhere.)
        pools = [q for q in about['pools'] if p.contains(q.representative_point())]
        for _, h in masses: model['roofs'][h] = [('kerb', unary_union([q.buffer(0.5) for q in pools])), ('pool', unary_union(pools))] if pools else []
    for q in parts:
        for r in q.get('roofs') or ():
            model['after'].append(roof_over(seen, r, height(q), tones, about['tiles'].get(i, 'shingleBrown')))
    model['solar'] = [s for s in about['solar'] if p.contains(s.representative_point()) and roof_tone(photo, s) == 'roofDark']
    if things and not is_pitched: model['after'].append(standing(seen, things, plain))
    if model['solar']: model['after'].append(panels)
    if model['is_hall']: model['after'].append(hall)
    return model

# ── What is laid on them after ──

def column_under(cells, high, base):
    """The top of a building nearest a place: the cell what lies over it is there with."""
    keys = np.array(list(high))
    def under(x, z):
        k = (math.floor(x), math.floor(z))
        if k not in high:
            d = np.abs(keys - [x - 0.5, z - 0.5]).sum(1)
            k = tuple(int(v) for v in keys[int(d.argmin())])
        c = cells[k[0], k[1]]
        toned = np.flatnonzero((c >> 11 > 0) & ((c & 63) < 50))
        return (k[0], int(toned[-1]), k[1]) if len(toned) else None
    return under

def posts(fine, cells, model, high, tools):
    """What a lid stands on: posts under it, well apart."""
    p, top = model['masses'][0]
    r = p.minimum_rotated_rectangle.exterior.coords
    sides = sorted(((math.dist(a, b), a, b) for a, b in zip(r, r[1:])), key=lambda s: -s[0])
    l, a, b = sides[0]
    o = sides[1][1]
    a2 = [q for q in r[:-1] if q not in (a, b)]
    a2 = min(a2, key=lambda q: math.dist(q, a)), min(a2, key=lambda q: math.dist(q, b))
    wide = math.dist(a, a2[0])
    n = max(1, round(l / 9))
    for i in range(n + 1):
        for v in ((0.5,) if wide < 9 else (0.22, 0.78)):
            u = 0.06 + 0.88 * i / n
            x = (a[0] + (b[0] - a[0]) * u) * (1 - v) + (a2[0][0] + (a2[1][0] - a2[0][0]) * u) * v
            z = (a[1] + (b[1] - a[1]) * u) * (1 - v) + (a2[0][1] + (a2[1][1] - a2[0][1]) * u) * v
            X, Z = math.floor(x), math.floor(z)
            if (X, Z) not in high: continue
            c = cells[X, Z]
            y = model['base'] + top - 1
            foot = int(np.flatnonzero(c[:y - 1])[-1]) + 1
            if (c[foot - 1] & 63) in (54, 55): continue
            c[foot:y] = tools['cell']('concrete', 2, 'pillar')

def hall(fine, cells, model, high, tools):
    """The posts of a large room, and its lamps."""
    base = model['base']
    for (x, z), t in high.items():
        if any((x + i, z + k) not in high for i in (-2, 0, 2) for k in (-2, 0, 2)): continue
        top = base + t - 1
        c = cells[x, z]
        if c[base:top].any() or not c[top]: continue
        if x % 14 == 0 and z % 14 == 0: c[base:top] = tools['cell']('steel', 0, 'pillar')
        elif x % 14 == 7 and z % 14 == 7 and top - 1 > base + 1: c[top - 1] = tools['lamp']

def standing(seen, things, plain):
    """What the lidar found on a roof: machines, hatches and screens, each a box where it is."""
    c, s = math.cos(seen['turn']), math.sin(seen['turn'])
    def lay(fine, cells, model, high, tools):
        under = column_under(cells, high, model['base'])
        for th in things:
            u, v, w, d, y, o = th[:6]
            x, z = u * c - v * s, u * s + v * c
            at = under(x, z)
            if not at: continue
            k = (at[0], at[2])
            top = model['base'] + high.get(k, model['roof'])
            if len(th) > 6:
                # (A long one is made up of lengths: none is wider than a box may be.)
                n = max(1, math.ceil(max(w, d) / 12))
                for j in range(n):
                    e = (j + 0.5) / n - 0.5
                    du, dv = (w * e, 0) if w > d else (0, d * e)
                    X, Z = (u + du) * c - (v + dv) * s, (u + du) * s + (v + dv) * c
                    q = under(X, Z)
                    if q: fine.box(X, Z, top, w / n if w > d else w, d if w > d else d / n, o, 'screen', seen['turn'], q)
                continue
            tone = 'unit' if o > 0.6 else 'skylight' if w * d > 1.6 else 'metal'
            fine.box(x, z, top, w, d, o, tone, seen['turn'], at)
            if o > 0.9 and min(w, d) > 1: fine.box(x, z, top + o, min(1.1, w * 0.6), min(1.1, d * 0.6), 0.07, 'fan', seen['turn'], at)
    return lay

def panels(fine, cells, model, high, tools):
    """Panels to the sun, where the map has them: tilted a little to the south, just over the roof."""
    under = column_under(cells, high, model['base'])
    for g in model['solar']:
        turn = frame_of(g)
        c, s = math.cos(turn), math.sin(turn)
        q = affinity.rotate(g, -math.degrees(turn), origin=(0, 0))
        top = model['base'] + model['roof']
        x0, z0, x1, z1 = q.bounds
        fine.slope(q, lambda u, v: (u * c - v * s, top + 0.25 + (v - z0) * 0.03, u * s + v * c), 'solar', under, tile=2)

def roof_over(seen, r, eave, tones, tile, over=0.5, ends=None):
    """A roof that slopes to both sides of its ridge, and to its ends where it is hipped, over walls `eave` high."""
    c, s = math.cos(seen['turn']), math.sin(seen['turn'])
    u0, u1, v0, v1 = r['at']
    if not r['is_along']: u0, u1, v0, v1 = v0, v1, u0, u1
    def lay(fine, cells, model, high, tools):
        base = model['base']
        half = (v1 - v0) / 2
        mid = (v0 + v1) / 2
        rise = min(r['rise'], half * 1.3)
        k = rise / half
        def world(u, v): return (u * c - v * s, u * s + v * c) if r['is_along'] else (v * c - u * s, v * s + u * c)
        y0 = base + eave
        hips = r['hips']
        a, b = u0 + (half if hips[0] else 0), u1 - (half if hips[1] else 0)
        if a > b: a = b = (u0 + u1) / 2
        def height(u, v): return y0 + k * min(half - abs(v - mid), u - u0 if hips[0] else half, u1 - u if hips[1] else half)
        # The cells under it, all a little lower than it; and those at its foot that reach out from under it.
        roof_cell = fine.tones.cells['roofDark']
        ring = {}
        for (x, z) in high:
            p = [(x + i, z + j) for i in (0, 1) for j in (0, 1)]
            uv = [((px * c + pz * s), (-px * s + pz * c)) for px, pz in p]
            if not r['is_along']: uv = [(q[1], q[0]) for q in uv]
            low = min(height(*q) for q in uv)
            if y0 - 0.6 < low < y0 - 0.02 and cells[x, z, y0 - 1] >> 11 and not cells[x, z, y0]: cells[x, z, y0 - 1] |= 1 << 6
            in_ = all(u0 + 0.6 < q[0] < u1 - 0.6 and v0 < q[1] < v1 for q in uv)
            if not in_ or low < y0 + 0.5: continue
            half_steps = int((low - y0 - 0.04) * 2)
            top = y0 + half_steps // 2
            col = cells[x, z]
            if half_steps // 2: col[y0:top] = roof_cell
            if half_steps % 2 and not col[top]: col[top] = roof_cell | 1 << 6
        under = column_under(cells, high, base)
        slant = math.hypot(1, k)
        o, e = over, over if ends is None else ends
        trim = tones[2] if tones[2] in ('cream', 'trimYellow', 'grey') else 'trimWood'
        # Its two sides, told flat: along the eaves, and up the slope from them.
        for sign in (-1, 1):
            e0, e1 = o if hips[0] else e, o if hips[1] else e
            L, W = u1 - u0, half
            pts = [(-e0, -o), (L + e1, -o), (L - (W if hips[1] else -e1), W), ((W if hips[0] else -e0), W)]
            if pts[2][0] < pts[3][0]: q = (pts[2][0] + pts[3][0]) / 2; pts = [pts[0], pts[1], (q, W)]
            flat = Polygon([(u, v * slant) for u, v in pts])
            def place(u, v, sign=sign, lift=0.12):
                d = v / slant
                x, z = world(u0 + u, mid + sign * (half - d))
                return (x, y0 + k * d + lift, z)
            fine.slope(flat, place, tile, under, tile=2)
            # Its edge along the eaves, and what is seen of it from below.
            fine.slope(box(-e0, 0, L + e1, 0.2), lambda u, v, sign=sign: (*world(u0 + u, mid + sign * (half + o))[:1], y0 - k * o - 0.08 + v, world(u0 + u, mid + sign * (half + o))[1]), trim, under, out=(*(np.array(world(0, sign)) - np.array(world(0, 0)))[:1], 0, (np.array(world(0, sign)) - np.array(world(0, 0)))[1]))
            fine.slope(Polygon([(-e0, -o), (L + e1, -o), (L + e1, 0.3), (-e0, 0.3)]), lambda u, v, sign=sign: (*world(u0 + u, mid + sign * (half - v))[:1], y0 + k * v - 0.08, world(u0 + u, mid + sign * (half - v))[1]), 'trimWood', under, out=(0, -1, 0))
        for end, is_hip in ((0, hips[0]), (1, hips[1])):
            at = lambda d, end=end: u0 + d if end == 0 else u1 - d
            out = np.array(world(-1 if end == 0 else 1, 0)) - np.array(world(0, 0))
            if is_hip:
                top = min(half, (u1 - u0) / 2 if all(hips) else u1 - u0)
                w = half - top
                flat = Polygon([(-half - o, -o * slant), (half + o, -o * slant), *([(w, top * slant), (-w, top * slant)] if w > 0.05 else [(0, top * slant)])])
                fine.slope(flat, lambda u, v, at=at: (*world(at(v / slant), mid + u)[:1], y0 + k * v / slant + 0.12, world(at(v / slant), mid + u)[1]), tile, under, tile=2)
                fine.slope(box(-half - o, 0, half + o, 0.2), lambda u, v, at=at: (*world(at(-o), mid + u)[:1], y0 - k * o - 0.08 + v, world(at(-o), mid + u)[1]), 'trimWood', under, out=(out[0], 0, out[1]))
            else:
                # The wall under its end, and the boards along its edge.
                wall = Polygon([(-half, 0), (half, 0), (0, rise)])
                fine.slope(wall, lambda u, v, at=at: (*world(at(0), mid + u)[:1], y0 + v, world(at(0), mid + u)[1]), model.get('gable', tones[0]), under, out=(out[0], 0, out[1]), tile=0, grid=1)
                for sign in (-1, 1):
                    edge = Polygon([(-o, -k * o - 0.1), (half, k * half - 0.1), (half, k * half + 0.14), (-o, -k * o + 0.14)])
                    fine.slope(edge, lambda u, v, at=at, sign=sign: (*world(at(-e), mid + sign * (half - u))[:1], y0 + v, world(at(-e), mid + sign * (half - u))[1]), trim, under, out=(out[0], 0, out[1]), grid=6)
    return lay

# ── All of it ──

_shared = None
def _lay_one(at):
    """One tile of the ground, in a process of its own."""
    fine, tree, shapes, names, paint_tree, paint_shapes, paint_names, mine, whole_tree, whole_shapes = _shared
    x0, z0, x1, z1 = at
    b = box(max(0, x0 - 1.5), max(0, z0 - 1.5), min(SIZE, x1 + 1.5), min(SIZE, z1 + 1.5))
    fine.tops = defaultdict(list)
    layers = []
    for i in sorted(tree.query(b, predicate='intersects')):
        g = shapes[i].intersection(b)
        if layers and layers[-1][0] == names[i]: layers[-1][1].append(g)
        else: layers.append((names[i], [g]))
    layers = [(n, unary_union(gs)) for n, gs in layers]
    near = [whole_shapes[i] for i in whole_tree.query(b, predicate='intersects')]
    whole = unary_union(near).intersection(b)
    paint = [(paint_names[i], paint_shapes[i].intersection(b)) for i in paint_tree.query(b, predicate='intersects')]
    by = defaultdict(list)
    for n, g in paint: by[n].append(g)
    cover = fine.lay(b.difference(whole.buffer(-0.06, join_style='mitre')), layers, mine, [(n, unary_union(gs)) for n, gs in by.items()], whole, at)
    return dict(fine.tops), cover

TILE = 64

def lay_ground(fine, layers, paint, mine, wholes, skip=None):
    """The ground, a tile at a time, many at once."""
    global _shared
    import multiprocessing as mp
    shapes, names = [], []
    for n, g in layers:
        for p in split(shapely.make_valid(g).intersection(LAND)): shapes.append(p); names.append(n)
    paint_shapes = [g for _, g in paint]
    _shared = (fine, shapely.STRtree(shapes), shapes, names, shapely.STRtree(paint_shapes), paint_shapes, [n for n, _ in paint], mine, shapely.STRtree(wholes), wholes)
    tiles = [(x, z, x + TILE, z + TILE) for x in range(0, SIZE, TILE) for z in range(0, SIZE, TILE)]
    cover = {}
    tops = fine.tops
    with mp.get_context('fork').Pool(min(6, mp.cpu_count())) as pool:
        for t, c in pool.imap_unordered(_lay_one, tiles):
            for k, v in t.items(): tops[k] += v
            cover.update(c)
    # (Where only a neighbour's edge lies over a cell of one thing, that cell is drawn whole beside it.)
    for (x, z, y2), gs in tops.items():
        name = cover.get((x, z))
        if name and mine.get((x, z)) == y2 and not any(not is_paint and x - 1e-6 <= sum(q[0] for q in c) / len(c) <= x + 1 and z - 1e-6 <= sum(q[1] for q in c) / len(c) <= z + 1 for _, is_paint, c in gs):
            gs.insert(0, (fine.tones[name], False, [(x, z), (x, z + 1), (x + 1, z + 1), (x + 1, z)]))
    fine.tops = tops
    return cover

def settle(cells, lines, meta, level, new, skip):
    """The ground at other heights: what stands on it stands on it still."""
    for x, z in np.argwhere((new != level) & ~skip):
        a, b = math.ceil(level[x, z]), math.ceil(new[x, z])
        c = cells[x, z]
        things = c[a:].copy()
        c[min(a, b):] = 0
        c[b:] = things[:len(c) - b] if b >= a else np.concatenate([things, np.zeros(a - b, c.dtype)])
    lines[:] = [(*l[:6], float(new[l[0], l[1]]) if l[6] == level[l[0], l[1]] else l[6], *l[7:]) for l in lines]
    for t in meta['tablets']: t['y'] += math.ceil(new[t['x'], t['z']]) - math.ceil(level[t['x'], t['z']])
    level[~skip] = new[~skip]

def whole_cars(cells):
    """No car that is not all there: one on ground that has moved, or that a wall stands in now, is gone."""
    gone = 0
    body = np.argwhere((cells & 63) == 55)
    for x, z, y in body:
        v = int(cells[x, z, y])
        mx, mz = x + ((v >> 6) & 7) - 3, z + ((v >> 9) & 7) - 3
        if not (0 <= mx < SIZE and 0 <= mz < SIZE) or (cells[mx, mz, y] & 63) != 54:
            cells[x, z, y] = 0
    from collections import Counter
    for x, z, y in np.argwhere((cells & 63) == 54):
        way = (int(cells[x, z, y]) >> 11) * math.pi / 16
        ux, uz = math.sin(way), math.cos(way)
        parts = [(i, k) for i in range(-3, 4) for k in range(-3, 4) if (i or k) and 0 <= x + i < SIZE and 0 <= z + k < SIZE and cells[x + i, z + k, y] == (55 | (3 - i) << 6 | (3 - k) << 9)]
        whole = sum(1 for i in range(-3, 4) for k in range(-3, 4) if (i or k) and abs(i * ux + k * uz) < 2.35 and abs(i * uz - k * ux) < 0.95)
        if len(parts) < whole - 1 or not cells[x, z, y - 1]:
            for i, k in parts: cells[x + i, z + k, y] = 0
            cells[x, z, y] = 0
            gone += 1
    return gone

def make(fine, cells, lines, meta, level, tools, town, photo, roof, block):
    """Draws all but `block` (a shape) finely: gives back what lies under the block too, for its edge to meet the rest."""
    import time
    nd, cell = tools['nd'], tools['cell']
    clock = time.time()
    def say(*a):
        nonlocal clock
        print('town:', *a, f'{time.time() - clock:.1f} s'); clock = time.time()
    from weat_near import NEAR
    from weat_under import round_it
    layers, about = ground(town, photo, nd)
    paint, left = painted(lines, level, about['platforms'], {**town, 'roads': about['roads']})
    # (Where it is told by hand, nothing else is painted.)
    paint = [(k, p) for k, g in paint for p in ([g] if not g.intersects(NEAR['bare']) else polygons(g.difference(NEAR['bare'])))] + NEAR['paint']
    say('ground', len(layers), 'painted', len(paint))
    s, c = coverage(block)
    skip = np.zeros((SIZE, SIZE), bool)
    skip[s] = c >= 0.5
    buildings = [(t, g, i) for t, g, i in town['areas'] if t.get(BUILT) not in (None, 'no', 'train') and g.intersection(LAND).area > (5 if t[BUILT] == 'roof' else 14) and g.intersection(block).area < 0.3 * g.area]
    # What stood there before goes: every wall, roof and post in a building and close round it, but not what stands before it.
    old = np.zeros_like(skip)
    # (And of what is too small to be drawn as one.)
    small = [(t, g, i) for t, g, i in town['areas'] if t.get(BUILT) not in (None, 'no', 'train') and 0.5 < g.intersection(LAND).area <= (5 if t[BUILT] == 'roof' else 14) and not g.intersects(block)]
    for t, g, _ in buildings + small:
        q, a = coverage(g.intersection(LAND), 4)
        is_lid = t[BUILT] == 'roof'
        for x, z in np.argwhere(a > 0.02):
            i, k = x, z
            x, z = x + q[0].start, z + q[1].start
            if skip[x, z]: continue
            y = math.ceil(level[x, z])
            if is_lid:
                c = cells[x, z, y:]
                c[~np.isin(c & 63, (54, 55))] = 0
            else:
                if a[i, k] >= 0.45: old[x, z] = True; cells[x, z, y:] = 0
                else: cells[x, z, y:][~np.isin(cells[x, z, y:] & 63, (50, 51, 52, 54, 55, 56))] = 0
        if not is_lid:
            # (What of it stood out farther, or lay beside it: walls, windows and tiles are of no other thing so near.)
            q, a = coverage(g.intersection(LAND).buffer(3), 4)
            for x, z in np.argwhere(a > 0.3):
                x, z = x + q[0].start, z + q[1].start
                if old[x, z] or skip[x, z]: continue
                y = math.ceil(level[x, z])
                c = cells[x, z, y:]
                if not c.any(): continue
                c[np.isin(c & 63, (6, 15, 16, 17, 18))] = 0
                c[1:][(c[1:] & 63) == 13] = 0
                c[1:][((c[1:] & 63) == 9) & ((c[1:] >> 6 & 7) == 3)] = 0
    say('cleared', int(old.sum()))
    # The ground is level round each building.
    new = level.copy()
    weight = np.zeros(level.shape); target = np.zeros(level.shape)
    decks = np.zeros_like(skip)
    for t, g, _ in buildings:
        if t[BUILT] == 'roof': continue
        q, a = coverage(g.intersection(LAND).buffer(10), 2)
        p = g.intersection(LAND)
        xs, zs = np.mgrid[q]
        d = shapely.distance(p, shapely.points(xs + 0.5, zs + 0.5))
        rim = (d > 0.5) & (d < 3)
        if not rim.any(): continue
        base = round(float(np.median(level[q][rim])))
        w = np.clip((9 - d) / 7, 0, 1)
        target[q] = np.where(w > weight[q], base, target[q])
        weight[q] = np.maximum(weight[q], w)
    new = np.where(weight > 0, np.round((level * (1 - weight) + target * weight) * 2) / 2, level)
    far = nd.distance_transform_edt(~skip)
    new[far < 3] = level[far < 3]
    round_it(new)
    streets = meta.pop('streets', None)
    if not IS_FIRST: ease(new, streets & ~skip)
    # (Under a bridge it stays as it is, and so does the bridge.)
    bridges = weat_smooth.Bridges(town['ways'], town['width_of'], town['WIDE'])
    new[bridges.under] = level[bridges.under]
    bridges.find(cells, level, skip, meta.pop('decks', None))
    keep = streets.copy() if streets is not None else np.zeros_like(skip)
    for g in [g.buffer(3 if t.get('railway') else 1.6) for t, g, _ in town['ways'] if (t.get('railway') == 'rail' or t.get('highway') in ('footway', 'cycleway', 'path')) and not t.get('bridge')]:
        q, a = coverage(g, 4)
        keep[q] |= a >= 0.5
    bridges.bank(new, skip, keep)
    moved = int((new != level).sum())
    settle(cells, left, meta, level, new, skip)
    say('levelled', moved)
    about['yard'] = about['asphalt'].buffer(0).difference(about['street'])
    about['solar'] = [g for t, g, _ in town['areas'] if t.get('generator:source') == 'solar']
    about['pools'] = [g for t, g, _ in town['areas'] if t.get('leisure') == WET and BUILT not in t]
    about.update({k: NEAR.get(k, {}) for k in ('kinds', 'tones', 'tiles')})
    for k in ('street', 'yard', 'air'): shapely.prepare(about[k])
    done, tops = build(fine, cells, level, town, photo, roof, about, tools, block)
    say('buildings', len(done), 'pieces', len(fine.pieces), 'slopes', len(fine.slopes), 'boxes', len(fine.boxes))
    built = np.zeros_like(skip)
    for x, z in tops: built[x, z] = True
    # What the ground is of now, where trees stand in paving: a square of earth with a kerb.
    wholes = [g for g, m in done if not m.get('is_lid')]
    free = ~built & ~skip
    layers += bridges.low([(g, town['width_of'](t)) for t, g in about['roads']] + [(g, 5) for t, g, _ in town['ways'] if t.get('railway') == 'rail' and not t.get('bridge')])
    grown = np.isin(cells & 63, (50, 51, 56)).any(2) & free
    hard = unary_union([about['asphalt'], about['walked']])
    shapely.prepare(hard)
    spots = [(x + 0.5, z + 0.5) for x, z in np.argwhere(grown)]
    inside = shapely.contains_xy(hard, *np.array(spots).T)
    beds = [box(x - 0.75, z - 0.75, x + 0.75, z + 0.75) for (x, z), ok in zip(spots, inside) if ok]
    layers += [('kerb', unary_union([b.buffer(0.13, join_style='mitre') for b in beds])), ('mulch', unary_union(beds))]
    at = {(int(x), int(z)): round(level[x, z] * 2) for x, z in np.argwhere(free)}
    cover = lay_ground(fine, layers, paint, at, wholes)
    say('laid', len(cover), 'tops', len(fine.tops))
    tones = fine.tones
    for (x, z), y2 in at.items():
        v = tones.cells[cover.get((x, z), 'apron')]
        f = y2 // 2
        c = cells[x, z]
        c[:max(0, f - 8)], c[max(0, f - 8):f - 1] = tools['stone'], tones.cells['wall' if (x, z) in bridges.walled else 'dirt']
        c[f - 1] = v
        if y2 % 2: c[f] = v | 1 << 6
    about['under'] = [(g, town['width_of'](t)) for t, g in about['roads']] + [(g, 5) for t, g, _ in town['ways'] if t.get('railway') == 'rail' and not t.get('bridge')]
    # (What stands in the air stands on what is under it now, or is gone.)
    for x, z in np.argwhere(built):
        c = cells[x, z]
        for y in np.flatnonzero(np.isin(c & 63, (50, 51, 52, 56))):
            if not c[y - 1]: c[y] = 0
    gone = whole_cars(cells)
    lines[:] = [l for l in left if not built[l[0], l[1]]]
    flat = np.zeros_like(skip)
    for g in about['platforms']:
        q, a = coverage(g)
        flat[q] |= a >= 0.5
    meta['roads'] = [p for p in meta['roads'] if not built[p[0], p[1]] and not cells[p[0], p[1], math.ceil(level[p[0], p[1]]):math.ceil(level[p[0], p[1]]) + 3].any()]
    for t in meta['tablets']: assert cells[t['x'], t['z'], t['y']] & 63 == 43, t
    say('cars gone', gone, 'lines left', len(lines))
    on = streets.copy() if streets is not None else np.zeros_like(skip)
    # (Rails go on evenly from their bridges too.)
    for g in [g for t, g, _ in town['ways'] if t.get('railway') == 'rail' and not t.get('bridge') and not t.get('tunnel')]:
        q, a = coverage(g.buffer(2.3), 4)
        on[q] |= a >= 0.5
    on |= bridges.under & ~built
    return dict(layers=layers, paint=paint, flat=flat, built=built, bridges=bridges, ways_on=on & ~flat, under=about['under'])
