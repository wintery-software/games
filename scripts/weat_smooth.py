"""The land's surfaces as they truly lie, not in the half steps of its cells: how high the ground and the bridges over it are at
their cells' corners (src/weat/fine.ts draws them so), and the bridges themselves, with their true edges, sides, walls and
piers. The cells stay what one walks on; everything here is drawn over them.
"""
import math
from collections import defaultdict
import numpy as np
import shapely
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from weat_fine import CHUNK, SIDES, convex, coverage, polygons
from weat_part import SIZE

# Two cells side by side are one surface where the one is no more than so much higher (m): more is a wall. A bridge meets
# the ground, and another bridge, only where they are nearly as high.
GROUND_STEP, DECK_STEP, MEET_STEP = 1.5, 1.0, 0.75
# How far a surface may be drawn from its cells' own height (m).
OFF_MOST = 0.35
# How far it is evened out, in rounds of taking the middle of what is beside it: any ground, and what one drives on.
ROUNDS, WAY_ROUNDS = 5, 90
# How deep a bridge's side is, and how high the wall along it (m).
SIDE_H, WALL_H = 1.5, 1.0
PIER_EVERY, PIER_W, PIER_APART = 24, 1.3, 7
# It ends on the ground where that is no more than so much lower (m).
END_STEP = 3
# How long the ground behind its end is evened out (m).
BANK_L = 12
# How steeply it falls off beside that.
BANK_FALL = 1.0
# So far behind its end (m) the ground is held by a wall, where it stands higher than what is beside it.
WALLED_L = 4

is_up = lambda t: t.get('bridge') == 'yes'
layer_of = lambda t: int(t['layer']) if t.get('layer', '').isdigit() else 1


