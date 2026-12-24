"""What makes a part of Weat's land finer than its cells (src/weat/fine.ts): surfaces with their true edges, painted
lines, sloping ground, and buildings with a skin of real walls, windows and balconies over their cells.

It is told in shapes: a block of it by hand (weat_block.py), the rest out of what the map and the lidar have, and the
buildings there are photographs of after those (weat_town.py). Everything here is drawn over the land's own cells, which keep
what one walks on, digs and builds against; whatever is drawn over a cell goes as that cell does.
"""
import math, struct
from collections import defaultdict
import numpy as np
import shapely
from scipy import ndimage
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import substring, unary_union

from weat_part import SIZE

HEIGHT, CHUNK = 64, 16
# Points are kept in steps of 1/80 m.
STEP = 80
TILES = ['smooth', 'lawn', 'grit', 'flags', 'bond', 'slats', 'pane', 'ribs', 'shingle', 'clay', 'solar']
PIECES = ['blank', 'window', 'narrow', 'glass', 'balcony', 'shop', 'louvre', 'garage', 'door', 'gate', 'panel', 'open', 'ribbon', 'fins', 'dock', 'sash', 'hangar', 'blades']
CODES = {'-': 'blank', 'w': 'window', 'n': 'narrow', 'g': 'glass', 'b': 'balcony', 'r': 'shop', 'l': 'louvre', 'd': 'garage', 'D': 'door', 'S': 'door', 'G': 'gate', 'p': 'panel', 'o': 'open', 'i': 'ribbon', 'f': 'fins', 'k': 'dock', 's': 'sash', 'h': 'hangar', 'v': 'blades'}
SIDES = ((1, 0), (0, 1), (-1, 0), (0, -1))
# How wide the squares are that a building's walls are looked up by, in cells.
SQUARE = 32
PARAPET, INFILL, BELT, GROUND, AWNING, INNER_A, INNER_B, SOLID = 1, 2, 4, 8, 16, 32, 64, 128
# No piece of a wall is longer (m): the file tells its cells by a byte each way from their square.
LONGEST = 60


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
    return joined([list(orient(t, -1).exterior.coords)[:-1] for t in polygons(shapely.constrained_delaunay_triangles(p))])

