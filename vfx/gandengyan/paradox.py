"""A paradox (奇偶, 单双, 大小, 因果, 天地大同): a closed book opens, its pages riffle over to the last, it shuts, and falls in on itself
into a star, which the game then flies to where the rule is told.

1 unit is a page's width. Every page is a sheet of paper worked out here, step by step: it bends but does not stretch, is thrown
over by the wind that turns it, held back by the air, drops, and lies on those under it; the pages in the air keep their order.
The boards are stiff, on the spine's hinges. Two books: a plain one, its leather dyed by the card's colour in the game, and for
天地大同 a rich one, whose pages light up with the marks of the four as they turn.

The writing on the pages, and the marks, were set as a web page: paradox-pages.jpg, paradox-marks.png.
"""
import math, os, random, struct, sys

try:
    import numpy as np
except ImportError:
    # (In WSL only what there is to film is asked for: film.py.)
    np = None

HERE = os.path.dirname(os.path.abspath(__file__))
VIEWS = {'front': 64.0}
FILMS = ('paradox', 'paradox-all')
TILE = (768, 576)
AIM = (0, 0, 0.1)
FAR = 11.0
SPAN = 3.5
FPS = 60
# When it all happens (s): the front board opens; the first page goes, and the last; the back board comes over; it falls in; the star is whole.
OPEN, RIFFLE, SHUT, FALL, STAR = (0.04, 0.58), (0.6, 1.5), (1.62, 2.12), (2.14, 2.56), 2.5
FRAMES = 252
LAYERS = (('light', 'light', 1.6), ('cover', 'cover', 1.0), ('dyed', 'dyed', 1.0), ('glow', 'glow', 12.0))
ACROSS = 2

# Pages; a page's corners, across and down it; its size; the block's thickness.
N, U, V = 64, 16, 6
W, H, T = 1.0, 1.4, 0.25
DZ = T / N
# The boards: so much larger than the pages, and so thick.
BW, BH, THICK = 1.06, 1.52, 0.034

smooth = lambda t: (lambda x: x * x * (3 - 2 * x))(np.clip(t, 0, 1))
within = lambda t, span: (t - span[0]) / (span[1] - span[0])


def hinge(t):
    """The boards' and the spine's turns at t (rad, from +x over +z): the front board, the back one, and the spine from back to front."""
    k = within(t, OPEN)
    # (Lifted slowly, then thrown open; down at the far side without a bounce.)
    front = math.pi * smooth(np.clip(k, 0, 1) ** 1.15)
    j = np.clip(within(t, SHUT), 0, 1)
    # (It falls shut: faster and faster, to a clap.)
    back = math.pi * (0.35 * smooth(j) + 0.65 * j ** 2.4)
    spine = math.pi / 2 + front / 2 + back / 2
    return front, back, spine


