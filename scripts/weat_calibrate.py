"""Holds the map against what was measured, building by building, and tells what the map has wrong (weat-map.py calibrate).

A building is drawn by hand in OpenStreetMap, off a photograph that leans and may be old. Three more tell of it, none knowing
of the others, and a thing is taken for true when two of them say it:
  the lidar of 2020 (USGS), which measures: where a roof is, to some 0.2 m, and how high;
  the aerial photographs (USDA NAIP) of the lidar's year and of now: whether what stood then stands still;
  Overture's buildings that are not from OpenStreetMap (cities' and counties' own, by Esri Community Maps, and Microsoft's).

What it tells is written as weat-corrections.json is (weat_corrections.py), into weat-calibrated.json, which is made anew
each time and never touched by hand; what is told by hand goes before it. What only one says is not used, but listed (`doubts`).
"""
import json, math

import numpy as np
import shapely
from rasterio import features
from scipy import ndimage as nd
from shapely import affinity
from shapely.geometry import Polygon, box, shape
from shapely.ops import unary_union

from weat_part import IS_FIRST, PAD, PART, SIZE

# How many points of the measured grids lie in a metre.
FINE = 2
N = SIZE * FINE
# A roof is so high at least (m), and so large (m²).
LEAST_HIGH, LEAST_AREA = 2.2, 60
# What of the map counts as covering the ground.
def is_built(t): return t.get('building') not in (None, 'no', 'train')
def covers(t): return is_built(t) or t.get('building:part') not in (None, 'no') or t.get('man_made') in ('bridge', 'storage_tank', 'canopy') or bool(t.get('bridge')) or bool(t.get('shelter_type'))

def raster(g):
    """Which points of the grid a shape covers."""
    parts = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]
    if not parts: return np.zeros((N, N), bool)
    return features.rasterize([affinity.affine_transform(p, (0, FINE, FINE, 0, 0, 0)) for p in parts], (N, N)).astype(bool)
def window(bounds, more):
    x0, z0, x1, z1 = bounds
    return slice(max(0, int((x0 - more) * FINE)), min(N, int((x1 + more) * FINE) + 1)), slice(max(0, int((z0 - more) * FINE)), min(N, int((z1 + more) * FINE) + 1))