class Bridges:
    """All the bridges: each layer's shape, and the cells they are of (their tops as the cells have them)."""
    def __init__(self, ways, width_of, wide):
        self.lines = [(layer_of(t), 'road', width_of(t) + 1.2, g) for t, g, _ in ways if (t.get('highway') == 'service' or t.get('highway') in wide) and is_up(t)]
        self.lines += [(layer_of(t), 'walk', 3.0, g) for t, g, _ in ways if t.get('highway') == 'footway' and is_up(t)]
        self.lines += [(layer_of(t), 'wall', 5.8, g) for t, g, _ in ways if t.get('railway') == 'rail' and t.get('bridge')]
        of = defaultdict(list)
        for l, kind, w, g in self.lines: of[l, kind].append(g.buffer(w / 2, cap_style='flat'))
        # (Two halves of a street side by side are on one bridge.)
        closed = lambda gs: unary_union(gs).buffer(1.3, join_style='mitre').buffer(-1.3, join_style='mitre')
        self.kinds = {k: closed(gs) for k, gs in of.items()}
        self.shapes = {l: closed([g for (k, _), g in self.kinds.items() if k == l]) for l in sorted({l for l, _ in of})}
        self.masks = {}
        for l, g in self.shapes.items():
            m = np.zeros((SIZE, SIZE), bool)
            s, c = coverage(g, 4)
            m[s] = c >= 0.4
            self.masks[l] = m
        self.under = np.logical_or.reduce(list(self.masks.values()) or [np.zeros((SIZE, SIZE), bool)])
        self.at = {}
        self.walled = set()

    def find(self, cells, level, skip, laid=None):
        """
        Which cells are a bridge's: (x, z, twice its height) -> its layer; their tops laid anew along each bridge, which
        rises and falls evenly from end to end, however it was measured. What stood under them of its piers is gone.
        `laid`: where one was measured at all; what stands elsewhere where one is mapped (a lamp's post, a sign) is none.
        """
        found = defaultdict(dict)
        near = np.ones_like(skip) if laid is None else ndimage.binary_dilation(laid, iterations=4)
        for x, z in np.argwhere(self.under & ~skip & (True if laid is None else laid)):
            c = cells[x, z]
            is_part = np.isin(c & 63, (12, 13)) & (c >> 11 == 0) & ((c >> 6 & 7) < 2)
            tops = []
            y = math.ceil(level[x, z])
            while y < len(c):
                if not is_part[y]: y += 1; continue
                a = y
                while y < len(c) and is_part[y]: y += 1
                top = y - 0.5 if c[y - 1] >> 6 & 7 else y
                c[a:y] = 0
                if top - level[x, z] >= 0.5: tops.append(top)
            layers = [l for l, m in self.masks.items() if m[x, z]]
            for i, top in enumerate(tops): found[layers[max(0, len(layers) - len(tops) + i)]][int(x), int(z)] = top
        self.ends = []
        # Where a bridge lies on the ground, at its ends: how high.
        self.lying = defaultdict(dict)
        for l, tops in found.items():
            of = defaultdict(list)
            for k, kind, w, g in self.lines:
                if k == l: of[kind, w].append(g)
            lines = [(kind, w, g) for (kind, w), gs in of.items() for g in getattr(shapely.line_merge(unary_union(gs)), 'geoms', [shapely.line_merge(unary_union(gs))])]
            runs = [self.run(g, w, tops) for _, w, g in lines]
            xs, zs = np.nonzero(self.masks[l] & ~skip & near)
            at = shapely.points(xs + 0.5, zs + 0.5)
            far = np.array([shapely.distance(g, at) - w / 2 if r is not None else np.full(len(at), np.inf) for (_, w, g), r in zip(lines, runs)])
            if not np.isfinite(far).any(): continue
            for i, k in enumerate(far.argmin(0)):
                x, z = int(xs[i]), int(zs[i])
                h = float(np.interp(shapely.line_locate_point(lines[k][2], at[i]), *runs[k]))
                y2 = round(h * 2)
                if y2 / 2 - level[x, z] < 0.75: self.lying[x, z][l] = h; continue
                f = y2 // 2
                if y2 % 2: cells[x, z, f] = 12 | 1 << 6
                cells[x, z, f - 1] = 12
                self.at[x, z, y2] = l
            shape = self.shapes[l]
            for (kind, w, g), r in zip(lines, runs):
                if r is None: continue
                for d, e in ((0, min(1, g.length)), (g.length, max(0, g.length - 1))):
                    a, b = g.interpolate(d), g.interpolate(e)
                    ux, uz = (a.x - b.x) / a.distance(b), (a.y - b.y) / a.distance(b)
                    # (Not where it goes on as another.)
                    if shape.contains(Point(a.x + ux * 1.5, a.y + uz * 1.5)): continue
                    h = float(np.interp(d, *r))
                    # (Nor where it ends at a building, high over the ground.)
                    there = [level[X, Z] for i in range(1, BANK_L + 1) if 0 <= (X := math.floor(a.x + ux * i)) < SIZE and 0 <= (Z := math.floor(a.y + uz * i)) < SIZE]
                    if there and h - max(there) > END_STEP: continue
                    self.ends.append((a.x, a.y, ux, uz, w, h, kind, l))
        self.columns = {}
        for (x, z, y2), l in self.at.items(): self.columns.setdefault((x, z), []).append((y2, l))

    @staticmethod
    def run(g, w, tops):
        """How high a bridge is along its line, evenly, of the tops measured by it: (how far along, how high)."""
        ds, hs = [], []
        for d in np.arange(0, g.length + 0.01, 1):
            p = g.interpolate(d)
            near = [tops[q] for i in range(-2, 3) for k in range(-2, 3) if (q := (math.floor(p.x) + i, math.floor(p.y) + k)) in tops]
            if near: ds.append(d); hs.append(float(np.median(near)))
        if len(ds) < 3: return None
        ds, hs = np.array(ds), np.array(hs)
        # (No farther than it was measured: a curve runs off beyond that.)
        span = ds[-1] - ds[0]
        deg = 0 if span < 6 else 1 if span < 25 else 2 if span < 60 else 3
        weight = np.ones(len(ds))
        for _ in range(12):
            fit = np.polyfit(ds / g.length, hs, deg, w=weight)
            off = np.abs(np.polyval(fit, ds / g.length) - hs)
            weight = 1 / np.maximum(0.2, off)
        at = np.arange(0, g.length + 1, 1)
        out = np.clip(np.polyval(fit, np.clip(at, ds[0] - 2, ds[-1] + 2) / g.length), hs.min() - 0.5, hs.max() + 0.5)
        # (A long one follows the land, too: what is left of it, evened out.)
        if g.length > 90:
            left = np.clip(hs - np.polyval(fit, ds / g.length), -2, 2)
            share = np.exp(-((at[:, None] - ds) / 14) ** 2 / 2)
            out += (share * left).sum(1) / np.maximum(1e-6, share.sum(1))
        return at, out

    def bank(self, level, skip, keep):
        """The ground at a bridge's ends, as high as it is there: behind each, down to what the way goes on at; and falling off beside that, but not over the streets and rails there (`keep`)."""
        for (x, z), of in self.lying.items():
            if (x, z) not in self.columns: level[x, z] = round(min(of.values()) * 2) / 2
        # (Down to those no more steeply than it is still a slope.)
        keep = keep.copy()
        for e in self.ends:
            q, c = coverage(self.strip(e, -1.2, BANK_L + 1, -0.6), 4)
            keep[q] &= c < 0.5
        far, (ki, kk) = ndimage.distance_transform_edt(~keep, return_indices=True)
        most = level[ki, kk] + far * 1.2 if keep.any() else np.full(level.shape, np.inf)
        for x, z, ux, uz, w, h, *_ in self.ends:
            # (Where the way there is as high as the bridge again, it goes on to that without a dip.)
            X, Z = math.floor(x + ux * BANK_L), math.floor(z + uz * BANK_L)
            on = level[X, Z] if 0 <= X < SIZE and 0 <= Z < SIZE and abs(level[X, Z] - h) < END_STEP else None
            r = math.ceil(BANK_L + w)
            for X in range(max(0, math.floor(x) - r), min(SIZE, math.floor(x) + r)):
                for Z in range(max(0, math.floor(z) - r), min(SIZE, math.floor(z) + r)):
                    dx, dz = X + 0.5 - x, Z + 0.5 - z
                    along, across = dx * ux + dz * uz, abs(dz * ux - dx * uz)
                    if skip[X, Z] or (X, Z) in self.columns or (X, Z) in self.lying: continue
                    k = min(1, max(0, along / BANK_L))
                    k = k * k * (3 - 2 * k)
                    if -1.2 < along < BANK_L and across <= w / 2 + 0.6:
                        to = level[X, Z] if on is None else max(level[X, Z], h + (on - h) * max(0, along) / BANK_L)
                        level[X, Z] = max(1, round((h * (1 - k) + to * k) * 2) / 2)
                        if along < WALLED_L: self.walled.add((X, Z))
                    elif not keep[X, Z]:
                        off = math.hypot(max(0, -along, along - BANK_L), max(0, across - w / 2 - 0.6))
                        level[X, Z] = max(level[X, Z], round(min(most[X, Z], h * (1 - k) + level[X, Z] * k - off * BANK_FALL) * 2) / 2)

    def low(self, ways):
        """Where a bridge lies on the ground, at its ends: that much of each, as ground; and the paved bank under each end, but for the `ways` there (each with its width)."""
        out = []
        for e in self.ends:
            bank = self.strip(e, -8, -0.8, -1).intersection(self.shapes[e[7]])
            out.append(('apron', bank.difference(unary_union([g.buffer(w / 2 + 0.6, cap_style='flat') for g, w in ways if g.distance(Point(e[0], e[1])) > 3 and g.distance(bank) < w]))))
        for l, m in self.masks.items():
            q = m.copy()
            for (x, z, _), k in self.at.items():
                if k == l: q[x, z] = False
            xs, zs = np.nonzero(q)
            if not len(xs): continue
            on = unary_union(shapely.box(xs, zs, xs + 1, zs + 1)).buffer(0.01, join_style='mitre')
            out += [('ballast' if kind == 'wall' else kind, g.intersection(on)) for (k, kind), g in self.kinds.items() if k == l]
        # (And the way goes on from it at once.)
        out += [('ballast' if e[6] == 'wall' else e[6], self.strip(e, -0.8, 2.5, 0.6)) for e in self.ends]
        return out

    @staticmethod
    def strip(end, a, b, less=0):
        """Its width at an end, from so far behind that to so far past it."""
        x, z, ux, uz, w, *_ = end
        v = w / 2 - less
        at = lambda d, o: (x + ux * d - uz * o, z + uz * d + ux * o)
        return Polygon([at(a, -v), at(b, -v), at(b, v), at(a, v)])