def sheets():
    """Every page at every half picture: (moments, N, U, V, 3); and when each goes."""
    rng = np.random.default_rng(5)
    moments = int(SHUT[1] * FPS * 2) + 14
    # (The first few one by one, then ever faster, the last let fall by itself.)
    k = np.linspace(0, 1, N)
    goes = RIFFLE[0] + (RIFFLE[1] - RIFFLE[0]) * (0.62 * k + 0.38 * (1 - (1 - k) ** 2.2)) + rng.normal(0, 0.006, N)
    goes[0], goes[-1] = RIFFLE[0] - 0.06, RIFFLE[1] + 0.05
    goes = np.sort(goes)
    at_u = (N / 2 - 0.5 - np.arange(N)) * DZ  # (along the spine: the first page nearest the front board)
    y = np.linspace(-H / 2, H / 2, V)
    along = np.linspace(0, W, U)
    du, dv = W / (U - 1), H / (V - 1)
    dd = math.hypot(du, dv)
    X = np.zeros((N, U, V, 3))
    X[..., 0] = along[None, :, None]
    X[..., 1] = y[None, None, :]
    X[..., 2] = at_u[:, None, None]
    P = X.copy()
    tilt = rng.uniform(-0.28, 0.5, N)[:, None, None] * np.linspace(-1, 1, V)[None, None, :]
    strong = rng.uniform(0.86, 1.14, N)[:, None, None]
    sub = 10
    dt = 1 / (FPS * 2 * sub)
    out = np.zeros((moments, N, U, V, 3), dtype=np.float32)
    parity = [np.arange(1, N - 1, 2), np.arange(0, N - 1, 2)]

    def pull(a, b, rest, stiff, wa=0.5, wb=0.5):
        d = b - a
        l = np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9
        c = d * ((l - rest) / l) * stiff
        a += c * wa
        b -= c * wb

    rank = np.arange(N)[:, None, None]
    under = {'front': rank + 0.5, 'back': N - 0.5 - rank}

    def kept(X, P, board, turn, at, hx, hz):
        """Each page off a board by those that lie between them; where the board is under it or over it. Whether it lies there."""
        way, off = (math.cos(turn), math.sin(turn)), (math.sin(turn), -math.cos(turn)) if board == 'front' else (-math.sin(turn), math.cos(turn))
        x, z = X[..., 0] - at[0], X[..., 2] - at[1]
        # (Near the spine its hinge says how high it is.)
        own = (hx - at[0]) * off[0] + (hz - at[1]) * off[1]
        near = smooth(np.sqrt((X[..., 0] - hx) ** 2 + (X[..., 2] - hz) ** 2) / 0.26)
        must = own + (under[board] * DZ - own) * near
        here = x * off[0] + z * off[1]
        c = np.where(x * way[0] + z * way[1] > 0, np.maximum(0, must - here), 0)
        # (What it was going into the board is gone: it does not bounce.)
        for Q in (X, P):
            Q[..., 0] += c * off[0]
            Q[..., 2] += c * off[1]
        return (here + c < must + DZ * 0.6) & (x * way[0] + z * way[1] > 0)

    for m in range(moments):
        for q in range(sub):
            t = (m + (q + 1) / sub) / (FPS * 2)
            front, back, spine = hinge(t)
            d = np.array([math.cos(spine), 0, math.sin(spine)])
            hx, hz = (at_u * d[0])[:, None, None], (at_u * d[2])[:, None, None]
            ends = (T / 2 * d[0], T / 2 * d[2]), (-T / 2 * d[0], -T / 2 * d[2])
            ago = (t - goes)[:, None, None]
            gone = ago > 0
            vel = (X - P) / dt
            arm = X - X[:, :1]
            r = np.sqrt(arm[..., 0] ** 2 + arm[..., 2] ** 2) + 1e-6
            turn = np.arctan2(arm[..., 2], arm[..., 0])
            turn = np.where(turn < -1.2, turn + 2 * math.pi, turn)
            # The wind that turns it: hard at first, under its free edge; less once it is over the top.
            push = np.where(gone, np.where(turn < 1.9, 150 * np.exp(-ago / 0.2) + 46, 34), 0) * strong * (1 + tilt) * (0.25 + 0.75 * r)
            lain = np.where(turn > 2.95, 0.0, 1.0)
            push = push * lain
            acc = np.zeros_like(X)
            acc[..., 0] = -np.sin(turn) * push
            acc[..., 2] = np.cos(turn) * push - 7
            # The air: hard against its face, little along it.
            slow = np.where(gone & (lain > 0), 6.5, 22.0)
            P, X = X, X + vel * dt * np.exp(-slow * dt)[..., None] + acc * dt * dt
            X = X.copy()
            for _ in range(7):
                X[:, 0, :, 0], X[:, 0, :, 1], X[:, 0, :, 2] = hx[:, :, 0], y, hz[:, :, 0]
                for s in (0, 1):
                    pull(X[:, s:-1:2], X[:, s + 1::2][:, :X[:, s:-1:2].shape[1]], du, 1.0)
                for s in (0, 1):
                    pull(X[:, :, s:-1:2], X[:, :, s + 1::2][:, :, :X[:, :, s:-1:2].shape[2]], dv, 1.0)
                pull(X[:, :-1, :-1], X[:, 1:, 1:], dd, 0.45)
                pull(X[:, :-1, 1:], X[:, 1:, :-1], dd, 0.45)
                # (Paper springs back flat: harder down it, which is bent already across it.)
                pull(X[:, :-2], X[:, 2:], 2 * du, 0.2)
                pull(X[:, :-4], X[:, 4:], 4 * du, 0.06)
                pull(X[:, :, :-2], X[:, :, 2:], 2 * dv, 0.5)
                # Those in the air in their order: the later never through the one before it.
                way = np.zeros_like(X)
                way[:, 1:-1] = X[:, 2:] - X[:, :-2]
                way[:, 0], way[:, -1] = X[:, 1] - X[:, 0], X[:, -1] - X[:, -2]
                way /= np.sqrt(way[..., 0:1] ** 2 + way[..., 2:3] ** 2) + 1e-9
                for i in parity:
                    off = X[i] - X[i + 1]
                    gap = -way[i + 1][..., 2] * off[..., 0] + way[i + 1][..., 0] * off[..., 2]
                    c = np.clip(DZ * 0.9 - gap, 0, 0.03) * 0.5
                    c[:, 0] = 0
                    # (Only between two that go: one lying at the left and one at the right are not in each other's way.)
                    alike = way[i][..., 0] * way[i + 1][..., 0] + way[i][..., 2] * way[i + 1][..., 2]
                    c = np.where((ago[i] > 0) & (alike > 0.25), c, 0)
                    n = np.stack([-way[i + 1][..., 2], np.zeros_like(gap), way[i + 1][..., 0]], axis=-1)
                    X[i] += n * c[..., None]
                    X[i + 1] -= n * c[..., None]
                on = kept(X, P, 'front', front, ends[0], hx, hz)
                on |= kept(X, P, 'back', back, ends[1], hx, hz)
            # What has come to lie stays.
            P[on] += (X[on] - P[on]) * 0.35
            X[:, 0, :, 0], X[:, 0, :, 1], X[:, 0, :, 2] = hx[:, :, 0], y, hz[:, :, 0]
        out[m] = X
    return out, goes


# How the whole of it is held, and how it falls in on itself.

def held(t):
    """Where the whole book is at t: how far it is moved so that it stays in the middle, and how it is turned (rad: about x, y, z)."""
    front, back, _ = hinge(t)
    to = -W / 2 * (1 - front / math.pi) + W / 2 * (back / math.pi)
    k = smooth(t / 0.9)
    return to, (0.05 * math.sin(t * 2.1), 0.10 * math.cos(t * 1.7), -0.2 + 0.2 * k + 0.12 * smooth((t - 1.5) / 0.7)), 0.06 * math.sin(t * 2.6)


def placed(p, t):
    """Points of the book as they are in the room at t: held, and once it falls in, wound into its middle, the nearest first."""
    to, (rx, ry, rz), up = held(t)
    p = p + np.array([to, 0, 0])
    for a, (i, j) in ((rx, (1, 2)), (ry, (2, 0)), (rz, (0, 1))):
        c, s = math.cos(a), math.sin(a)
        q = p.copy()
        q[..., i], q[..., j] = c * p[..., i] - s * p[..., j], s * p[..., i] + c * p[..., j]
        p = q
    p = p + np.array([0, 0, 0.1 + up])
    k = within(t, FALL)
    if k > 0:
        c = np.array(AIM)
        v = p - c
        r = np.linalg.norm(v, axis=-1)
        # (Pulled in faster and faster; what is farther out later, drawn out into a spiral.)
        own = np.clip((k * 1.5 - 0.5 * np.clip(r / 1.0, 0, 1)), 0, 1)
        left = 1 - own ** 2.1
        a = 5.2 * own ** 2.6 * (0.5 + 0.5 * left)
        co, si = np.cos(a), np.sin(a)
        v = np.stack([co * v[..., 0] - si * v[..., 1], si * v[..., 0] + co * v[..., 1], v[..., 2]], axis=-1) * np.maximum(left, 0.004)[..., None]
        p = c + v
    return p


# The case: both boards and the spine between them, as one piece of leather; what is on it goes with it.

ARC = 10


