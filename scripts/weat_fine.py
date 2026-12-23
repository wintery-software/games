"""What makes a part of Weat's land finer than its cells (src/weat/fine.ts): surfaces with their true edges, painted
lines, sloping ground, and buildings with a skin of real walls, windows and balconies over their cells.

A part of it is told by hand, in shapes (weat_block.py). Everything here is drawn over the land's own cells, which keep
what one walks on, digs and builds against; whatever is drawn over a cell goes as that cell does.
"""
import math, struct
from collections import defaultdict
import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

SIZE, HEIGHT, CHUNK = 1024, 64, 16
# Points are kept in steps of 1/80 m.
STEP = 80
TILES = ['smooth', 'lawn', 'grit', 'flags', 'bond', 'slats', 'pane']
PIECES = ['blank', 'window', 'narrow', 'glass', 'balcony', 'shop', 'louvre', 'garage', 'door', 'gate']
CODES = {'-': 'blank', 'w': 'window', 'n': 'narrow', 'g': 'glass', 'b': 'balcony', 'r': 'shop', 'l': 'louvre', 'd': 'garage', 'D': 'door', 'G': 'gate'}
SIDES = ((1, 0), (0, 1), (-1, 0), (0, -1))
PARAPET, INFILL, BELT, GROUND, AWNING, INNER_A, INNER_B = 1, 2, 4, 8, 16, 32, 64


class Tones:
    """The colours it is drawn in: each a colour, the tile it is laid with, and, of the first 31, what its cells are of."""
    def __init__(self, cells, more):
        self.names = {}
        self.list = [['#ffffff', 0]]
        self.cells = {}
        for name, (colour, tile, value) in cells.items():
            self.cells[name] = value | len(self.list) << 11
            self.add(name, colour, tile)
        assert len(self.list) <= 32
        for name, (colour, tile) in more.items(): self.add(name, colour, tile)
    def add(self, name, colour, tile):
        self.names[name] = len(self.list)
        self.list.append([colour, TILES.index(tile)])
    def __getitem__(self, name): return self.names[name]


def polygons(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polygons(q)]

def convex(p):
    """A shape as convex ones, corner after corner as they are seen from above."""
    p = orient(p, -1)
    c = list(p.exterior.coords)[:-1]
    n = len(c)
    turns = [(c[(i + 1) % n][0] - c[i][0]) * (c[(i + 2) % n][1] - c[(i + 1) % n][1]) - (c[(i + 1) % n][1] - c[i][1]) * (c[(i + 2) % n][0] - c[(i + 1) % n][0]) for i in range(n)]
    if not p.interiors and all(t < 1e-6 for t in turns): return [c]
    return [list(orient(t, -1).exterior.coords)[:-1] for t in polygons(shapely.constrained_delaunay_triangles(p))]

def coverage(g, K=8):
    """How much of each cell a shape covers: where it begins, and a grid of it."""
    from PIL import Image, ImageDraw
    x0, z0, x1, z1 = g.bounds
    x0, z0, x1, z1 = int(x0) - 1, int(z0) - 1, int(x1) + 2, int(z1) + 2
    im = Image.new('L', ((x1 - x0) * K, (z1 - z0) * K))
    d = ImageDraw.Draw(im)
    q = lambda ring: [((x - x0) * K - 0.5, (z - z0) * K - 0.5) for x, z in ring.coords]
    for p in polygons(g):
        d.polygon(q(p.exterior), fill=1)
        for hole in p.interiors: d.polygon(q(hole), fill=0)
    return (slice(x0, x1), slice(z0, z1)), np.asarray(im, np.float32).reshape(z1 - z0, K, x1 - x0, K).mean((1, 3)).T