def surfaces(level, flat, ways_on, bridges):
    """
    How high the ground's corners are (nan: not known, its cells keep their edges there), and the bridges', on as few
    grids as hold them all. `ways_on`: the ground one drives on, or rails lie on; it goes on from a bridge evenly.
    """
    n = SIZE * SIZE
    deck = list(bridges.at)
    index = {q: n + i for i, q in enumerate(deck)}
    top = np.concatenate([level.ravel(), [y2 / 2 for _, _, y2 in deck]])
    ground = np.arange(n).reshape(SIZE, SIZE)
    pairs = []
    joined = {}
    # Where the ground meets a bridge, the ground goes on as that, not down under it.
    meets = np.zeros((SIZE, SIZE), bool)
    covered = np.zeros((SIZE, SIZE), bool)
    for x, z, y2 in deck:
        covered[x, z] = True
        for dx, dz in SIDES:
            X, Z = x + dx, z + dz
            if 0 <= X < SIZE and 0 <= Z < SIZE and abs(level[X, Z] - y2 / 2) <= MEET_STEP: meets[X, Z] = True
    meets, covered = (meets & ~covered).ravel(), covered.ravel()
    for axis, (dx, dz) in ((0, (1, 0)), (1, (0, 1))):
        a = ground[:SIZE - dx, :SIZE - dz]
        b = ground[dx:, dz:]
        ok = (np.abs(level.ravel()[a] - level.ravel()[b]) <= GROUND_STEP) & ~(flat.ravel()[a] ^ flat.ravel()[b]) & ~(meets[a] & covered[b] | covered[a] & meets[b])
        joined[axis] = ok
        pairs.append(np.stack([a[ok], b[ok]], 1))
    beside = defaultdict(set)
    more = []
    for (x, z, y2), i in index.items():
        for dx, dz in SIDES:
            X, Z = x + dx, z + dz
            if not (0 <= X < SIZE and 0 <= Z < SIZE): continue
            for q, _ in bridges.columns.get((X, Z), ()):
                if abs(q - y2) / 2 <= DECK_STEP: beside[i].add(index[X, Z, q])
            if abs(level[X, Z] - y2 / 2) <= MEET_STEP:
                j = int(ground[X, Z])
                beside[i].add(j); beside[j].add(i)
    more = np.array([(i, j) for i, js in beside.items() for j in js if i < j], int).reshape(-1, 2)
    edges = np.concatenate([*pairs, more])

    def evened(v, edges, rounds, moves):
        a, b = edges.T
        count = np.bincount(a, minlength=len(v)) + np.bincount(b, minlength=len(v))
        for _ in range(rounds):
            s = np.bincount(a, v[b], len(v)) + np.bincount(b, v[a], len(v))
            v = np.where(moves & (count > 0), v / 2 + s / np.maximum(count, 1) / 2, v)
            v = np.clip(v, top - OFF_MOST, top + OFF_MOST)
        return v
    is_way = np.concatenate([ways_on.ravel(), np.ones(len(deck), bool)])
    v = evened(top, edges[is_way[edges].all(1)], WAY_ROUNDS, is_way)
    v = evened(v, edges, ROUNDS, ~is_way)
    # What lies flat keeps its height.
    v[:n][flat.ravel()] = level[flat]

    # ── The corners ──
    V = np.pad(v[:n].reshape(SIZE, SIZE), 1, mode='edge')
    J0 = np.pad(joined[0], ((1, 1), (1, 1)), constant_values=True)      # (x-1, z) with (x, z)
    J1 = np.pad(joined[1], ((1, 1), (1, 1)), constant_values=True)
    # (Of the four cells round a corner, at least three of the four ways from one to the next.)
    ways = J0[:, :-1].astype(int) + J0[:, 1:] + J1[:-1, :] + J1[1:, :]
    high = np.where(ways >= 3, (V[:-1, :-1] + V[1:, :-1] + V[:-1, 1:] + V[1:, 1:]) / 4, np.nan)
    # (Where a wall goes through between them, it is as those at the wall's foot have it; those over it keep their edge there.)
    for X, Z in np.argwhere((ways == 1) | (ways == 2)):
        of = [{0}, {1}, {2}, {3}]
        for is_one, i, k in ((J0[X, Z], 0, 1), (J0[X, Z + 1], 2, 3), (J1[X, Z], 0, 2), (J1[X + 1, Z], 1, 3)):
            if is_one and of[i] is not of[k]:
                both = of[i] | of[k]
                for j in both: of[j] = both
        at = (V[X, Z], V[X + 1, Z], V[X, Z + 1], V[X + 1, Z + 1])
        high[X, Z] = min((-len(q), float(np.mean([at[j] for j in q]))) for q in of)[1]
    F = np.pad(flat, 1)
    high[F[:-1, :-1] | F[1:, :-1] | F[:-1, 1:] | F[1:, 1:]] = np.nan
    own = {}
    seen = set()
    for x, z, _ in deck:
        for X, Z in ((x, z), (x + 1, z), (x, z + 1), (x + 1, z + 1)):
            if (X, Z) in seen: continue
            seen.add((X, Z))
            here = {}
            for i in (X - 1, X):
                for k in (Z - 1, Z):
                    if 0 <= i < SIZE and 0 <= k < SIZE: here[i, k] = [int(ground[i, k]), *(index[i, k, y2] for y2, _ in bridges.columns.get((i, k), ()))]
            group = {q: q for qs in here.values() for q in qs}
            def root(q):
                while group[q] != q: q = group[q]
                return q
            for (i, k), qs in here.items():
                for d in ((i + 1, k), (i, k + 1)):
                    for q in here.get(d, ()):
                        for p in qs:
                            if q in beside[p] or p < n and q < n and joined[0 if d[0] > i else 1][i, k]: group[root(p)] = root(q)
            sets = defaultdict(list)
            for q in group: sets[root(q)].append(q)
            for qs in sets.values():
                h = float(np.mean(v[qs]))
                for q in qs:
                    if q >= n: own[q, X, Z] = h
                if any(q < n for q in qs) and any(q >= n for q in qs): high[X, Z] = h
    # Each bridge on a grid where no other's corners are.
    part = {}
    for i in range(n, len(top)):
        if i in part: continue
        part[i] = i
        todo = [i]
        while todo:
            for j in beside[todo.pop()]:
                if j >= n and j not in part: part[j] = i; todo.append(j)
    corners = defaultdict(dict)
    for (q, X, Z), h in own.items():
        was = corners[part[q]].setdefault((X, Z), h)
        if abs(was - h) > 0.02: corners[part[q]][X, Z] = np.nan
    grids = []
    grid_of = {}
    for p, at in sorted(corners.items(), key=lambda c: -len(c[1])):
        for g, taken in grids:
            if not any(q in taken for q in at): break
        else:
            g, taken = np.full((SIZE + 1, SIZE + 1), np.nan), set()
            grids.append((g, taken))
        taken.update(at)
        for q, h in at.items(): g[q] = h
        grid_of[p] = g
    bridges.grid = {q: grid_of[part[i]] for q, i in index.items()}
    middle = (high[:-1, :-1] + high[1:, :-1] + high[:-1, 1:] + high[1:, 1:]) / 4
    far = np.abs(middle - level)
    print('smooth:', len(deck), 'cells of bridges,', len(grids), 'grids,', f'{np.isfinite(high).mean() * 100:.2f}% of the corners known,', int((far > 0.55).sum()), 'cells off by more than 0.55')
    assert len(grids) <= 7
    return high, [g for g, _ in grids]