def case(side, u, v, t, out=0.0):
    """A place on the outside of the case: a board's (`side` 'front' or 'back', u from its hinge, v up it) or the spine's (u: -1 to 1 from back to front); `out`, so far off it."""
    front, back, spine = hinge(t)
    d = np.array([math.cos(spine), 0, math.sin(spine)])
    n = np.array([math.sin(spine), 0, -math.cos(spine)])  # (the way the pages are)
    u, v = np.asarray(u, dtype=float), np.asarray(v, dtype=float)
    half = T / 2 + 0.006
    if side == 'spine':
        a = u * 1.05
        flat = np.sin(a) / math.sin(1.05) * half
        deep = (np.cos(a) - math.cos(1.05)) / (1 - math.cos(1.05)) * 0.06
        p = flat[..., None] * d - (deep[..., None] + out) * n
    else:
        s, turn = (1, front) if side == 'front' else (-1, back)
        way = np.array([math.cos(turn), 0, math.sin(turn)])
        off = np.array([-math.sin(turn), 0, math.cos(turn)]) * s * (1 if side == 'front' else 1)
        # (The groove a board turns in.)
        dip = -0.016 * np.exp(-((u - 0.05) / 0.022) ** 2)
        p = s * half * d + u[..., None] * way + (dip + out)[..., None] * off if np.ndim(dip) else s * half * d + u * way + (dip + out) * off
    p = p + 0.0
    p[..., 1] = v
    return p


def grid(nu, nv):
    return [(i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1) for i in range(nu - 1) for j in range(nv - 1)]


def rounded(u, v, corner=0.07):
    """A board's corner, rounded off."""
    inner = BW - corner
    reach = BH / 2 - np.where(u > inner, corner - np.sqrt(np.maximum(0, corner ** 2 - (u - inner) ** 2)), 0)
    return np.clip(v, -1, 1) * reach


def pieces(rich):
    """What is on the case: (name, stuff, faces, how thick, where it all is at t)."""
    made = []
    # The leather: back board, spine, front board.
    nb, nv = 26, 34
    ub, vb = np.linspace(0, BW, nb), np.linspace(-1, 1, nv)
    us = np.linspace(-1, 1, ARC)[1:-1]

    def leather(t, out=0.0):
        gu, gv = np.meshgrid(ub, vb, indexing='ij')
        y = rounded(gu, gv)
        back = case('back', gu[::-1], y[::-1], t, out)
        front = case('front', gu, y, t, out)
        su, sv = np.meshgrid(us, vb * BH / 2, indexing='ij')
        return np.concatenate([back, case('spine', su, sv, t, out), front]).reshape(-1, 3)
    made.append(('leather', 'leather', grid(2 * nb + len(us), nv), THICK, lambda t: leather(t), 1))
    # Inside the boards, paper.
    iu, iv = np.linspace(0.03, BW - 0.05, 14), np.linspace(-BH / 2 + 0.05, BH / 2 - 0.05, 12)
    gu, gv = np.meshgrid(iu, iv, indexing='ij')
    for side in ('front', 'back'):
        made.append((side + ' lining', 'lining', grid(14, 12), 0.004, lambda t, side=side: case(side, gu, gv, t, -0.004).reshape(-1, 3), 0))

    def strip(side, path, wide, stuff, thick, high):
        """A flat line along a closed path on a board."""
        path = np.array(path)
        ahead, behind = np.roll(path, -1, 0), np.roll(path, 1, 0)
        way = ahead - behind
        way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-9
        across = np.stack([-way[:, 1], way[:, 0]], axis=1)
        a, b = path - across * wide / 2, path + across * wide / 2
        n = len(path)
        pts = np.concatenate([a, b])
        faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        made.append((side + ' line', stuff, faces, thick, lambda t: case(side, pts[:, 0], pts[:, 1], t, THICK + high), 1))

    def frame(inset, round_, n=26):
        x0, x1, y1 = 0.12 + inset, BW - 0.05 - inset, BH / 2 - 0.05 - inset
        out = []
        for (ax, ay), (bx, by) in (((x0, -y1), (x1, -y1)), ((x1, -y1), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, -y1))):
            l = math.hypot(bx - ax, by - ay)
            for i in range(n):
                s = round_ + (l - 2 * round_) * i / (n - 1)
                out.append((ax + (bx - ax) * s / l, ay + (by - ay) * s / l))
        return out
    # The triangle that cannot be: three pieces, each over the next and under the one before.
    S = 2
    turned = lambda p: (S - p[0] - p[1], p[0])
    one = [(0, 0), (S + 1, 0), (-2, S + 3), (-1, S + 3), (S + 3, -1), (0, -1)]

    def inside(p, poly):
        c = False
        for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
            if (ay > p[1]) != (by > p[1]) and p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax:
                c = not c
        return c

    def tribar(side, cx, cy, size, thick, stuff):
        poly, k = one, 4  # (k: a side of the lattice in so many)
        mid = ((S) / 3, (S) / 3)
        for part in range(3):
            pts, idx, faces = [], {}, []

            def corner(i, j):
                if (i, j) not in idx:
                    idx[(i, j)] = len(pts)
                    pts.append((i / k, j / k))
                return idx[(i, j)]
            for i in range(-3 * k, (S + 5) * k):
                for j in range(-3 * k, (S + 5) * k):
                    for tri in (((i, j), (i + 1, j), (i, j + 1)), ((i + 1, j), (i + 1, j + 1), (i, j + 1))):
                        if inside((sum(c[0] for c in tri) / 3 / k, sum(c[1] for c in tri) / 3 / k), poly):
                            faces.append(tuple(corner(*c) for c in tri))
            # (A little smaller than its place: dark between them.)
            pts = np.array(pts)
            ring = np.array(poly, dtype=float)
            flat = lambda q: np.stack([(q[..., 0] - mid[0]) + (q[..., 1] - mid[1]) / 2, (q[..., 1] - mid[1]) * math.sqrt(3) / 2], axis=-1)
            xy, edge = flat(pts), flat(ring)
            for _ in range(2):
                push = np.zeros_like(xy)
                for a, b in zip(edge, np.roll(edge, -1, 0)):
                    e = b - a
                    n_ = np.array([-e[1], e[0]]) / np.linalg.norm(e)
                    s = np.clip(((xy - a) @ e) / (e @ e), 0, 1)
                    dist = np.linalg.norm(xy - (a + s[:, None] * e), axis=1)
                    push += np.where((dist < 0.11)[:, None], n_ * (0.11 - dist)[:, None], 0)
                xy = xy + push * 0.6
            up = (1 if side == 'front' else -1)
            q = np.stack([cx + xy[:, 0] * size, cy + xy[:, 1] * size], axis=1)
            made.append((f'{side} triangle {part}', stuff, faces, thick, lambda t, q=q: case(side, q[:, 0], q[:, 1], t, THICK + 0.002), 1))
            poly = [turned(p) for p in poly]
    for side in ('front', 'back'):
        strip(side, frame(0, 0.03), 0.016, 'gold', 0.01, 0.0)
        strip(side, frame(0.035, 0.03), 0.006, 'gold', 0.008, 0.0)
        tribar(side, 0.585, -0.03, 0.084, 0.016, 'gold')
        if rich:
            circle = lambda r, n=72, wob=0: [(0.6 + (r + wob * math.cos(12 * a)) * math.cos(a), (r + wob * math.cos(12 * a)) * math.sin(a)) for a in (2 * math.pi * i / n for i in range(n))]
            strip(side, circle(0.4, wob=0.012, n=144), 0.014, 'gold', 0.012, 0.0)
            strip(side, circle(0.365), 0.006, 'gold', 0.008, 0.0)
            # Metal over its corners, cut in a curve, a stone in each.
            for sy in (-1, 1):
                for far in (1, 0):
                    x0, r = (BW + 0.012 if far else 0.115), 0.27 if far else 0.17
                    pts, faces, m = [], [], 9
                    for i in range(m):
                        for j in range(m):
                            a, b = i / (m - 1), 0.06 + 0.94 * j / (m - 1)
                            # (From the corner in, as far as a curve between its two sides.)
                            w = r * b * (1 - 0.42 * math.sin(math.pi * a))
                            x, y_ = w * math.cos(a * math.pi / 2), w * math.sin(a * math.pi / 2)
                            pts.append((x0 - x if far else x0 + x, sy * (BH / 2 + 0.012 - y_)))
                    q = np.array(pts)
                    u_, v_ = q[:, 0], q[:, 1]
                    if far:
                        v_ = np.sign(v_) * np.minimum(np.abs(v_), np.abs(rounded(np.clip(u_, 0, BW), np.sign(v_), 0.07)) + 0.012)
                    made.append((f'{side} corner', 'gold', grid(m, m), 0.016, lambda t, u_=u_, v_=v_, side=side: case(side, u_, v_, t, THICK + 0.001), 1))
            for x, y_, r, stuff in ((0.6, 0.56, 0.05, 'stone 0'), (0.94, 0.0, 0.0, ''), (0.6, -0.56, 0.05, 'stone 2'), (0.25, 0.0, 0.045, 'stone 1'), (0.95, 0.0, 0.045, 'stone 3'), (0.6, -0.03, 0.066, 'stone 4')):
                if r:
                    gem(made, side, x, y_, r, stuff)
    if rich:
        for v0 in (-0.5, -0.18, 0.18, 0.5):
            su, sv = np.meshgrid(np.linspace(-1, 1, 12), np.array([v0 - 0.018, v0, v0 + 0.018]), indexing='ij')
            made.append(('band', 'gold', grid(12, 3), 0.018, lambda t, su=su, sv=sv: case('spine', su, sv, t, THICK + 0.002).reshape(-1, 3), 1))
    return made