class Measured:
    """What the lidar and the photographs say, on one grid."""
    def __init__(self, folder):
        X, Z, H, C = np.load(f'{folder}/lidar.npy')
        q = (X >= 0) & (X < SIZE) & (Z >= 0) & (Z < SIZE) & (C != 7) & (C != 18)
        X, Z, H, C = X[q], Z[q], H[q], C[q]
        def grid(m, k, f):
            n = SIZE * k
            g = np.full(n * n, -np.inf if f is np.maximum else np.inf, np.float32)
            f.at(g, (X[m] * k).astype(np.int64) * n + (Z[m] * k).astype(np.int64), H[m])
            g[~np.isfinite(g)] = np.nan
            return g.reshape(n, n)
        ground = grid(C == 2, 1, np.minimum)
        near = nd.distance_transform_edt(np.isnan(ground), return_distances=False, return_indices=True)
        self.ground = np.kron(nd.median_filter(ground[tuple(near)], 9), np.ones((FINE, FINE), np.float32))
        self.high = grid(C == 6, FINE, np.maximum) - self.ground
        self.roof = nd.binary_opening(nd.binary_closing(np.isfinite(self.high) & (self.high > LEAST_HIGH), iterations=2), iterations=2)
        self.then, self.now = (np.load(f'{folder}/{name}.npy').astype(np.float32) for name in ('air-then', 'air'))
        self.green = [(a[..., 3] - a[..., 0]) / (a[..., 3] + a[..., 0] + 1) for a in (self.then, self.now)]
        self.steep = []
        self.tone = [a[..., :3] for a in (self.then, self.now)]
        for a in (self.then, self.now):
            l = nd.gaussian_filter(np.log1p(a[..., :3].mean(-1)), 0.7)
            self.steep.append(np.stack(np.gradient(l)))
        del self.then, self.now

    def likeness(self, s, m):
        """How like each other the two photographs are there (1 the same), whichever way the light fell: by their edges."""
        a, b = (np.hypot(*g[(slice(None), *s)]) for g in self.steep)
        best = -1
        for i in range(-3, 4):
            for j in range(-3, 4):
                c = np.roll(b, (i, j), (0, 1))
                best = max(best, float(np.corrcoef(a[m], c[m])[0, 1]))
        return best

    def kept_tone(self, s, m):
        """Whether it differs from the ground round it: a place that has the tone of its surroundings now, and had not then, is bare."""
        inner, outer = nd.binary_erosion(m, iterations=1), nd.binary_dilation(m, iterations=6) & ~nd.binary_dilation(m, iterations=2)
        if not inner.any() or not outer.any(): return True
        apart = [float(np.abs(np.median(a[s][inner], 0) - np.median(a[s][outer], 0)).mean()) for a in self.tone]
        return apart[1] >= 12 or apart[1] >= 0.6 * apart[0]

    def edges(self, g, year):
        """How much of an outline is an edge in a photograph, by how much more than what lies around: 1 is no more than chance."""
        ring = max(getattr(g, 'geoms', [g]), key=lambda p: p.area).exterior
        c = np.array(ring.coords); d = np.diff(c, axis=0); long = np.hypot(*d.T); keep = long > 1.5
        at, normal = [], []
        for p, v, l in zip(c[:-1][keep], d[keep], long[keep]):
            t = np.arange(0.5, l, 0.5)
            at.append(p + v / l * t[:, None]); normal.append(np.tile((-v[1] / l, v[0] / l), (len(t), 1)))
        if not at: return 0.0
        at, normal = np.concatenate(at) * FINE, np.concatenate(normal)
        q = self.steep[year]
        def told(i, j):
            x, z = np.clip(at[:, 0] + i, 0, N - 1).astype(int), np.clip(at[:, 1] + j, 0, N - 1).astype(int)
            return float(np.abs(q[0][x, z] * normal[:, 0] + q[1][x, z] * normal[:, 1]).mean())
        there = max(told(i, j) for i in range(-3, 4) for j in range(-3, 4))
        around = np.mean([told(r * math.cos(a), r * math.sin(a)) for r in (9, 13, 17) for a in np.arange(0, 2 * math.pi, math.pi / 4)])
        return there / (around + 1e-6)

    def flat(self, s, m):
        """How much of a roof is of even planes: the share of its points that lie within 0.15 m of their neighbours' middle."""
        h = self.high[s]
        near = np.where(np.isfinite(h) & m, h, np.nan)
        stack = np.stack([np.roll(near, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)])
        with np.errstate(all='ignore'):
            import warnings
            with warnings.catch_warnings():
                warnings.simplefilter('ignore'); mid = np.nanmedian(stack, 0)
        q = np.isfinite(near)
        return float((np.abs(near - mid)[q] < 0.15).mean()) if q.any() else 0.0

# ── Where one really lies ──

def best_shift(m, roof, most=8):
    """By how much a shape lies off the roof under it (m), and how well the two then agree: (dx, dz, agreement, agreement as mapped)."""
    r = int(most * FINE)
    a, b = np.pad(m, r).astype(np.float32), np.pad(roof, r).astype(np.float32)
    F = np.fft.rfft2
    over = np.fft.irfft2(F(b) * np.conj(F(a)), a.shape)
    at = [(i, j) for i in range(-r, r + 1) for j in range(-r, r + 1) if math.hypot(i, j) <= r]
    whole = a.sum() + b.sum()
    o = np.array([over[i, j] for i, j in at]); o = o / (whole - o)
    k = int(o.argmax()); i, j = at[k]
    # Between the grid's points, by the parabola through the neighbours.
    def between(u, v, w): return 0 if u - 2 * v + w == 0 else float(np.clip((u - w) / (2 * (u - 2 * v + w)), -0.5, 0.5))
    y = lambda i, j: float(over[i, j] / (whole - over[i, j]))
    return (i + between(y(i - 1, j), y(i, j), y(i + 1, j))) / FINE, (j + between(y(i, j - 1), y(i, j), y(i, j + 1))) / FINE, float(o[k]), y(0, 0)

# ── A shape out of the lidar ──