def height_at(bridges, q, x, z):
    """How high a bridge's cell is drawn at a place, over it or just beside it."""
    g = bridges.grid[q]
    u, w = min(1, max(0, x - q[0])), min(1, max(0, z - q[1]))
    of = lambda i, k: g[q[0] + i, q[1] + k] if np.isfinite(g[q[0] + i, q[1] + k]) else q[2] / 2
    return (of(0, 0) * (1 - w) + of(0, 1) * w) * (1 - u) + (of(1, 0) * (1 - w) + of(1, 1) * w) * u


def draw(fine, cells, lines, level, bridges, under):
    """The bridges: their tops cut along their edges, their sides, the walls on them, and what holds them up."""
    tones = fine.tones
    if not bridges.at: return lines
    of = defaultdict(dict)
    for (x, z, y2), l in bridges.at.items(): of[l][x, z] = y2
    # ── Their tops, and what is painted on them ──
    names = {0: 'white', 1: 'yellow', 2: 'blue'}
    paint, left = defaultdict(list), []
    for l in lines:
        X, Z, x0, z0, x1, z1, y, w, kind = l
        own = bridges.columns.get((X, Z), ())
        if not own or abs(y - level[X, Z]) < 0.6: left.append(l); continue
        # (They were told at the height it was measured at.)
        y2, layer = min(own, key=lambda q: abs(q[0] / 2 - y))
        if kind not in names: left.append((*l[:6], y2 / 2, *l[7:])); continue
        d = math.hypot(x1 - x0, z1 - z0)
        nx, nz = -(z1 - z0) / d * w / 2, (x1 - x0) / d * w / 2
        paint[layer].append((names[kind], Polygon([(x0 - nx, z0 - nz), (x1 - nx, z1 - nz), (x1 + nx, z1 + nz), (x0 + nx, z0 + nz)])))
    for l, mine in of.items():
        xs, zs = np.array(list(mine)).T
        on = unary_union(shapely.box(xs, zs, xs + 1, zs + 1))
        layers = [(kind, bridges.kinds[l, kind]) for kind in ('wall', 'walk', 'road') if (l, kind) in bridges.kinds]
        # (At its ends to the edge of its last cells, all of each: the ground goes on from there.)
        ends = [(e[6], bridges.strip(e, -1.5, 1.5)) for e in bridges.ends if e[7] == l]
        whole = unary_union([bridges.shapes[l], *(g for _, g in ends)]).buffer(1.3, join_style='mitre').buffer(-1.3, join_style='mitre')
        layers += ends
        past = unary_union([g for _, g in ends]).buffer(0.6, join_style='mitre').difference(on)
        cover = fine.lay(whole.intersection(on.buffer(1.5)).difference(past), [('road', whole), *layers], mine, paint[l])
        for (x, z), y2 in mine.items():
            tone = tones.cells[cover.get((x, z), 'road')]
            f = y2 // 2
            cells[x, z, f - 1] = tone
            if y2 % 2: cells[x, z, f] = tone | 1 << 6
            low = math.ceil(level[x, z])
            # (Whole, and thinner where the ground is close under it: a cell on the ground hides it.)
            if f - 2 > low: cells[x, z, f - 2] = tones.cells['wall']
            if f - 1 != low: continue
            # (What is seen of that ground beside its edge.)
            beside = shapely.box(x, z, x + 1, z + 1).difference(whole)
            if beside.area < 0.02: continue
            corner = lambda i, k: fine.corners[x + i, z + k] if np.isfinite(fine.corners[x + i, z + k]) and abs(fine.corners[x + i, z + k] - level[x, z]) < 0.8 else level[x, z]
            at = [[corner(i, k) for k in (0, 1)] for i in (0, 1)]
            for part in polygons(beside):
                for c in convex(part):
                    lies = [(px, (at[0][0] * (1 - pz + z) + at[0][1] * (pz - z)) * (1 - px + x) + (at[1][0] * (1 - pz + z) + at[1][1] * (pz - z)) * (px - x), pz) for px, pz in c]
                    ring_ = np.array(lies)
                    if np.cross(ring_, np.roll(ring_, -1, 0)).sum(0)[1] < 0: lies = lies[::-1]
                    fine.slopes.append((int(cells[x, z, low - 1]) >> 11, lies, [(px - x, pz - z) for px, _, pz in lies], (x, f - 1, z)))
    # ── Their sides ──
    # (Those of the cells, along no true edge, are not drawn: what is seen there is told below.)
    hidden = defaultdict(set)
    for (x, z, y2), l in bridges.at.items():
        for k, (dx, dz) in enumerate(SIDES):
            X, Z = x + dx, z + dz
            if not (0 <= X < SIZE and 0 <= Z < SIZE) or any(abs(q - y2) / 2 <= DECK_STEP for q, _ in bridges.columns.get((X, Z), ())) or abs(level[X, Z] - y2 / 2) <= MEET_STEP: continue
            y1 = (y2 + 1) // 2
            y0 = y1
            while y0 > math.ceil(level[x, z]) and cells[x, z, y0 - 1]: y0 -= 1
            if y0 < y1: hidden[y0, y1 - y0, x // CHUNK, z // CHUNK].add((x, z, k))
    for (y, h, _, _), columns in hidden.items():
        columns = sorted(columns)
        for i in range(0, len(columns), 200): fine.pieces.append(dict(kind=0, tone=0, trim=0, flags=0, a=(columns[i][0], columns[i][1]), b=(columns[i][0] + 1, columns[i][1]), y=y, h=h, columns=columns[i:i + 200], is_hidden=True))
    def cell_at(l, x, z):
        """The bridge's own cell at a place by its edge, or the nearest beside it."""
        X, Z = math.floor(x), math.floor(z)
        near = [(math.hypot(X + i + 0.5 - x, Z + k + 0.5 - z), X + i, Z + k) for i in (-1, 0, 1) for k in (-1, 0, 1) if (X + i, Z + k) in of[l]]
        return (*min(near)[1:], of[l][min(near)[1:]]) if near else None
    n_sides = 0
    for l, g in bridges.shapes.items():
        for p in polygons(g):
            for ring in (p.exterior, *p.interiors):
                ring = shapely.geometry.polygon.orient(Polygon(ring), 1).exterior if ring is p.exterior else LineString(ring.coords)
                pts = list(ring.coords)
                for a, b in zip(pts, pts[1:]):
                    far = math.dist(a, b)
                    if far < 0.02: continue
                    n = max(1, round(far / 1.5))
                    ux, uz = (b[0] - a[0]) / far, (b[1] - a[1]) / far
                    ox, oz = uz, -ux
                    if p.contains(Point((a[0] + b[0]) / 2 + ox * 0.01, (a[1] + b[1]) / 2 + oz * 0.01)): ox, oz = -ox, -oz
                    for i in range(n):
                        q = [(a[0] + ux * far * t / n, a[1] + uz * far * t / n) for t in (i, i + 1)]
                        mx, mz = (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2
                        home = cell_at(l, mx - ox * 0.3, mz - oz * 0.3)
                        if not home: continue
                        X, Z = math.floor(mx + ox * 0.7), math.floor(mz + oz * 0.7)
                        # (None where it lies on the ground, or goes on into another.)
                        if not (0 <= X < SIZE and 0 <= Z < SIZE) or level[X, Z] >= home[2] / 2 - 0.5 or any(abs(y2 - home[2]) <= 1 and l2 != l for y2, l2 in bridges.columns.get((X, Z), ())): continue
                        if any(math.hypot(mx - e[0], mz - e[1]) < e[4] / 2 + 0.5 and abs((mx - e[0]) * e[2] + (mz - e[1]) * e[3]) < 0.5 for e in bridges.ends): continue
                        hs = []
                        for x, z in q:
                            c = cell_at(l, x - ox * 0.2, z - oz * 0.2) or home
                            hs.append(height_at(bridges, c if abs(c[2] - home[2]) <= 2 else home, x, z))
                        deep = SIDE_H
                        at = [(q[0][0], hs[0] - deep, q[0][1]), (q[1][0], hs[1] - deep, q[1][1]), (q[1][0], hs[1], q[1][1]), (q[0][0], hs[0], q[0][1])]
                        uv = [(0, 0), (far / n / 2, 0), (far / n / 2, deep / 2), (0, deep / 2)]
                        ring_ = np.array(at)
                        if np.cross(ring_, np.roll(ring_, -1, 0)).sum(0) @ np.array((ox, 0, oz)) < 0: at, uv = at[::-1], uv[::-1]
                        under_ = (home[0], (home[2] + 1) // 2 - 1, home[1])
                        fine.slopes.append((tones['wall'], at, uv, under_))
                        n_sides += 1
                        # The wall along it: what is in one's way, and drawn over that, rising as the bridge does.
                        x, z = mx - ox * 0.3, mz - oz * 0.3
                        mid = height_at(bridges, home, home[0] + 0.5, home[1] + 0.5) - home[2] / 2
                        fine.box(x, z, min(hs) - mid, far / n, 0.2, WALL_H - 0.08, 'wall', math.atan2(uz, ux), under_)
                        inner, outer = ([(p[0] - ox * o, h, p[1] - oz * o) for p, h in zip(q, hs)] for o in (0.45, 0.15))
                        up = lambda p, h: (p[0], p[1] + h, p[2])
                        for face, out in (([up(inner[0], WALL_H), up(inner[1], WALL_H), up(outer[1], WALL_H), up(outer[0], WALL_H)], (0, 1, 0)), ([inner[0], inner[1], up(inner[1], WALL_H), up(inner[0], WALL_H)], (-ox, 0, -oz)), ([outer[0], outer[1], up(outer[1], WALL_H), up(outer[0], WALL_H)], (ox, 0, oz))):
                            r_ = np.array(face)
                            if np.cross(r_, np.roll(r_, -1, 0)).sum(0) @ np.array(out) < 0: face = face[::-1]
                            fine.slopes.append((tones['wall'], face, [(0, 0), (far / n / 2, 0), (far / n / 2, 0.5), (0, 0.5)], under_))
    # ── What it ends on: a wall down to the ground there ──
    for x, z, ux, uz, w, h, _, l in bridges.ends:
        n = max(1, round(w / 1.5))
        for i in range(n):
            q = [(x - ux * 1.3 - uz * o, z - uz * 1.3 + ux * o) for o in (w * (i / n - 0.5), w * ((i + 1) / n - 0.5))]
            mx, mz = (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2
            home = cell_at(l, mx, mz)
            X, Z = math.floor(mx - ux), math.floor(mz - uz)
            if not home or not (0 <= X < SIZE and 0 <= Z < SIZE): continue
            y1 = home[2] / 2 - OFF_MOST - 0.1
            y0 = level[X, Z] - 1
            if y1 - y0 < 1.2: continue
            at = [(*q[0][:1], y0, q[0][1]), (q[1][0], y0, q[1][1]), (q[1][0], y1, q[1][1]), (q[0][0], y1, q[0][1])]
            uv = [(0, 0), (w / n / 2, 0), (w / n / 2, (y1 - y0) / 2), (0, (y1 - y0) / 2)]
            ring_ = np.array(at)
            if np.cross(ring_, np.roll(ring_, -1, 0)).sum(0) @ np.array((-ux, 0, -uz)) < 0: at, uv = at[::-1], uv[::-1]
            fine.slopes.append((tones['wall'], at, uv, (home[0], (home[2] + 1) // 2 - 1, home[1])))
    # ── Their piers: rows of posts across them, clear of what goes under ──
    roads = [(g, wide / 2 + PIER_W) for g, wide in under]
    tree = shapely.STRtree([g for g, _ in roads]) if roads else None
    n_piers = 0
    for l, kind, w, g in bridges.lines:
        for j in range(1, max(1, round(g.length / PIER_EVERY))):
            d = g.length * j / max(1, round(g.length / PIER_EVERY))
            a, b = g.interpolate(d - 0.3), g.interpolate(d + 0.3)
            far = math.hypot(b.x - a.x, b.y - a.y)
            if far < 0.1: continue
            ux, uz = (b.x - a.x) / far, (b.y - a.y) / far
            m = max(1, round((w - 1.5) / PIER_APART))
            for i in range(m):
                o = (i - (m - 1) / 2) * (w - 1.5) / m
                x, z = (a.x + b.x) / 2 - uz * o, (a.y + b.y) / 2 + ux * o
                X, Z = math.floor(x), math.floor(z)
                y2 = of[l].get((X, Z))
                if y2 is None or any(q < y2 for q, _ in bridges.columns[X, Z]): continue
                h = y2 / 2 - 1 - level[X, Z]
                if h < 2 or h > 15 or tree and any(roads[t][0].distance(Point(x, z)) < roads[t][1] for t in tree.query(Point(x, z).buffer(30))): continue
                fine.box(x, z, level[X, Z] - 0.4, PIER_W, PIER_W, h + 0.4, 'wall', math.atan2(uz, ux), (X, math.ceil(level[X, Z]) - 1, Z))
                n_piers += 1
    print('smooth:', n_sides, 'pieces of sides,', n_piers, 'piers')
    return left