def gem(made, side, x, y, r, stuff):
    """A cut stone in a ring of gold."""
    n, pts, faces = 12, [], []
    for k, (f, high) in enumerate(((1, 0.0), (0.98, 0.35), (0.62, 0.72))):
        for i in range(n):
            a = 2 * math.pi * (i + 0.5 * (k % 2)) / n
            pts.append((x + r * f * math.cos(a), y + r * f * math.sin(a), high * r))
    for k in range(2):
        for i in range(n):
            j = (i + 1) % n
            faces.append((k * n + i, k * n + j, k * n + n + j, k * n + n + i))
    faces.append(tuple(2 * n + i for i in range(n)))
    q = np.array(pts)
    made.append((stuff, stuff, faces, 0, lambda t: case(side, q[:, 0], q[:, 1], t, THICK + 0.006 + q[:, 2]), 0))
    m = 48
    ring = np.array([(x + (r + w) * math.cos(a), y + (r + w) * math.sin(a), h) for w, h in ((-0.002, 0.016), (0.008, 0.02), (0.016, 0.004)) for a in (2 * math.pi * i / m for i in range(m))])
    f = [(k * m + i, k * m + (i + 1) % m, k * m + m + (i + 1) % m, k * m + m + i) for k in range(2) for i in range(m)]
    made.append(('setting', 'gold', f, 0, lambda t: case(side, ring[:, 0], ring[:, 1], t, THICK + ring[:, 2]), 1))


# The scene.

def build(bpy, work):
    s = bpy.context.scene
    for name, rich in (('paradox', False), ('paradox-all', True)):
        col = bpy.data.collections.new(name)
        s.collection.children.link(col)
    # (Made, with the way each piece goes, in sim.)


def cached(bpy, col, name, faces, frames, path, stuff, thick, flat=False, uvs=None, smooth_=True):
    """A mesh whose corners go where `frames` has them, two to a picture."""
    n = frames.shape[1]
    with open(path, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, n, 0.0, 0.5, len(frames)))
        f.write(frames.astype('<f4').tobytes())
    me = bpy.data.meshes.new(name)
    me.from_pydata(frames[0].tolist(), [], [tuple(int(i) for i in f) for f in faces])
    for p in me.polygons:
        p.use_smooth = smooth_
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    c = o.modifiers.new('way', 'MESH_CACHE')
    c.cache_format, c.filepath, c.frame_start, c.frame_scale, c.interpolation = 'PC2', path, 0, 2, 'LINEAR'
    c.forward_axis, c.up_axis = 'POS_Y', 'POS_Z'
    me['stuff'] = stuff
    return o