def turn_of(m):
    """Which way a roof lies: that in which its edges are the most in line."""
    c = np.argwhere(m & ~nd.binary_erosion(m)).astype(float); best = None
    for d in np.arange(0, 90, 1.0):
        a = math.radians(d)
        u, v = c[:, 0] * math.cos(a) + c[:, 1] * math.sin(a), -c[:, 0] * math.sin(a) + c[:, 1] * math.cos(a)
        s = sum((np.bincount(np.round(q - q.min()).astype(int)) ** 2).sum() for q in (u, v))
        if best is None or s > best[0]: best = s, a
    return best[1] if best[1] < math.pi / 4 else best[1] - math.pi / 2

def squared(m, x0, z0):
    """The outlines round what is there, their walls all going one of two ways."""
    a = turn_of(m); R = 4; n = m.shape; c, s = math.cos(a), math.sin(a)
    P = np.array([[0, 0], [n[0], 0], [0, n[1]], [n[0], n[1]]]) / FINE
    U, V = P[:, 0] * c + P[:, 1] * s, -P[:, 0] * s + P[:, 1] * c
    u0, v0 = U.min() - 3, V.min() - 3
    nu, nv = int((U.max() - u0 + 3) * R), int((V.max() - v0 + 3) * R)
    uu, vv = np.meshgrid(u0 + (np.arange(nu) + 0.5) / R, v0 + (np.arange(nv) + 0.5) / R, indexing='ij')
    i, k = np.floor((uu * c - vv * s) * FINE).astype(int), np.floor((uu * s + vv * c) * FINE).astype(int)
    ok = (i >= 0) & (k >= 0) & (i < n[0]) & (k < n[1])
    g = np.zeros((nu, nv), bool); g[ok] = m[i[ok], k[ok]]
    w = int(1.6 * R) | 1
    g = nd.binary_closing(np.pad(g, w), np.ones((w, w)))[w:-w, w:-w]
    g = nd.binary_fill_holes(nd.binary_opening(g, np.ones((int(2.4 * R),) * 2)))
    def level(g):
        """Steps that lie near each other are one."""
        out = g.copy(); left = np.abs(np.diff(g.astype(int), axis=0)).sum(1).astype(float); cuts = {0, len(g)}
        while len(left) and left.max() > 1.2 * R:
            j = int(left.argmax()); cuts.add(j + 1); left[max(0, j - int(1.1 * R)):j + int(1.1 * R) + 1] = 0
        cuts = sorted(cuts)
        for p, q in zip(cuts, cuts[1:]): out[p:q] = g[p:q].mean(0) > 0.5
        return out
    for _ in range(3): g = level(level(g).T).T
    g = nd.binary_opening(g, np.ones((2 * R,) * 2))
    whole = unary_union([shape(q) for q, v in features.shapes(g.T.astype(np.uint8), mask=g.T) if v])
    out = []
    for p in getattr(whole, 'geoms', [whole]):
        if p.is_empty: continue
        q = Polygon([(x / R + u0, y / R + v0) for x, y in p.exterior.coords]).simplify(0.05)
        if q.area >= 18: out.append(affinity.translate(affinity.rotate(q, math.degrees(a), origin=(0, 0)), x0, z0))
    return out

# ── What is wrong ──

# A shift is worth making from so far (m), where the roof and the shape then agree so well, and by so much better than as mapped.
LEAST_SHIFT, AGREES, BETTER = 0.75, 0.8, 0.03
# How high above the ground one is of so many storeys (m).
def by_storeys(n): return n * 3.3 + 1

def stands(like, edges, area):
    """Whether what the lidar saw stands still: its edges are in the photograph of now as they were in that of then."""
    then, now = edges
    if area < 100 and now < 2.2: return False
    kept = now / max(then, 0.1)
    return kept >= 0.5 and like >= 0.4 or kept >= 0.7 and (like >= 0.25 or now >= 2.5) or kept >= 0.5 and now >= 2.5 and like >= 0.2

def number(text):
    try: return float(str(text).split()[0].rstrip('m'))
    except (ValueError, IndexError): return None
def told_height(t):
    h = number(t.get('height'))
    if h: return h
    n = number(t.get('building:levels'))
    return by_storeys(n) if n else None