def joined(parts):
    """Shapes side by side, put together wherever two of them make one that is still convex."""
    of = {(c[i - 1], c[i]): k for k, c in enumerate(parts) for i in range(len(c))}
    turn = lambda a, b, c: (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
    for (a, b), k in list(of.items()):
        k, o = of.get((a, b)), of.get((b, a))
        if k is None or o is None or k == o: continue
        c, d = parts[k], parts[o]
        i, j = c.index(b), d.index(a)
        c, d = c[i:] + c[:i], d[j:] + d[:j]          # b … a, and a … b
        if len(c) + len(d) > 12 or turn(c[-2], a, d[1]) > 1e-7 or turn(d[-2], b, c[1]) > 1e-7: continue
        both = c + d[1:-1]
        parts[k], parts[o] = both, None
        del of[(a, b)], of[(b, a)]
        for i in range(len(both)): of[(both[i - 1], both[i])] = k
    return [c for c in parts if c]

def ease(level, street):
    """A street has no step of a whole cell in it, which no car gets up, only of half a one: what is too high is lowered."""
    for _ in range(12):
        for axis, by in ((0, 1), (0, -1), (1, 1), (1, -1)):
            up = level - np.roll(level, by, axis)
            level[street & np.roll(street, by, axis) & (up > 0.5) & (up <= 1.5)] -= 0.5

def ramp(level, street, deck):
    """Beside a bridge a street goes up to it, by half a cell at a time (`deck`: how high the bridge is, NaN off it)."""
    raised = np.isfinite(deck)
    m = street & ~raised
    beside = np.where(raised, deck, level)
    for _ in range(12):
        for axis, by in ((0, 1), (0, -1), (1, 1), (1, -1)):
            up = np.roll(beside, by, axis) - beside
            q = m & np.roll(raised, by, axis) & (up > 0.5) & (up <= 2.5)
            beside[q] += 0.5
            raised |= q
    level[m] = beside[m]

def pass_under(level, deck, ways):
    """
    A way that goes under a bridge (`ways`: each line, and how wide) goes on there as it lies on either side of it: under
    a bridge no ground is measured, and what is filled in from round there is as high as the banks the bridge stands on.
    `deck`: how high the lowest bridge is, NaN off them.
    """
    is_over = ndimage.binary_dilation(np.isfinite(deck), iterations=2)
    for g, w in ways:
        at = np.arange(0, g.length, 1.0)
        x, z = np.floor(shapely.get_coordinates(shapely.line_interpolate_point(g, at))).astype(int).T
        is_in = (x >= 0) & (x < SIZE) & (z >= 0) & (z < SIZE)
        x, z = np.clip(x, 0, SIZE - 1), np.clip(z, 0, SIZE - 1)
        # (Between two bridges side by side there is little to go by: they are gone under as one.)
        under = is_over[x, z] & is_in
        parts, n = ndimage.label(under | ndimage.binary_closing(np.pad(under, UNDER_FROM * 2), iterations=UNDER_FROM + 1)[UNDER_FROM * 2:-UNDER_FROM * 2])
        for i in range(1, n + 1):
            run = np.nonzero(parts == i)[0]
            a, b = run[0] - UNDER_FROM, run[-1] + UNDER_FROM
            if a < 0 or b >= len(at) or not is_in[[a, b]].all() or is_over[x[[a, b]], z[[a, b]]].any(): continue
            ends = level[x[[a, b]], z[[a, b]]]
            over = deck[x[run], z[run]]
            if not np.isfinite(over).any() or np.nanmin(over) - ends.max() < UNDER_LEAST: continue
            (sx, sz), c = coverage(substring(g, at[a], at[b]).buffer(w / 2 + 0.6, cap_style='flat'), 4)
            X, Z = np.nonzero(c >= 0.3)
            X, Z = X + sx.start, Z + sz.start
            along = shapely.line_locate_point(g, shapely.points(X + 0.5, Z + 0.5))
            level[X, Z] = np.minimum(level[X, Z], np.round(np.interp(along, at[[a, b]], ends) * 2) / 2)

# How far from under a bridge the ground is as it was measured, and how high over a way the bridge is at least (m).
UNDER_FROM = 5
UNDER_LEAST = 3

def coverage(g, K=8, size=SIZE):
    """How much of each cell a shape covers, on a grid `size` wide: where it begins, and a grid of it."""
    from PIL import Image, ImageDraw
    g = g.intersection(box(0, 0, size, size))
    if g.is_empty: return (slice(0, 1), slice(0, 1)), np.zeros((1, 1), np.float32)
    x0, z0, x1, z1 = g.bounds
    x0, z0, x1, z1 = max(0, int(x0) - 1), max(0, int(z0) - 1), min(size, int(x1) + 2), min(size, int(z1) + 2)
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
        # Which of them (their numbers) are over the cells of each square, `SQUARE` cells wide, and the squares the building before was in.
        self.pieces_in, self.squares_before = defaultdict(set), set()
        self.boxes = []
        self.slopes = []
        self.corners = None                # (x, z) of the cells' corners -> height
        self.over = []                     # the same of the bridges over the ground

    # ── Surfaces ──

    def lay(self, domain, layers, mine, paint=(), under=None, within=None):
        """
        Lays shapes, each over those before it, on the cells of `mine` (a set of (x, z) -> twice the height of their
        tops): what each cell is mostly of is given back, and those of more than one are drawn as the shapes are. What
        lies over the edge of `mine` is drawn with the cell beside it. Each goes on a little `under` what stands there.
        `within`: only what is in a square of them (x0, z0, x1, z1).
        """
        if under is not None: layers = [(name, g.union(g.buffer(0.1).intersection(under))) for name, g in layers]
        left = domain
        parts = defaultdict(list)
        for name, g in reversed(layers):
            if left.is_empty: break
            # (Cut on the grid its points are kept on: two that meet have the same points along their edge.)
            g = MultiPolygon(polygons(g))
            parts[name].append(MultiPolygon(polygons(shapely.intersection(left, g, grid_size=1 / STEP))))
            left = MultiPolygon(polygons(shapely.difference(left, g, grid_size=1 / STEP)))
        shapes, names = [], []
        for name, gs in parts.items():
            for p in polygons(shapely.union_all(gs, grid_size=1 / STEP)):
                if p.area > 0.0004: shapes.append(p); names.append(name)
        near = {}
        if within:
            x0, z0, x1, z1 = within
            spots = []
            for x in range(x0, x1):
                for z in range(z0, z1):
                    if (x, z) in mine: spots.append((x, z)); continue
                    beside = [(abs(dx) + abs(dz), x + dx, z + dz) for dx in (-1, 0, 1) for dz in (-1, 0, 1) if (x + dx, z + dz) in mine]
                    if beside: near[(x, z)] = min(beside)
        else: spots = list(mine)
        for (x, z) in () if within else mine:
            for dx in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    at = (x + dx, z + dz)
                    if at in mine or at in near and abs(dx) + abs(dz) > near[at][0]: continue
                    near[at] = (abs(dx) + abs(dz), x, z)
        spots = [*spots, *near]
        if not spots: return {}
        boxes = shapely.box([s[0] for s in spots], [s[1] for s in spots], [s[0] + 1 for s in spots], [s[1] + 1 for s in spots])
        whole = {}
        found = self.met(shapes, boxes)
        most = {}
        mixed = defaultdict(list)
        for b, s, g in found:
            spot = spots[b]
            if g is None:
                if spot in mine:
                    whole[spot] = names[s]
                    # (What no cell is of is drawn over all of it.)
                    if names[s] not in self.tones.cells: self.tops[(*spot, mine[spot])].append((self.tones[names[s]], False, convex(boxes[b])[0]))
                    continue
                g = boxes[b]
            a = g.area
            if a < 0.0003: continue
            mixed[spot].append((names[s], g))
            if spot in mine and a > most.get(spot, (0,))[0]: most[spot] = (a, names[s])
        for spot, gs in mixed.items():
            owner = spot if spot in mine else near[spot][1:]
            if spot in mine and gs[0][0] in self.tones.cells and len({n for n, _ in gs}) == 1 and sum(g.area for _, g in gs) > 0.995: whole[spot] = gs[0][0]; continue
            for name, g in gs:
                for p in polygons(g):
                    for c in convex(p): self.tops[(*owner, mine[owner])].append((self.tones[name], False, c))
        # (A cell only its neighbour's sliver is drawn with is still to be drawn whole.)
        for spot, name in whole.items():
            key = (*spot, mine[spot])
            if key in self.tops and not any(not f and all(-1e-6 <= px - spot[0] <= 1 + 1e-6 and -1e-6 <= pz - spot[1] <= 1 + 1e-6 for px, pz in c) for _, f, c in self.tops[key]):
                self.tops[key].append((self.tones[name], False, convex(box(spot[0], spot[1], spot[0] + 1, spot[1] + 1))[0]))
        # (Two that meet have the same points along where they do: the ground is not flat, and a point only one has is a gap.)
        for key in {(*(q if q in mine else near[q][1:]), ) for q in mixed}:
            key = (*key, mine[key])
            gs = self.tops[key]
            rings = [[(round(x * STEP), round(z * STEP)) for x, z in c] for _, _, c in gs]
            points = {q for r in rings for q in r}
            for i, r in enumerate(rings):
                out = []
                for k, a in enumerate(r):
                    b = r[(k + 1) % len(r)]
                    if a == b: continue
                    out.append(a)
                    dx, dz = b[0] - a[0], b[1] - a[1]
                    n = dx * dx + dz * dz
                    between = []
                    for q in points:
                        t = (q[0] - a[0]) * dx + (q[1] - a[1]) * dz
                        if 0 < t < n and abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) <= 0.75 * math.sqrt(n) and q != a and q != b: between.append((t, q))
                    out += [q for _, q in sorted(between)]
                gs[i] = (gs[i][0], gs[i][1], [(x / STEP, z / STEP) for x, z in out])
            self.tops[key] = [g for g in gs if len(g[2]) > 2]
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
        plain = model.get('plain', 'roof')
        masses = [(g if isinstance(g, (Polygon, MultiPolygon)) else Polygon(g).buffer(0), top) for g, top in model['masses']]
        by_top = defaultdict(list)
        over = Polygon()
        for g, top in reversed(masses):
            by_top[top].append(g.difference(over))
            over = over.union(g)
        parts = {top: unary_union(gs).buffer(0.02, join_style='mitre').buffer(-0.02, join_style='mitre') for top, gs in by_top.items()}
        # (A thread of one along another's side is nothing.)
        parts = {top: q for top, g in parts.items() if not (q := g.buffer(-0.05, join_style='mitre').buffer(0.05, join_style='mitre')).is_empty}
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
        # (A hall is one room, whatever its walls show; a lid has nothing under it but its posts.)
        if model.get('is_hall'): floors = floors[:1]
        is_lid = model.get('is_lid')
        wall = self.tones.cells['wall']
        if not is_lid:
            level[s][m] = base
            cells[s][m] = 0
        for x, z in np.argwhere(m):
            c = cells[x + x0, z + z0]
            if is_lid: c[base + T[x, z] - 1] = self.tones.cells[plain]; continue
            c[:max(0, base - 4)], c[max(0, base - 4):base] = tools['stone'], tools['floor']
            t = T[x, z]
            for f in floors:
                if 0 < f < t: c[base + f - 1] = tools['floor']
            if lowest[x, z] < t: c[base + lowest[x, z] - (1 if lowest[x, z] else 0):base + t] = wall
            c[base + t - 1] = self.tones.cells[plain]
        # The way from floor to floor.
        lived = [] if is_lid else [f for f in floors if f < model['roof']]
        rooms = [m & (T - f >= 2) for f in lived]
        inner = tools['nd'].binary_erosion(m, np.ones((3, 3)))
        if lived and not model.get('is_hall') and not model.get('no_stairs'): tools['stairs'](cells, m, [base + f for f in lived] + ([base + model['roof']] if not model.get('is_pitched') else []), 0, rooms, x0, z0, tools['nd'], tools['floor'], True)
        for k, f in enumerate(lived):
            up = [g for g in storeys if g > f][0] if any(g > f for g in storeys) else model['roof']
            for x, z in np.argwhere(rooms[k] & inner):
                y = base + min(up, T[x, z]) - 2
                if (x + x0) % 10 == 5 and (z + z0) % 10 == 5 and y > base + f + 1 and not cells[x + x0, z + z0, y]: cells[x + x0, z + z0, y] = tools['lamp']
        # Its roofs.
        for top, g in parts.items():
            mine = {(int(x + x0), int(z + z0)): 2 * (base + top) for x, z in np.argwhere((T == top) & m)}
            if not mine: continue
            # (A little under the walls that stand on it, and a little short of its own edge: no gap is seen by either.)
            lower = unary_union([h for t, h in parts.items() if t < top])
            domain = g.buffer(0.06, join_style='mitre').intersection(whole.buffer(-0.012, join_style='mitre')).difference(lower.buffer(0.012, join_style='mitre'))
            layers = [(plain, g.buffer(1)), *model['roofs'].get(top, [])]
            for (x, z), name in self.lay(domain, layers, mine, under=domain.difference(g)).items():
                # (Open where the stairs come out.)
                if cells[x, z, base + top - 1]: cells[x, z, base + top - 1] = self.tones.cells.get(name, self.tones.cells[plain])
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
                faces = N @ np.array([dx, dz])
                # (The side of a step in the cells, where a wall goes a little askew, is under that wall too.)
                rate = np.hypot(off, away) + np.where(faces > 0.3, 0, np.where((faces > 1e-3) & (off < 1.2) & (away < 0.6), 1, 9))
                for i, f in enumerate(storeys[:-1]):
                    y0, y1 = max(f, beside), min(storeys[i + 1], T[x, z])
                    if y0 >= y1: continue
                    r = rate + np.where((low < y1) & (high > y0) & (first <= i) & (last > i), 0, 9)
                    j = int(r.argmin())
                    if r[j] < 2.2: bound[(j, i)].add((int(x + x0), int(z + z0), k))
        made = len(self.pieces)
        for j, w in enumerate(walls):
            for i, f in enumerate(storeys[:-1]):
                y0, y1 = max(f, w['low']), min(storeys[i + 1], w['high'])
                # (A lid's own edge, and what hangs down from it.)
                if model.get('is_lid') and f < model.get('hangs', storeys[-2]): continue
                if y0 >= y1 or not w['first'] <= i < w['last']: continue
                kind, tone, flags, trim = self.look(w, i, y0, y1, model)
                columns = sorted(bound.get((j, i), ()))
                if kind in ('door', 'gate') and not columns: kind = 'blank'
                if kind == 'garage':
                    # A shutter goes up through all the storeys its bay is of.
                    if i > w['first']: continue
                    if w['last'] < len(storeys): y1 = storeys[w['last']]
                extra = []
                if kind == 'open':
                    # The air over the edge of a floor cars stand on: a low wall under it.
                    for x, z, k in columns:
                        cells[x, z, base + y0] = self.tones.cells['wall'] | 1 << 6
                        cells[x, z, base + y0 + 1:base + y1 - 1] = 0
                if kind in ('door', 'gate'):
                    # A way in: through every cell of the wall there.
                    clear = 2 if kind == 'door' else min(3, y1 - y0)
                    for x, z, k in columns:
                        is_wall = cells[x, z, base + y0] & 63 == self.tones.cells['wall'] & 63
                        for d in range(3):
                            X, Z = x - SIDES[k][0] * d, z - SIDES[k][1] * d
                            if not (0 <= X < SIZE and 0 <= Z < SIZE) or d and not cells[X, Z, base + y0]: break
                            if (cells[X, Z, base + y0] & 63) == (self.tones.cells['wall'] & 63): cells[X, Z, base + y0:base + y0 + clear] = 0
                        if not is_wall: continue
                        cells[x, z, base + y0 - 1] = self.tones.cells['walk' if kind == 'door' else 'bay']
                        # (The walls beside it reach a little out before the wall as it is drawn: their sides are not seen.)
                        for q, (dx, dz) in enumerate(SIDES):
                            if dx * SIDES[k][0] + dz * SIDES[k][1] == 0 and 0 <= x - dx < SIZE and 0 <= z - dz < SIZE and cells[x - dx, z - dz, base + y0] & 63 == self.tones.cells['wall'] & 63: extra.append((x - dx, z - dz, q))
                # (A long plain wall in lengths: a square tells of cells no farther than so from it.)
                n = math.ceil(math.dist(w['a'], w['b']) / LONGEST) if kind == 'blank' else 1
                (ax, az), (bx, bz) = w['a'], w['b']
                along = lambda x, z: min(n - 1, max(0, int(((x + 0.5 - ax) * (bx - ax) + (z + 0.5 - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2) * n)))
                at = lambda i: (ax + (bx - ax) * i / n, az + (bz - az) * i / n)
                for o in range(n):
                    corner = flags & ~((INNER_A if o else 0) | (INNER_B if o < n - 1 else 0))
                    self.pieces.append(dict(kind=PIECES.index(kind), tone=self.tones[tone], trim=self.tones[trim], flags=corner, a=at(o) if o else w['a'], b=at(o + 1) if o < n - 1 else w['b'], y=base + y0, h=y1 - y0, columns=[*columns, *extra] if n == 1 else [q for q in columns if along(*q[:2]) == o]))

        # (What a way in was cut through is no longer another wall's. Only the walls about this building and the one before can have changed.)
        def place(i, columns):
            for x, z, _ in columns: self.pieces_in[(x // SQUARE, z // SQUARE)].add(i)
        for i in range(made, len(self.pieces)): place(i, self.pieces[i]['columns'])
        w, d = T.shape
        squares = {(i, k) for i in range((x0 - 4) // SQUARE, (x0 + w + 4) // SQUARE + 1) for k in range((z0 - 4) // SQUARE, (z0 + d + 4) // SQUARE + 1)}
        about = sorted(set().union(*(self.pieces_in[q] for q in squares | self.squares_before if q in self.pieces_in)))
        self.squares_before = squares
        about = {i: self.pieces[i] for i in about}
        numbers = {id(p): i for i, p in about.items()}
        doors = {(x, z, p['y']): p for p in about.values() if PIECES[p['kind']] in ('door', 'gate') for x, z, _ in p['columns']}
        for p in about.values():
            if PIECES[p['kind']] in ('door', 'gate'): continue
            if PIECES[p['kind']] == 'open':
                p['columns'] = [c for c in p['columns'] if cells[c[0], c[1], p['y']] and cells[c[0], c[1], p['y'] + p['h'] - 1]]
                continue
            whole = [c for c in p['columns'] if cells[c[0], c[1], p['y']:p['y'] + p['h']].all()]
            for c in set(p['columns']) - set(whole):
                near = next((d for i in range(-2, 3) for j in range(-2, 3) if (d := doors.get((c[0] + i, c[1] + j, p['y'])))), None)
                if near: near['columns'].append(c); place(numbers[id(near)], [c])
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
            n = max(1, round(l / model.get('bay', 3.8)))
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
        code = s['base'][0][min(i, len(s['base'][0]) - 1)] if is_base else s['bay']
        tone = s['base'][1] if is_base else s['attic'] if s.get('attic') and is_top and w['high'] - w['low'] > 3 else s['wall']
        flags = (PARAPET | w.get('corner', 0) if is_top and model.get('has_parapet', True) else 0) | (GROUND if y0 == 0 else 0)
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
        if kind == 'dock' and (y0 != w['low'] or y1 - y0 < 3 or w['w'] < 3.6): kind = 'blank'
        if kind == 'hangar' and y0 != w['low']: kind = 'blank'
        # (A leaf of metal in the wall, not one of glass.)
        if code == 'S' and kind == 'door': flags |= SOLID
        return kind, tone, flags, s.get('trim', 'frame')

    # ── What lies as it likes ──

    def slope(self, shape, place, tone, under, out=(0, 1, 0), tile=0.0, grid=4.0):
        """
        A face told flat, in metres across it and up it: `place` says where a point of it is (x, y, z), `out` which way
        it faces, `tile` how much of it a tile covers (0: a tile is stretched over each piece). It is cut up, and each
        piece is there only with the cell `under` its middle.
        """
        if shape.is_empty: return
        step = tile or grid
        x0, y0, x1, y1 = shape.bounds
        i0, i1, k0, k1 = math.floor(x0 / step + 1e-6), math.ceil(x1 / step - 1e-6), math.floor(y0 / step + 1e-6), math.ceil(y1 / step - 1e-6)
        for i in range(i0, i1):
            for k in range(k0, k1):
                for p in polygons(shape.intersection(box(i * step, k * step, (i + 1) * step, (k + 1) * step))):
                    if p.area < 0.003: continue
                    for c in convex(p):
                        at = [place(u, v) for u, v in c]
                        uv = [(u / step - i, v / step - k) for u, v in c]
                        # (By all its points: the first of them may lie on one line.)
                        ring = np.array(at)
                        if np.cross(ring, np.roll(ring, -1, 0)).sum(0) @ np.array(out) < 0: at, uv = at[::-1], uv[::-1]
                        mid = np.mean(at, 0)
                        cell = under(mid[0], mid[2])
                        if cell: self.slopes.append((self.tones[tone], at, uv, cell))

    # ── What stands about ──

    def box(self, x, z, y, w, d, h, tone, turn=0.0, under=None):
        """A box standing at a height, `w` across its turn and `d` along it; `under`: the cell it stands on. (`y` is where its foot is: on half a cube, half a cube lower than on a whole one.)"""
        self.boxes.append((x, z, y, w, d, h, self.tones[tone], turn, under or (math.floor(x), math.ceil(y) - 1, math.floor(z))))

    # ── The file (src/weat/fine.ts) ──

    def bytes(self):
        """Each square's: its ground's heights, its tops, its walls' pieces, its boxes, and its slopes."""
        n = SIZE // CHUNK
        tops, pieces, boxes, slopes = ([[] for _ in range(n * n)] for _ in range(4))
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
            # (A hidden one only covers the sides of its cells: what is seen there is told as slopes.)
            for c in {home, *(of(x, z) for x, z, _ in p['columns'])}:
                x0, z0 = c // n * CHUNK, c % n * CHUNK
                q = lambda v, o: round((v - o) * STEP)
                # (Those of a bridge, under one piece, may lie far from one another: a square needs but its own.)
                columns = [w for w in p['columns'] if of(*w[:2]) == c] if p.get('is_hidden') else p['columns']
                if not columns and p.get('is_hidden'): continue
                out = struct.pack('<BBBBhhhhBBB', p['kind'] | (0 if c == home and not p.get('is_hidden') else 128), p['tone'], p['trim'], p['flags'], *((0, 0, 0, 0) if p.get('is_hidden') else (q(p['a'][0], x0), q(p['a'][1], z0), q(p['b'][0], x0), q(p['b'][1], z0))), p['y'], p['h'], len(columns))
                for x, z, k in columns: out += bytes([x - x0 + 64, z - z0 + 64, k])
                pieces[c].append(out)
        for x, z, y, w, d, h, tone, turn, (ux, uy, uz) in self.boxes:
            c = of(ux, uz)
            x0, z0 = c // n * CHUNK, c % n * CHUNK
            boxes[c].append(struct.pack('<hhHBBBBBBBB', round((x - x0) * STEP), round((z - z0) * STEP), round(y * 256), min(255, round(w * 16)), min(255, round(d * 16)), min(255, round(h * 16)), tone, round(turn / math.pi * 256) % 256, ux - x0, uy, uz - z0))
        for tone, at, uv, (ux, uy, uz) in self.slopes:
            c = of(ux, uz)
            x0, z0 = c // n * CHUNK, c % n * CHUNK
            slopes[c].append(struct.pack('<BBBBB', tone, len(at), ux - x0, uy, uz - z0) + b''.join(struct.pack('<hHhBB', round((x - x0) * STEP), round(y * 256), round((z - z0) * STEP), *(min(255, max(0, round(t * 255))) for t in q)) for (x, y, z), q in zip(at, uv)))
        out = []
        for c in range(n * n):
            X, Z = c // n * CHUNK, c % n * CHUNK
            grids = [(1 << i, g[X:X + CHUNK + 1, Z:Z + CHUNK + 1]) for i, g in enumerate((self.corners, *self.over))]
            grids = [(bit, g) for bit, g in grids if np.isfinite(g).any()]
            if not (grids or tops[c] or pieces[c] or boxes[c] or slopes[c]): out.append(b''); continue
            b = bytes([sum(bit for bit, _ in grids)])
            for _, g in grids:
                full = np.zeros((CHUNK + 1, CHUNK + 1))
                full[:g.shape[0], :g.shape[1]] = np.nan_to_num(g, nan=0)
                b += np.round(full * 256).astype('<u2').tobytes()
            for part in (tops[c], pieces[c], boxes[c], slopes[c]): b += struct.pack('<H', len(part)) + b''.join(part)
            out.append(b)
        return out