def sim(bpy, work):
    for me in [o for o in bpy.data.objects if o.type == 'MESH']:
        bpy.data.objects.remove(me)
    if os.environ.get('KEPT') and os.path.exists(os.path.join(work, 'sheets.npz')):
        z = np.load(os.path.join(work, 'sheets.npz'))
        paper, goes = z['paper'], z['goes']
    else:
        paper, goes = sheets()
        np.savez(os.path.join(work, 'sheets.npz'), paper=paper, goes=goes)
    print('pages', paper.shape, 'the last lies at', round(float(goes[-1]), 2))
    whole = int(math.ceil(FALL[1] * FPS * 2)) + 2
    times = np.arange(whole) / (FPS * 2)
    for film, rich in (('paradox', False), ('paradox-all', True)):
        col = bpy.data.collections[film]
        frames = np.stack([placed(paper[min(m, len(paper) - 1)].astype(float), t) for m, t in enumerate(times)]).reshape(whole, -1, 3)
        faces = [(p * U * V + i * V + j, p * U * V + (i + 1) * V + j, p * U * V + (i + 1) * V + j + 1, p * U * V + i * V + j + 1) for p in range(N) for i in range(U - 1) for j in range(V - 1)]
        o = cached(bpy, col, film + ' pages', faces, frames, os.path.join(work, film + '-pages.pc2'), 'paper', DZ)
        me = o.data
        uv = me.uv_layers.new(name='uv')
        a = np.zeros((len(me.loops), 2), dtype=np.float32)
        vi = np.zeros(len(me.loops), dtype=np.int32)
        me.loops.foreach_get('vertex_index', vi)
        a[:, 0], a[:, 1] = (vi // V % U) / (U - 1), (vi % V) / (V - 1)
        uv.data.foreach_set('uv', a.ravel())
        which = np.repeat(np.arange(N), U * V)
        me.attributes.new('page', 'FLOAT', 'POINT').data.foreach_set('value', which.astype(np.float32))
        me.attributes.new('goes', 'FLOAT', 'POINT').data.foreach_set('value', goes[which].astype(np.float32))
        r = o.modifiers.new('round', 'SUBSURF')
        r.levels, r.render_levels, r.boundary_smooth = 0, 2, 'PRESERVE_CORNERS'
        k = o.modifiers.new('thick', 'SOLIDIFY')
        k.thickness, k.offset = DZ * 0.8, 0
        k.use_even_offset = False
        k.material_offset, k.material_offset_rim = 1, 2
        for i, (name, stuff, faces, thick, way, up) in enumerate(pieces(rich)):
            frames = np.stack([placed(np.asarray(way(t)), t) for t in times])
            o = cached(bpy, col, f'{film} {name} {i}', faces, frames, os.path.join(work, f'{film}-{i}.pc2'), stuff, thick, smooth_='stone' not in stuff)
            if thick:
                k = o.modifiers.new('thick', 'SOLIDIFY')
                k.thickness, k.offset = thick, 0 if 'lining' in name else 1
                k.use_even_offset = 'corner' not in name
                o['thick'] = thick
                if stuff in ('leather', 'gold'):
                    b = o.modifiers.new('bevel', 'BEVEL')
                    b.width, b.segments, b.limit_method, b.angle_limit = min(0.012, thick * 0.35), 3, 'ANGLE', 0.9
        for o in col.objects:
            # (Gone into the star.)
            for f, gone in ((0, False), (int(FALL[1] * FPS), True)):
                o.hide_render = gone
                o.keyframe_insert('hide_render', frame=f)
        print(film, len(col.objects), 'pieces')
    star(bpy, work)


def star(bpy, work):
    """The star, and the light that is drawn into it: motes wound in with the book, then going round it."""
    s = bpy.context.scene
    col = bpy.data.collections.get('star') or bpy.data.collections.new('star')
    if col.name not in s.collection.children:
        s.collection.children.link(col)
    # Five points, cut to a ridge from each to its middle, on both sides.
    r, k = 0.3, 0.46
    verts = [(0, 0, 0.1), (0, 0, -0.1)] + [(math.sin(a) * (r if i % 2 == 0 else r * k), math.cos(a) * (r if i % 2 == 0 else r * k), 0) for i, a in ((i, math.pi * i / 5) for i in range(10))]
    faces = [(0, 2 + (i + 1) % 10, 2 + i) for i in range(10)] + [(1, 2 + i, 2 + (i + 1) % 10) for i in range(10)]
    me = bpy.data.meshes.new('star')
    me.from_pydata(verts, [], faces)
    me['stuff'] = 'star'
    o = bpy.data.objects.new('star', me)
    col.objects.link(o)
    b = o.modifiers.new('bevel', 'BEVEL')
    b.width, b.segments, b.limit_method = 0.016, 4, 'NONE'
    o.location = AIM
    o.rotation_mode = 'XYZ'
    for f in range(FRAMES):
        t = f / FPS
        # It swells out of the point the book fell into, past its size and back.
        j = (t - (STAR - 0.14)) / 0.34
        size = 0.0001 if j <= 0 else 1 - math.exp(-5.5 * j) * math.cos(6.2 * j)
        o.scale = [size] * 3
        # (It turns as the book was wound, slower and slower.)
        spun = max(0, t - STAR + 0.14)
        o.rotation_euler = (0.22 * math.sin(spun * 3.1), 0.3 * math.sin(spun * 2.3 + 0.6), 1.15 * spun + 3.0 * (1 - math.exp(-3.2 * spun)))
        o.keyframe_insert('scale', frame=f)
        o.keyframe_insert('rotation_euler', frame=f)
    # Motes.
    rng = np.random.default_rng(11)
    n = 420
    a0, far, up = rng.uniform(0, 6.28, n), rng.uniform(0.5, 1.45, n), rng.normal(0, 0.28, n)
    born, gets = FALL[0] - 0.12 + rng.uniform(0, 0.28, n), rng.uniform(0.26, 0.44, n)
    size = 0.004 + 0.011 * rng.random(n) ** 3
    stays = rng.random(n) < 0.12
    orbit, pace, lean = rng.uniform(0.3, 0.5, n), rng.uniform(1.6, 3.4, n), rng.uniform(-0.7, 0.7, n)
    octa = np.array([(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], dtype=float)
    frames = np.zeros((FRAMES * 2 + 2, n * 6, 3), dtype=np.float32)
    for m in range(len(frames)):
        t = m / (FPS * 2)
        k = np.clip((t - born) / gets, 0, 1)
        r_ = far * (1 - k ** 2.3)
        a = a0 + 4.6 * k ** 2
        show = np.where((t > born) & (k < 1), np.minimum(1, (t - born) / 0.08), 0.0)
        # (Some few do not fall in: they go round it.)
        after = np.where(stays, np.clip((t - born - gets) / 0.5, 0, 1), 0)
        since = np.maximum(0, t - born - gets)
        r_ = np.where(after > 0, orbit * (1 - np.exp(-since * 5)), r_)
        a = np.where(after > 0, a0 + 4.6 + pace * since + 2 * (1 - np.exp(-3 * since)), a)
        show = np.where(after > 0, after * (0.6 + 0.4 * np.sin(since * 9 + a0 * 7)), show)
        p = np.stack([r_ * np.cos(a), r_ * np.sin(a), up * (1 - k) + after * r_ * lean * np.sin(a)], axis=1) + np.array(AIM)
        frames[m] = (p[:, None] + octa[None] * (size * show)[:, None, None]).reshape(-1, 3)
    tri = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    cached(bpy, col, 'motes', [tuple(6 * i + j for j in f) for i in range(n) for f in tri], frames, os.path.join(work, 'motes.pc2'), 'mote', 0)


def dress(bpy, film, of):
    """What each thing is made of, and the light, for a pass: 'light', what the room's light does, the leather black; 'dyed', what it does on the leather alone, as if white (the game dyes it); 'glow', what the thing gives off itself."""
    from mathutils import Vector
    s = bpy.context.scene
    rich = film == 'paradox-all'
    for name in FILMS:
        bpy.context.view_layer.layer_collection.children[name].exclude = name != film
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    s.cycles.max_bounces, s.cycles.volume_bounces = 8, 0
    key = lambda sock, points: [(setattr(sock, 'default_value', v), sock.keyframe_insert('default_value', frame=t * FPS)) for t, v in points]

    class Stuff:
        def __init__(self, name):
            self.mat = bpy.data.materials.new(name)
            self.mat.use_nodes = True
            self.nt = self.mat.node_tree
            self.b = next(x for x in self.nt.nodes if x.type == 'BSDF_PRINCIPLED')

        def new(self, kind, **inputs):
            n = self.nt.nodes.new(kind)
            for k, v in inputs.items():
                n.inputs[k.replace('_', ' ')].default_value = v
            return n

        def link(self, a, b):
            self.nt.links.new(a, b)

        def maths(self, op, a, b=0.0, clamp=False):
            m = self.nt.nodes.new('ShaderNodeMath')
            m.operation, m.use_clamp = op, clamp
            for i, v in enumerate((a, b)):
                if isinstance(v, (int, float)):
                    m.inputs[i].default_value = v
                else:
                    self.link(v, m.inputs[i])
            return m.outputs[0]

        def set(self, **k):
            for name, v in k.items():
                sock = self.b.inputs[name.replace('_', ' ')]
                if isinstance(v, (int, float, tuple)):
                    sock.default_value = v
                else:
                    self.link(v, sock)
            return self
    lit, glows, dyed = of == 'light', of == 'glow', of == 'dyed'
    # As it falls in on itself everything turns to light.
    melt = [(FALL[0] + 0.02, 0.0), (FALL[0] + 0.2, 1.6), (FALL[1] - 0.04, 9.0)]
    stuff = {}

    def melts(m, base=(1, 1, 1, 1)):
        if not glows:
            return m
        m.set(Emission_Color=base)
        m.b.inputs['Emission Strength'].default_value = 0
        key(m.b.inputs['Emission Strength'], melt)
        return m
    black = (0, 0, 0, 1)
    # Leather: grained, worn a little.
    m = Stuff('leather')
    at = m.new('ShaderNodeTexCoord')
    grain, worn = m.new('ShaderNodeTexVoronoi', Scale=70.0), m.new('ShaderNodeTexNoise', Scale=5.0, Detail=8.0, Roughness=0.65)
    for n in (grain, worn):
        m.link(at.outputs['Generated'], n.inputs['Vector'])
    bump = m.new('ShaderNodeBump', Strength=0.35, Distance=0.004)
    m.link(grain.outputs['Distance'], bump.inputs['Height'])
    m.link(bump.outputs[0], m.b.inputs['Normal'])
    shade = m.new('ShaderNodeMapRange', To_Min=0.62, To_Max=1.1)
    m.link(worn.outputs['Fac'], shade.inputs['Value'])
    if rich:
        tint = m.new('ShaderNodeMix')
        tint.data_type = 'RGBA'
        tint.inputs[6].default_value, tint.inputs[7].default_value = (0.008, 0.01, 0.045, 1), (0.03, 0.028, 0.12, 1)
        m.link(worn.outputs['Fac'], tint.inputs[0])
        if dyed:
            m.set(Base_Color=black, Specular_IOR_Level=0.0)
        else:
            m.link(tint.outputs[2], m.b.inputs['Base Color'])
            m.set(Roughness=0.42, Specular_IOR_Level=0.5)
    elif lit:
        m.set(Base_Color=black, Roughness=0.46, Specular_IOR_Level=0.45)
    else:
        white = m.new('ShaderNodeCombineColor')
        for i in range(3):
            m.link(shade.outputs[0], white.inputs[i])
        m.link(white.outputs[0], m.b.inputs['Base Color'])
        m.set(Roughness=0.6, Specular_IOR_Level=0.0 if dyed else 0.45)
    stuff['leather'] = melts(m)
    for name, colour, rough in (('gold', (1.0, 0.7, 0.28, 1), 0.24), ('gilt', (1.0, 0.74, 0.34, 1), 0.34)):
        m = Stuff(name)
        m.set(Base_Color=black if dyed else colour, Metallic=0.0 if dyed else 1.0, Roughness=rough, Specular_IOR_Level=0.0 if dyed else 0.5)
        stuff[name] = melts(m)
    # Paper, written on both sides; a page's own light as it turns.
    for name in ('paper', 'paper back', 'lining'):
        m = Stuff(name)
        if name != 'lining':
            uv, page = m.new('ShaderNodeUVMap'), m.new('ShaderNodeAttribute')
            page.attribute_name = 'page'
            part = m.new('ShaderNodeSeparateXYZ')
            m.link(uv.outputs[0], part.inputs[0])
            # (Its back read from the other side; each side the next of the four pages there are.)
            # (A sheet has a thickness, so both its sides face outward: which of them it is, its stuff says.)
            back = 1.0 if name == 'paper back' else 0.0
            x = m.maths('ABSOLUTE', m.maths('SUBTRACT', back, part.outputs[0]))
            n = m.maths('FLOORED_MODULO', m.maths('ADD', page.outputs['Fac'], -back), 4.0)
            col, row = m.maths('FLOORED_MODULO', n, 2.0), m.maths('FLOOR', m.maths('DIVIDE', n, 2.0))
            where = m.new('ShaderNodeCombineXYZ')
            m.link(m.maths('MULTIPLY', m.maths('ADD', x, col), 0.5), where.inputs[0])
            m.link(m.maths('MULTIPLY', m.maths('ADD', part.outputs[1], m.maths('SUBTRACT', 1.0, row)), 0.5), where.inputs[1])
            writing = m.new('ShaderNodeTexImage')
            writing.image = bpy.data.images.load(os.path.join(HERE, 'paradox-pages.jpg'), check_existing=True)
            m.link(where.outputs[0], writing.inputs[0])
            if dyed:
                m.set(Base_Color=black, Specular_IOR_Level=0.0)
            else:
                m.link(writing.outputs[0], m.b.inputs['Base Color'])
                m.set(Roughness=0.75, Specular_IOR_Level=0.25)
                m.b.inputs['Subsurface Weight'].default_value = 0.0
            if glows:
                now = m.new('ShaderNodeValue')
                now.outputs[0].default_value = 0
                for f in (0, FRAMES):
                    now.outputs[0].default_value = f / FPS
                    now.outputs[0].keyframe_insert('default_value', frame=f)
                for c in m.nt.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if hasattr(m.nt.animation_data.action, 'layers') else m.nt.animation_data.action.fcurves:
                    for k in c.keyframe_points:
                        k.interpolation = 'LINEAR'
                goes = m.new('ShaderNodeAttribute')
                goes.attribute_name = 'goes'
                ago = m.maths('SUBTRACT', now.outputs[0], goes.outputs['Fac'])
                on = m.new('ShaderNodeMapRange', From_Min=-0.12, From_Max=0.02)
                off = m.new('ShaderNodeMapRange', From_Min=0.5, From_Max=0.14)
                for r in (on, off):
                    r.interpolation_type = 'SMOOTHSTEP'
                    m.link(ago, r.inputs['Value'])
                flash = m.maths('MULTIPLY', on.outputs[0], off.outputs[0])
                last = m.new('ShaderNodeValue')
                key(last.outputs[0], melt)
                if rich:
                    marks = m.new('ShaderNodeTexImage')
                    marks.image = bpy.data.images.load(os.path.join(HERE, 'paradox-marks.png'), check_existing=True)
                    marks.image.colorspace_settings.name = 'Non-Color'
                    m.link(where.outputs[0], marks.inputs[0])
                    # Each mark in its own paradox's colour.
                    hue = m.new('ShaderNodeValToRGB')
                    hue.color_ramp.interpolation = 'CONSTANT'
                    e = hue.color_ramp.elements
                    cs = [c for c in MARKS]
                    e[0].position, e[0].color = 0.0, cs[0]
                    e[1].position, e[1].color = 0.25, cs[1]
                    e.new(0.5).color = cs[2]
                    e.new(0.75).color = cs[3]
                    m.link(m.maths('ADD', m.maths('DIVIDE', n, 4.0), 0.05), hue.inputs[0])
                    m.link(hue.outputs[0], m.b.inputs['Emission Color'])
                    s_ = m.maths('ADD', m.maths('MULTIPLY', m.maths('MULTIPLY', marks.outputs[0], flash), 11.0), last.outputs[0])
                else:
                    # (The ink itself.)
                    grey = m.new('ShaderNodeRGBToBW')
                    m.link(writing.outputs[0], grey.inputs[0])
                    ink = m.new('ShaderNodeMapRange', From_Min=0.5, From_Max=0.12)
                    m.link(grey.outputs[0], ink.inputs['Value'])
                    m.b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
                    s_ = m.maths('ADD', m.maths('MULTIPLY', m.maths('MULTIPLY', ink.outputs[0], flash), 3.6), last.outputs[0])
                m.link(s_, m.b.inputs['Emission Strength'])
        else:
            m.set(Base_Color=black if (dyed if rich else lit) else (0.1, 0.03, 0.12, 1) if rich else (0.3, 0.3, 0.3, 1), Roughness=0.7, Specular_IOR_Level=0.0 if dyed else 0.3)
            melts(m)
        stuff[name] = m
    edge = Stuff('edge')
    edge.set(Base_Color=black if dyed else (0.78, 0.68, 0.5, 1), Roughness=0.8, Specular_IOR_Level=0.0 if dyed else 0.2)
    stuff['edge'] = melts(edge)
    for i, c in enumerate((*MARKS, (0.9, 0.95, 1, 1))):
        m = Stuff(f'stone {i}')
        m.set(Base_Color=black if dyed else tuple(0.25 + 0.75 * v for v in c[:3]) + (1,), Roughness=0.03, IOR=1.7, Transmission_Weight=0.0 if dyed else 0.35, Specular_IOR_Level=0.0 if dyed else 0.8)
        if glows:
            m.b.inputs['Emission Color'].default_value = c
            key(m.b.inputs['Emission Strength'], [(0, 0.5), (1.0, 1.6), (SHUT[1] - 0.02, 1.6), (SHUT[1] + 0.06, 9), (FALL[1], 9)])
        stuff[f'stone {i}'] = m
    m = Stuff('star')
    m.set(Base_Color=black if dyed else (0.9, 0.92, 1, 1), Roughness=0.16, Metallic=0.0, Specular_IOR_Level=0.0 if dyed else 0.9)
    if glows:
        # Brighter where it is thick, its edges cut.
        facing = m.new('ShaderNodeLayerWeight', Blend=0.35)
        k = m.new('ShaderNodeMapRange', To_Min=7.0, To_Max=3.2)
        m.link(facing.outputs['Facing'], k.inputs['Value'])
        m.set(Emission_Color=(1, 1, 1, 1))
        m.link(k.outputs[0], m.b.inputs['Emission Strength'])
    stuff['star'] = m
    m = Stuff('mote')
    m.set(Base_Color=black, Specular_IOR_Level=0.0)
    if glows:
        m.set(Emission_Color=(1, 1, 1, 1), Emission_Strength=16.0)
    stuff['mote'] = m
    for o in bpy.data.objects:
        if o.type != 'MESH' or 'stuff' not in o.data:
            continue
        o.data.materials.clear()
        o.data.materials.append(stuff[o.data['stuff']].mat)
        if o.data['stuff'] == 'paper':
            o.modifiers['thick'].material_offset, o.modifiers['thick'].material_offset_rim = 1, 2
            o.data.materials.append(stuff['paper back'].mat)
            o.data.materials.append(stuff['gilt' if rich else 'edge'].mat)
        if o.data['stuff'] in ('star', 'mote'):
            # (Its light is its own: none of the room's hides in it.)
            o.visible_shadow = False
            o.hide_render = not glows and o.data['stuff'] == 'mote'
    for o in [o for o in bpy.data.objects if o.name.startswith('halo')]:
        bpy.data.objects.remove(o)

    def area(at, size, watts, colour, aim=(0, 0, 0.1)):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = at
        o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
        return o
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.85, 0.92, 1, 1), 0.0 if glows else 0.28
    if not glows:
        area((-2.6, 3.4, 4.6), 1.5, 260, (1.0, 0.94, 0.86))
        area((3.6, 1.2, 2.2), 1.6, 70, (0.7, 0.84, 1.0))
        area((0.4, -4.5, 3.4), 2.6, 46, (1.0, 0.97, 0.93))
        return
    # Light out of the gutter as the pages go; a flash out from between them as it claps shut; and what the star gives.
    l = bpy.data.lights.new('within', 'AREA')
    l.shape, l.size, l.size_y, l.color = 'RECTANGLE', 0.16, 1.2, (1, 1, 1)
    o = bpy.data.objects.new('within', l)
    s.collection.objects.link(o)
    o.location, o.rotation_euler = (0, 0, 0.17), (math.pi, 0, 0)
    o.visible_camera = False
    for t, v in ((0, 0), (0.3, 0.0), (0.62, 10), (1.5, 18), (1.85, 30), (SHUT[1] - 0.05, 46), (SHUT[1] + 0.02, 0)):
        l.energy = v * (1.7 if rich else 1)
        l.keyframe_insert('energy', frame=t * FPS)
    # (All round it, at its edges, for a moment.)
    for i in range(4):
        a = i * math.pi / 2
        l = bpy.data.lights.new('clap', 'POINT')
        l.shadow_soft_size = 0.02
        o = bpy.data.objects.new('clap', l)
        s.collection.objects.link(o)
        o.location = (0.62 * math.cos(a), 0.85 * math.sin(a), 0.12)
        o.visible_camera = False
        for t, v in ((0, 0), (SHUT[1] - 0.035, 0), (SHUT[1] + 0.02, 26 * (2.2 if rich else 1)), (SHUT[1] + 0.2, 3), (FALL[1], 0)):
            l.energy = v
            l.keyframe_insert('energy', frame=t * FPS)
    halo(bpy, s, rich, key)


def halo(bpy, s, rich, key):
    """The air about the star lit by it: thinner the farther out, nothing at its rim; and round the book for a moment as it shuts."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=32, ring_count=16, location=AIM)
    o = bpy.context.object
    o.name = 'halo'
    o.scale = (1.15, 1.15, 1.15)
    mat = bpy.data.materials.new('halo')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out, glow = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeEmission')
    at, l = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeVectorMath')
    l.operation = 'LENGTH'
    nt.links.new(at.outputs['Object'], l.inputs[0])

    def maths(op, a, b):
        m = nt.nodes.new('ShaderNodeMath')
        m.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                nt.links.new(v, m.inputs[i])
        return m.outputs[0]
    r = l.outputs['Value']
    near = maths('EXPONENT', maths('MULTIPLY', r, -8.5), 0)
    rim = maths('MAXIMUM', maths('SUBTRACT', 1.0, r), 0.0)
    strength = nt.nodes.new('ShaderNodeValue')
    key(strength.outputs[0], [(0, 0), (SHUT[1] - 0.04, 0), (SHUT[1] + 0.04, 0.7 if rich else 0.4), (FALL[0] + 0.1, 0.9), (STAR - 0.1, 8.0), (STAR + 0.02, 22.0), (STAR + 0.3, 8.0), (FRAMES / FPS, 7.0)])
    nt.links.new(maths('MULTIPLY', maths('MULTIPLY', near, rim), strength.outputs[0]), glow.inputs['Strength'])
    nt.links.new(glow.outputs[0], out.inputs['Volume'])
    o.data.materials.append(mat)


linear = lambda h: tuple((lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
# The four, in the order their pages come: odd and even, one and two, great and small, cause and effect (skills.ts).
MARKS = [linear(h) for h in ('#86efac', '#5eead4', '#fbbf24', '#fb7185')]