def calibrate(folder, areas, ways, others, kept=()):
    """What is wrong in a part: `areas` and `ways` are the map's as they are, `others` Overture's buildings (shape, what is told of it), all in cells; `kept` those never moved."""
    M = Measured(folder)
    whole = box(0, 0, SIZE, SIZE)
    own = whole if IS_FIRST else box(PAD, PAD, SIZE - PAD, SIZE - PAD)
    there = lambda x, z: [round(float(x) - PAD + PART[0], 2), round(float(z) - PAD + PART[1], 2)]
    def ring(g):
        # (Pinched to nothing at a corner, an outline may cross itself once it is rounded: there it is parted, and the larger half is the building.)
        for by in (0, 0.1, 0.2, 0.4, 0.8):
            p = g.buffer(-by, join_style='mitre').buffer(by, join_style='mitre') if by else g
            told = [there(x, z) for x, z in max(getattr(p, 'geoms', [p]), key=lambda p: p.area).exterior.coords[:-1]]
            if Polygon(told).is_valid: break
        return told
    out = dict(moved={}, roofs={}, new=[], doubts=[])
    def doubt(what, g, **more): out['doubts'].append(dict(what=what, at=there(*g.representative_point().coords[0]), area=round(g.area), **more))

    covered = np.zeros((N, N), bool)
    for t, g, i in areas:
        if covers(t) and g.intersects(whole): covered |= raster(g)
    for t, g, i in ways:
        if t.get('bridge') or t.get('highway') == 'corridor': covered |= raster(g.buffer(6))
    built = [(t, g, i) for t, g, i in areas if is_built(t) and g.area >= 20 and g.intersects(whole)]
    of_osm = {}
    for g, o in others:
        for s in o['sources']:
            if s['r'] and s['d'] == 'OpenStreetMap': of_osm[int(s['r'][1:].split('@')[0])] = o

    # Those that touch lie together, and are moved together.
    tree = shapely.STRtree([g for _, g, _ in built])
    group = list(range(len(built)))
    def first(k):
        while group[k] != k: k = group[k]
        return k
    for k, (_, g, _) in enumerate(built):
        for j in tree.query(g.buffer(0.8)):
            if j > k and built[j][1].distance(g) < 0.8: group[first(j)] = first(k)
    groups = {}
    for k in range(len(built)): groups.setdefault(first(k), []).append(k)
    for ks in groups.values():
        g = unary_union([built[k][1] for k in ks])
        if not own.contains(g.representative_point()) or any(built[k][2] in kept for k in ks) or not whole.contains(g.envelope): continue
        s = window(g.bounds, 10); m = raster(g)[s]
        if m.sum() < 60 or M.roof[s][m].mean() < 0.4: continue
        roof = M.roof[s] & ~(covered[s] & ~m) & nd.binary_dilation(m, iterations=16)
        dx, dz, agrees, before = best_shift(m, roof)
        if math.hypot(dx, dz) < LEAST_SHIFT or agrees - before < BETTER: continue
        there_ = affinity.translate(g, dx, dz)
        like = M.likeness(s, nd.binary_dilation(m, iterations=5))
        near = [built[j][1] for j in tree.query(there_) if j not in ks]
        crowded = sum(there_.intersection(q).area - g.intersection(q).area for q in near) > 1
        # (A roof that is no longer there says nothing of where the one of now lies.)
        if agrees >= AGREES and not crowded and M.edges(there_, 1) >= 0.7 * M.edges(g, 1) and (like >= 0.3 or stands(like, (M.edges(there_, 0), M.edges(there_, 1)), g.area) and M.edges(there_, 1) > M.edges(g, 1)):
            for k in ks: out['moved'][str(built[k][2])] = [round(dx, 2), round(dz, 2)]
        elif agrees >= AGREES: doubt('moved', g, id=built[ks[0]][2], ids=[built[k][2] for k in ks], by=[round(dx, 2), round(dz, 2)])

    # How high, where the lidar saw something else, or nothing.
    for t, g, i in built:
        if not own.contains(g.representative_point()) or g.area < 60 or i in kept: continue
        s = window(g.bounds, 4); m = raster(g)[s]
        h = M.high[s][m]; h = h[np.isfinite(h)]
        seen, told = float(M.roof[s][m].mean()), told_height(t)
        if seen < 0.3:
            o = of_osm.get(i)
            if not told and o and o['height'] and any(q['p'] == '/properties/height' and q['d'] != 'USGS Lidar' for q in o['sources']): out['roofs'][str(i)] = [dict(high=round(o['height'], 1))]
            elif not told and g.area > 150 and t['building'] != 'roof': doubt('height', g, id=i)
            continue
        if number(t.get('height')) and told > 1.12 * h.max() and told > h.max() + 8: out['roofs'][str(i)] = [dict(high=told)]
        low = np.percentile(h, 90) < 15
        if low and g.area > 100:
            like, e = M.likeness(s, nd.binary_dilation(m, iterations=5)), [M.edges(g, 0), M.edges(g, 1)]
            if like < 0.12 and e[1] < 0.75 * e[0]: doubt('gone', g, id=i, like=round(like, 2))
            elif like < 0.25 and g.area > 1500: doubt('rebuilt', g, id=i, like=round(like, 2))

    # What the map has not: first by the others' own outlines, then by the lidar's.
    taken = covered.copy()
    for g, o in sorted(((g, o) for g, o in others if o['sources'][0]['d'] != 'OpenStreetMap'), key=lambda q: -q[0].area):
        if g.area < 40 or not own.contains(g.representative_point()): continue
        s = window(g.bounds, 6); m = raster(g)[s]
        if not m.any() or taken[s][m].mean() > 0.2: continue
        roof = M.roof[s] & ~taken[s]
        seen, like, e = float(roof[m].mean()), M.likeness(s, nd.binary_dilation(m, iterations=5)), (M.edges(g, 0), M.edges(g, 1))
        green = float((M.green[1][s][m] > 0.12).mean())
        found = dict(tags=dict(building='yes'), by=o['sources'][0]['d'])
        if seen >= 0.5 and stands(like, e, g.area) and green < 0.5 and M.kept_tone(s, m) and M.flat(s, m) > 0.85:
            dx, dz, agrees, _ = best_shift(m, roof & nd.binary_dilation(m, iterations=8), 3)
            if agrees > 0.6: g = affinity.translate(g, dx, dz)
        elif seen < 0.2 and e[1] >= 3 and e[1] > 1.2 * e[0] and like < 0.5: found['high'] = round(o['height'] or 4, 1)
        else:
            if seen >= 0.5 and g.area >= 100 and e[1] >= 1.8 and like > 0.1: doubt('missing', g, by=found['by'], like=round(like, 2), shape=ring(g))
            continue
        out['new'].append(dict(**found, shape=ring(g))); taken |= raster(g)
    free = nd.binary_opening(M.roof & ~nd.binary_dilation(taken, iterations=3), iterations=2)
    label, _ = nd.label(free)
    for j, sl in enumerate(nd.find_objects(label), 1):
        m = label[sl] == j
        if m.sum() / FINE ** 2 < 100: continue
        shapes = squared(m, sl[0].start / FINE, sl[1].start / FINE)
        if not shapes: continue
        g = max(shapes, key=lambda p: p.area)
        if g.area < 100 or not own.contains(g.representative_point()): continue
        s = window(g.bounds, 4); m = label[s] == j; r = raster(g)[s]
        like, e, flat = M.likeness(s, nd.binary_dilation(m, iterations=5)), (M.edges(g, 0), M.edges(g, 1)), M.flat(s, m)
        fits, joins = float((r & m).sum() / (r | m).sum()), float(covered[s][nd.binary_dilation(m, iterations=4) & ~m].mean())
        if not stands(like, e, g.area): continue
        h = float(np.nanmedian(M.high[s][m]))
        green = float((M.green[1][s][m] > 0.12).mean())
        if like >= 0.35 and flat >= 0.9 and fits >= 0.9 and h >= 2.6 and joins < 0.05 and green < 0.45 and M.kept_tone(s, m) and g.area >= 120:
            out['new'].append(dict(tags=dict(building='yes'), by='lidar', shape=ring(g)))
        elif any(math.dist(d['at'], there(*g.representative_point().coords[0])) < 12 for d in out['doubts'] if d['what'] == 'missing'): continue
        elif green < 0.45 and (g.area >= 150 or joins < 0.05): doubt('joined' if joins >= 0.05 else 'missing', g, by='lidar', high=round(h, 1), like=round(like, 2), shape=ring(g))
    return out