class Fine:
    def __init__(self, tones):
        self.tones = tones
        self.tops = defaultdict(list)      # (x, z, y2) -> [(tone, isPaint, points)]
        self.pieces = []
        self.boxes = []
        self.corners = None                # (x, z) of the cells' corners -> height

    # ── Surfaces ──

    def lay(self, domain, layers, mine, paint=(), under=None):
        """
        Lays shapes, each over those before it, on the cells of `mine` (a set of (x, z) -> twice the height of their
        tops): what each cell is mostly of is given back, and those of more than one are drawn as the shapes are. What
        lies over the edge of `mine` is drawn with the cell beside it. Each goes on a little `under` what stands there.
        """
        if under is not None: layers = [(name, g.union(g.buffer(0.1).intersection(under))) for name, g in layers]
        left = domain
        parts = defaultdict(list)
        for name, g in reversed(layers):
            if left.is_empty: break
            parts[name].append(left.intersection(g))
            left = left.difference(g)
        shapes, names = [], []
        for name, gs in parts.items():
            for p in polygons(shapely.set_precision(unary_union(gs), 1 / STEP)):
                if p.area > 0.002: shapes.append(p); names.append(name)
        near = {}
        for (x, z) in mine:
            for dx in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    at = (x + dx, z + dz)
                    if at in mine or at in near and abs(dx) + abs(dz) > near[at][0]: continue
                    near[at] = (abs(dx) + abs(dz), x, z)
        spots = [*mine, *near]
        boxes = shapely.box([s[0] for s in spots], [s[1] for s in spots], [s[0] + 1 for s in spots], [s[1] + 1 for s in spots])
        whole = {}
        found = self.met(shapes, boxes)
        most = {}
        mixed = defaultdict(list)
        for b, s, g in found:
            spot = spots[b]
            if g is None:
                if spot in mine: whole[spot] = names[s]; continue
                g = boxes[b]
            a = g.area
            if a < 0.0015: continue
            mixed[spot].append((names[s], g))
            if spot in mine and a > most.get(spot, (0,))[0]: most[spot] = (a, names[s])
        for spot, gs in mixed.items():
            owner = spot if spot in mine else near[spot][1:]
            if spot in mine and len({n for n, _ in gs}) == 1 and sum(g.area for _, g in gs) > 0.995: continue
            for name, g in gs:
                for p in polygons(g):
                    for c in convex(p): self.tops[(*owner, mine[owner])].append((self.tones[name], False, c))
        # (A cell only its neighbour's sliver is drawn with is still to be drawn whole.)
        for spot, name in whole.items():
            key = (*spot, mine[spot])
            if key in self.tops and not any(not f and all(-1e-6 <= px - spot[0] <= 1 + 1e-6 and -1e-6 <= pz - spot[1] <= 1 + 1e-6 for px, pz in c) for _, f, c in self.tops[key]):
                self.tops[key].append((self.tones[name], False, convex(box(spot[0], spot[1], spot[0] + 1, spot[1] + 1))[0]))
        shapes, names = [], []
        for name, g in paint:
            for p in polygons(g.intersection(domain)): shapes.append(p); names.append(name)
        if shapes:
            for b, s, g in self.met(shapes, boxes):
                spot = spots[b]
                owner = spot if spot in mine else near[spot][1:]
                for p in polygons(boxes[b] if g is None else g):
                    if p.area > 0.0008:
                        for c in convex(p): self.tops[(*owner, mine[owner])].append((self.tones[names[s]], True, c))
        return {**{k: v[1] for k, v in most.items()}, **whole}

    @staticmethod
    def met(shapes, boxes):
        """Which shape meets which cell, and in what (None: all of the cell)."""
        shapes = np.array(shapes, object)
        for s in shapes: shapely.prepare(s)
        tree = STRtree(shapes)
        b, s = tree.query(boxes, predicate='intersects')
        covered = shapely.covers(shapes[s], boxes[b])
        out = [(int(i), int(j), None) for i, j in zip(b[covered], s[covered])]
        b, s = b[~covered], s[~covered]
        cut = shapely.intersection(shapes[s], boxes[b])
        return out + [(int(i), int(j), g) for i, j, g in zip(b, s, cut)]

    # ── Buildings ──

    def raise_model(self, cells, level, model, tools):
        """
        A building told by hand: its masses (each a shape and how high it is; a later one stands over an earlier), its
        storeys, and strips along its walls that say what each stretch of them is.
        """
        base, storeys = model['base'], model['storeys']
        masses = [(g if isinstance(g, (Polygon, MultiPolygon)) else Polygon(g).buffer(0), top) for g, top in model['masses']]
        by_top = defaultdict(list)
        over = Polygon()
        for g, top in reversed(masses):
            by_top[top].append(g.difference(over))
            over = over.union(g)
        parts = {top: unary_union(gs).buffer(0.02, join_style='mitre').buffer(-0.02, join_style='mitre') for top, gs in by_top.items()}
        whole = unary_union(list(parts.values())).buffer(0.02, join_style='mitre').buffer(-0.02, join_style='mitre')
        s, cover = coverage(whole)
        x0, z0 = s[0].start, s[1].start
        T = np.zeros(cover.shape, int)
        best = np.zeros(cover.shape, np.float32)
        for top, g in parts.items():
            q, c = coverage(g)
            a = np.zeros_like(best)
            a[q[0].start - x0:q[0].stop - x0, q[1].start - z0:q[1].stop - z0] = c
            T = np.where(a > best, top, T)
            best = np.maximum(best, a)
        m = cover >= 0.5
        T[~m] = 0
        P = np.pad(T, 1)
        lowest = np.min([P[1 + dx:P.shape[0] - 1 + dx, 1 + dz:P.shape[1] - 1 + dz] for dx in (-1, 0, 1) for dz in (-1, 0, 1)], 0)
        floors = [f for f in storeys if f < max(parts)]
        wall = self.tones.cells['wall']
        level[s][m] = base
        cells[s][m] = 0
        for x, z in np.argwhere(m):
            c = cells[x + x0, z + z0]
            c[:base - 4], c[base - 4:base] = tools['stone'], tools['floor']
            t = T[x, z]
            for f in floors:
                if 0 < f < t: c[base + f - 1] = tools['floor']
            if lowest[x, z] < t: c[base + lowest[x, z] - (1 if lowest[x, z] else 0):base + t] = wall
            c[base + t - 1] = self.tones.cells['roof']
        # The way from floor to floor.
        lived = [f for f in floors if f < model['roof']]
        rooms = [m & (T - f >= 2) for f in lived]
        inner = tools['nd'].binary_erosion(m, np.ones((3, 3)))
        tools['stairs'](cells, m, [base + f for f in lived] + [base + model['roof']], 0, rooms, x0, z0, tools['nd'], tools['floor'], True)
        for k, f in enumerate(lived):
            up = [g for g in storeys if g > f][0] if any(g > f for g in storeys) else model['roof']
            for x, z in np.argwhere(rooms[k] & inner):
                y = base + min(up, T[x, z]) - 2
                if (x + x0) % 10 == 5 and (z + z0) % 10 == 5 and y > base + f + 1 and not cells[x + x0, z + z0, y]: cells[x + x0, z + z0, y] = tools['lamp']
        # Its roofs.
        for top, g in parts.items():
            mine = {(int(x + x0), int(z + z0)): 2 * (base + top) for x, z in np.argwhere(T == top)}
            if not mine: continue
            # (A little under the walls that stand on it, and a little short of its own edge: no gap is seen by either.)
            lower = unary_union([h for t, h in parts.items() if t < top])
            domain = g.buffer(0.06, join_style='mitre').intersection(whole.buffer(-0.012, join_style='mitre')).difference(lower.buffer(0.012, join_style='mitre'))
            layers = [('roof', g.buffer(1)), *model['roofs'].get(top, [])]
            for (x, z), name in self.lay(domain, layers, mine, under=domain.difference(g)).items():
                # (Open where the stairs come out.)
                if cells[x, z, base + top - 1]: cells[x, z, base + top - 1] = self.tones.cells[name]
        self.skin(cells, model, parts, T, x0, z0)
        for b in model.get('boxes', ()): self.box(*b)
        return whole, {(int(x + x0), int(z + z0)): int(T[x, z]) for x, z in np.argwhere(m)}

    def skin(self, cells, model, parts, T, x0, z0):
        base, storeys = model['base'], [*model['storeys'], max(parts)]
        prepared = {top: shapely.prepared.prep(g) for top, g in parts.items()}
        def top_at(p): return next((top for top, g in prepared.items() if g.contains(p)), 0)
        # Each stretch of wall: from where to where, how low and how high it shows, and what it is.
        walls = []
        for top, g in parts.items():
            for p in polygons(g):
                for i, ring in enumerate((p.exterior, *p.interiors)):
                    # (From the left to the right of whoever sees it from outside.)
                    c = list(ring.simplify(0.03).coords)
                    if ring.is_ccw != (i > 0): c = c[::-1]
                    ways = [((b[0] - a[0]) / math.dist(a, b), (b[1] - a[1]) / math.dist(a, b)) for a, b in zip(c, c[1:])]
                    # (Where the wall turns towards who sees it, what stands along its top goes on round the corner.)
                    turns = [-u[1] * v[0] + u[0] * v[1] > 0.2 for u, v in zip(ways, ways[1:] + ways[:1])]
                    was = None
                    for k, (a, b) in enumerate(zip(c, c[1:])):
                        some, foot = self.stretch(a, b, top, top_at, model), self.stretch(a, b, top, top_at, model, True)
                        # (One way in for cars may lie under more than one bay.)
                        for v, w in reversed(list(zip(foot, foot[1:]))):
                            if v['style']['bay'] == w['style']['bay'] == 'G' and v['b'] == w['a']: v['b'], v['w'] = w['b'], v['w'] + w['w']; foot.remove(w)
                        if not some: continue
                        if turns[k - 1]: some[0]['corner'] = INNER_A
                        if turns[k]: some[-1]['corner'] = some[-1].get('corner', 0) | INNER_B
                        # (A short piece round a corner is of what is before it.)
                        if was and math.dist(a, b) < 1.5:
                            for w in some: w['style'] = w['style'] or was
                        was = some[-1]['style']
                        walls += some + foot
        # Which of the cells' open sides each is over.
        A = np.array([w['a'] for w in walls]); B = np.array([w['b'] for w in walls])
        L = np.hypot(*(B - A).T)
        U = (B - A) / L[:, None]
        N = np.stack([-U[:, 1], U[:, 0]], 1)
        low, high = np.array([w['low'] for w in walls]), np.array([w['high'] for w in walls])
        first, last = np.array([w['first'] for w in walls]), np.array([w['last'] for w in walls])
        bound = defaultdict(set)
        P = np.pad(T, 1)
        for x, z in np.argwhere(T):
            for k, (dx, dz) in enumerate(SIDES):
                beside = P[x + 1 + dx, z + 1 + dz]
                if beside >= T[x, z]: continue
                q = np.array([x + x0 + 0.5 + dx * 0.5, z + z0 + 0.5 + dz * 0.5])
                along = ((q - A) * U).sum(1)
                off = np.abs(((q - A) * N).sum(1))
                away = np.maximum(0, np.maximum(-along, along - L))
                rate = np.hypot(off, away) + np.where(N @ np.array([dx, dz]) > 0.3, 0, 9)
                for i, f in enumerate(storeys[:-1]):
                    y0, y1 = max(f, beside), min(storeys[i + 1], T[x, z])
                    if y0 >= y1: continue
                    r = rate + np.where((low < y1) & (high > y0) & (first <= i) & (last > i), 0, 9)
                    j = int(r.argmin())
                    if r[j] < 2.2: bound[(j, i)].add((int(x + x0), int(z + z0), k))
        for j, w in enumerate(walls):
            for i, f in enumerate(storeys[:-1]):
                y0, y1 = max(f, w['low']), min(storeys[i + 1], w['high'])
                if y0 >= y1 or not w['first'] <= i < w['last']: continue
                kind, tone, flags, trim = self.look(w, i, y0, y1, model)
                columns = sorted(bound.get((j, i), ()))
                if kind == 'garage':
                    # A shutter goes up through all the storeys its bay is of.
                    if i > w['first']: continue
                    y1 = storeys[w['last']]
                extra = []
                if kind in ('door', 'gate'):
                    # A way in: through every cell of the wall there.
                    clear = 2 if kind == 'door' else min(3, y1 - y0)
                    for x, z, k in columns:
                        is_wall = cells[x, z, base + y0] & 63 == self.tones.cells['wall'] & 63
                        for d in range(3):
                            if d and not cells[x - SIDES[k][0] * d, z - SIDES[k][1] * d, base + y0]: break
                            X, Z = x - SIDES[k][0] * d, z - SIDES[k][1] * d
                            if (cells[X, Z, base + y0] & 63) == (self.tones.cells['wall'] & 63): cells[X, Z, base + y0:base + y0 + clear] = 0
                        if not is_wall: continue
                        cells[x, z, base + y0 - 1] = self.tones.cells['walk' if kind == 'door' else 'bay']
                        # (The walls beside it reach a little out before the wall as it is drawn: their sides are not seen.)
                        for q, (dx, dz) in enumerate(SIDES):
                            if dx * SIDES[k][0] + dz * SIDES[k][1] == 0 and cells[x - dx, z - dz, base + y0] & 63 == self.tones.cells['wall'] & 63: extra.append((x - dx, z - dz, q))
                self.pieces.append(dict(kind=PIECES.index(kind), tone=self.tones[tone], trim=self.tones[trim], flags=flags, a=w['a'], b=w['b'], y=base + y0, h=y1 - y0, columns=[*columns, *extra]))

        # (What a way in was cut through is no longer another wall's.)
        doors = {(x, z, p['y']): p for p in self.pieces if PIECES[p['kind']] in ('door', 'gate') for x, z, _ in p['columns']}
        for p in self.pieces:
            if PIECES[p['kind']] in ('door', 'gate'): continue
            whole = [c for c in p['columns'] if cells[c[0], c[1], p['y']:p['y'] + p['h']].all()]
            for c in p['columns']:
                near = [doors.get((c[0] + i, c[1] + j, p['y'])) for i in range(-2, 3) for j in range(-2, 3)]
                if c not in whole: next((d for d in near if d), p)['columns'].append(c)
            p['columns'] = whole

    def stretch(self, a, b, top, top_at, model, is_foot=False):
        """The bays of a length of wall; `is_foot`: only those that stand at the foot of others and are not as wide (`foot`)."""
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        if l < 0.05: return []
        ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
        nx, nz = -uz, ux
        # The strip it is on: the nearest that goes its way.
        best = None
        for s in model['strips']:
            (ax, az), (bx, bz) = s['a'], s['b']
            L = math.hypot(bx - ax, bz - az)
            vx, vz = (bx - ax) / L, (bz - az) / L
            if vx * ux + vz * uz < 0.995: continue
            mx, mz = (a[0] + b[0]) / 2 - ax, (a[1] + b[1]) / 2 - az
            off, along = mx * -vz + mz * vx, mx * vx + mz * vz
            if -s.get('deep', 5.5) < off < 3 and -0.5 < along < L + 0.5 and (best is None or abs(off) < best[0]):
                best = (abs(off), s, (a[0] - ax) * vx + (a[1] - az) * vz)
        bays = best[1]['foot' if is_foot else 'bays'] if best else []
        if is_foot and not any(r for _, r in bays): return []
        cuts = {0.0, l}
        if best:
            for at, _ in bays: cuts.add(at - best[2])
        else:
            n = max(1, round(l / 3.8))
            for k in range(1, n): cuts.add(l * k / n)
        # Where what stands before it goes up or down.
        beside = lambda d: top_at(Point(a[0] + ux * d + nx * 0.3, a[1] + uz * d + nz * 0.3))
        d, was = 0.1, beside(0.1)
        while d < l:
            now = beside(d)
            if now != was: cuts.add(d - 0.05); was = now
            d += 0.1
        cuts = sorted(c for c in cuts if 0 <= c <= l)
        clean = [cuts[0]]
        for c in cuts[1:]:
            if c - clean[-1] > 0.12: clean.append(c)
        clean[-1] = l
        out = []
        for c, e in zip(clean, clean[1:]):
            mid = (c + e) / 2
            low = beside(mid)
            if low >= top: continue
            style = None
            if best: style = next((r for at, r in reversed(bays) if at - best[2] <= mid + 1e-6), None)
            if is_foot and not style: continue
            high = style['high'] if style and style.get('high') else 0
            out.append(dict(first=0 if is_foot else high, last=high if is_foot else 99, a=(a[0] + ux * c, a[1] + uz * c), b=(a[0] + ux * e, a[1] + uz * e), low=low, high=top, style=style, w=e - c))
        return out

    def look(self, w, i, y0, y1, model):
        """What a stretch of wall is on one storey."""
        s = w['style'] or model['style']
        is_top = y1 == w['high']
        n = s.get('low', 2)
        is_base = i < n and s.get('base')
        code = s['base'][0] if is_base else s['bay']
        tone = s['base'][1] if is_base else s['attic'] if s.get('attic') and is_top and w['high'] - w['low'] > 3 else s['wall']
        flags = (PARAPET | w.get('corner', 0) if is_top else 0) | (GROUND if y0 == 0 else 0)
        if s.get('infill') and not is_base and not is_top: flags |= INFILL
        if is_base and i == n - 1 and s.get('base'): flags |= BELT
        if is_base and s.get('awning') and i == 0: flags |= AWNING
        kind = CODES[code]
        if kind == 'door' and y0 != w['low']: kind = 'window'
        if kind == 'gate' and y0 != w['low']: kind = 'blank'
        if kind == 'garage' and y0 != w['low'] and w['last'] == 99: kind = 'louvre'
        if kind == 'shop' and y0 > 0 and not is_base: kind = 'window'
        if y1 - y0 < 2 or w['w'] < 1.0: kind = 'blank'
        elif w['w'] < 2 and kind == 'window': kind = 'narrow'
        return kind, tone, flags, s.get('trim', 'frame')

    # ── What stands about ──

    def box(self, x, z, y, w, d, h, tone, turn=0.0, under=None):
        """A box standing at a height, `w` across its turn and `d` along it; `under`: the cell it stands on."""
        self.boxes.append((x, z, y, w, d, h, self.tones[tone], turn, under or (math.floor(x), math.ceil(y) - 1, math.floor(z))))

    # ── The file (src/weat/fine.ts) ──

    def bytes(self):
        """Each square's: its ground's heights, its tops, its walls' pieces, and its boxes."""
        n = SIZE // CHUNK
        tops, pieces, boxes = ([[] for _ in range(n * n)] for _ in range(3))
        of = lambda x, z: int(x) // CHUNK * n + int(z) // CHUNK
        for (x, z, y2), gs in sorted(self.tops.items()):
            out = bytearray([(x % CHUNK) << 4 | z % CHUNK, y2, len(gs)])
            assert len(gs) < 256, (x, z)
            for tone, is_paint, c in gs:
                c = [(round((px - x + 1) * STEP), round((pz - z + 1) * STEP)) for px, pz in c]
                out += bytes([tone, len(c) | (128 if is_paint else 0)])
                for px, pz in c: out += bytes([min(255, max(0, px)), min(255, max(0, pz))])
            tops[of(x, z)].append(bytes(out))
        for p in self.pieces:
            home = of((p['a'][0] + p['b'][0]) / 2, (p['a'][1] + p['b'][1]) / 2)
            for c in {home, *(of(x, z) for x, z, _ in p['columns'])}:
                x0, z0 = c // n * CHUNK, c % n * CHUNK
                q = lambda v, o: round((v - o) * STEP)
                out = struct.pack('<BBBBhhhhBBB', p['kind'] | (0 if c == home else 128), p['tone'], p['trim'], p['flags'], q(p['a'][0], x0), q(p['a'][1], z0), q(p['b'][0], x0), q(p['b'][1], z0), p['y'], p['h'], len(p['columns']))
                for x, z, k in p['columns']: out += bytes([x - x0 + 64, z - z0 + 64, k])
                pieces[c].append(out)
        for x, z, y, w, d, h, tone, turn, (ux, uy, uz) in self.boxes:
            c = of(ux, uz)
            x0, z0 = c // n * CHUNK, c % n * CHUNK
            boxes[c].append(struct.pack('<hhHBBBBBBBB', round((x - x0) * STEP), round((z - z0) * STEP), round(y * 256), min(255, round(w * 16)), min(255, round(d * 16)), min(255, round(h * 16)), tone, round(turn / math.pi * 256) % 256, ux - x0, uy, uz - z0))
        out = []
        for c in range(n * n):
            X, Z = c // n * CHUNK, c % n * CHUNK
            high = self.corners[X:X + CHUNK + 1, Z:Z + CHUNK + 1]
            has = np.isfinite(high).any()
            if not (has or tops[c] or pieces[c] or boxes[c]): out.append(b''); continue
            b = bytes([1 if has else 0])
            if has:
                full = np.zeros((CHUNK + 1, CHUNK + 1))
                full[:high.shape[0], :high.shape[1]] = np.nan_to_num(high, nan=0)
                b += np.round(full * 256).astype('<u2').tobytes()
            for part in (tops[c], pieces[c], boxes[c]): b += struct.pack('<H', len(part)) + b''.join(part)
            out.append(b)
        return out
