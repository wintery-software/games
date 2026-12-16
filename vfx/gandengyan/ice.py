"""Ice (冰霜新星, and whatever else has a player miss a turn): it grows over a whole hand and shuts every card in, stays, and as the turn
missed goes by it cracks, breaks and falls away.

1 unit is a card's height in the hand. The hand lies in x and y, its foot at y 0, its middle at x 0, the camera straight over it (z).
It was made for a hand as wide as there is; of a narrower one the game takes the two ends and lets the one go over into the other
in the middle (ice.ts): so the ice comes in from the long sides everywhere at once, and it is alike all along.

Frost runs first, in ferns, from the edges in; the ice thickens behind it; crystals stand up out of its edge. Then, the film's second
part: cracks run through it in three goes, and it falls to pieces, each piece with its own turn, thinning as it melts.

Besides the light it gives back and how much it hides, the film holds how far aside it has one see what is behind it ('bend').
"""
import math, os, random

try:
    import numpy as np
except ImportError:
    np = None

HERE = os.path.dirname(os.path.abspath(__file__))
VIEWS = {'front': 90.0}
TILE = (1440, 632)
SPAN = 4.4
# What the picture takes in, up and down: more below, where the pieces fall.
LOW, TOP = 1.3 - SPAN * TILE[1] / TILE[0], 1.3
AIM = (0, (LOW + TOP) / 2, 0)
FAR = 14.0
FPS = 60
# Grown (s); then, from there on: the cracks' three goes, and the break.
GROWN = 1.6
GOES = (0.04, 0.3, 0.52)
BREAK = 0.66
FRAMES = 204
LAYERS = (('light', 'light', 1.6), ('cover', 'cover', 1.0), ('across', 'bend', 'r'), ('up', 'bend', 'g'))
ACROSS = 2
# The hand's half width; how far the ice goes past it; how thick it is.
HALF, OVER, THICK = 1.98, 0.075, 0.09
# From one corner of its net to the next.
RES = 0.0068
CELLS = 125

smooth = lambda t: (lambda x: x * x * (3 - 2 * x))(np.clip(t, 0, 1))


def noise(x, y, seed):
    """From 0 to 1, smooth, about 1 across."""
    rng = np.random.default_rng(seed)
    table = rng.random((64, 64))
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    at = lambda a, b: table[a % 64, b % 64]
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v


def rough(x, y, seed, octaves=4):
    return sum(noise(x * 2 ** k, y * 2 ** k, seed + k) * 0.5 ** k for k in range(octaves)) / sum(0.5 ** k for k in range(octaves))


def cells(x, y, seeds):
    """The nearest of `seeds` to each point, and how much nearer it is than the next."""
    flat = np.stack([x.ravel(), y.ravel()], 1)
    near, gap = np.empty(len(flat), int), np.empty(len(flat))
    for a in range(0, len(flat), 60000):
        d = np.sqrt(((flat[a:a + 60000, None] - seeds[None]) ** 2).sum(2))
        two = np.argpartition(d, 1, axis=1)[:, :2]
        d2 = np.take_along_axis(d, two, 1)
        first = np.argmin(d2, 1)
        rows = np.arange(len(d))
        near[a:a + 60000] = two[rows, first]
        gap[a:a + 60000] = np.abs(d2[:, 0] - d2[:, 1])
    return near.reshape(x.shape), gap.reshape(x.shape)


def inside(x, y):
    """How far in from the ice's edge (of a plain one, its corners round)."""
    r = 0.1
    qx, qy = np.abs(x) - (HALF + OVER - r), np.abs(y - 0.5) - (0.5 + OVER - r)
    return r - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)


def reached(x, y):
    """When the ice comes to each place (s): from the edges in, sooner here and later there."""
    # (Where the two sides meet is no straight line.)
    bent = y + 0.55 * (rough(x * 2.3 + 4, y * 0.8, 47, 3) - 0.5) * np.clip(inside(x, y) / 0.3, 0, 1)
    return 0.06 + 0.3 * rough(x * 1.7 + 9, y * 1.2, 41, 2) + np.clip(inside(x, bent), 0, 1) / 0.78 + 0.16 * (rough(x * 7, y * 7, 43, 3) - 0.5)


def shards():
    rng = np.random.default_rng(12)
    # (Smaller where it was struck.)
    struck = np.array([[-1.45, 0.62], [-0.2, 0.3], [1.1, 0.7]])
    out = []
    while len(out) < CELLS:
        p = rng.uniform((-HALF - 0.1, -0.12), (HALF + 0.1, 1.12))
        d = np.sqrt(((struck - p) ** 2).sum(1)).min()
        least = 0.075 + 0.14 * min(1, d / 0.7)
        if all(math.hypot(*(p - q)) > least for q in out[-400:]):
            out.append(p)
    return np.array(out), struck


def ferns(w, h):
    """The frost, as a picture of the whole: how much there is, and when it comes."""
    much, born = np.zeros((h, w), np.float32), np.full((h, w), 9.0, np.float32)
    px = w / SPAN
    rnd = random.Random(4)
    points = []

    def run(x, y, a, length, t, wide, strong, depth):
        turn = rnd.uniform(-0.5, 0.5)
        n = max(2, int(length * px / 0.6))
        speed = 1.15 * (0.8 if depth else 1)
        step = length / n
        next_at = rnd.uniform(0.03, 0.06)
        for i in range(n):
            u = i / n
            x += math.cos(a) * step
            y += math.sin(a) * step
            a += turn * step + rnd.gauss(0, 0.012)
            points.append((x, y, t + u * length / speed, wide * (1 - 0.75 * u), strong * (1 - 0.5 * u)))
            if depth < 3 and u * length > next_at and u < 0.93:
                next_at += rnd.uniform(0.018, 0.034) * (1.2 if depth == 0 else 0.9)
                for side in (-1, 1):
                    if rnd.random() < 0.9:
                        run(x, y, a + side * rnd.uniform(0.8, 1.1), length * rnd.uniform(0.2, 0.36) * (1 - u * 0.7), t + u * length / speed, wide * 0.6, strong * 0.8, depth + 1 if depth else 1 + (rnd.random() < 0.35))
    # From all along the long sides, and the short ones.
    x = -HALF
    while x < HALF:
        for y, a in ((-0.05, math.pi / 2), (1.05, -math.pi / 2)):
            at = float(reached(np.array(x), np.array(y)))
            run(x + rnd.uniform(-0.03, 0.03), y, a + rnd.uniform(-0.55, 0.55), rnd.uniform(0.18, 0.62), at * 0.8, 1.5, rnd.uniform(0.45, 0.9), 0)
        x += rnd.uniform(0.07, 0.13)
    for y in np.arange(0.02, 1, 0.11):
        for x, a in ((-HALF - 0.05, 0), (HALF + 0.05, math.pi)):
            run(x, y, a + rnd.uniform(-0.5, 0.5), rnd.uniform(0.2, 0.5), 0.1, 1.5, rnd.uniform(0.5, 0.9), 0)
    p = np.array(points)
    print('ferns', len(p))
    cx, cy = (p[:, 0] + SPAN / 2) * px, (TOP - p[:, 1]) * px
    for dx in range(-2, 3):
        for dy in range(-2, 3):
            ix, iy = np.round(cx).astype(int) + dx, np.round(cy).astype(int) + dy
            ok = (ix >= 0) & (ix < w) & (iy >= 0) & (iy < h)
            near = np.exp(-((ix - cx) ** 2 + (iy - cy) ** 2) / (0.5 + p[:, 3] ** 2 * 0.5)) * p[:, 4]
            np.maximum.at(much, (iy[ok], ix[ok]), near[ok].astype(np.float32))
            real = ok & (near > 0.04)
            np.minimum.at(born, (iy[real], ix[real]), p[real, 2].astype(np.float32))
    return much, born


def picture(bpy, work, name, a):
    """`a` (rows from the top, 4 channels of any size) as a picture kept in the file."""
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(a[::-1].astype(np.float32).ravel())
    im.filepath_raw, im.file_format = os.path.join(work, name + '.exr'), 'OPEN_EXR'
    im.save()
    bpy.data.images.remove(im)
    im = bpy.data.images.load(os.path.join(work, name + '.exr'))
    im.name = name
    im.colorspace_settings.name = 'Non-Color'
    return im


class Nodes:
    """A net of nodes, written as sums."""

    def __init__(self, tree, kind):
        self.t, self.k = tree, kind

    def new(self, what, **sets):
        n = self.t.nodes.new(what)
        for k, v in sets.items():
            setattr(n, k, v)
        return n

    def put(self, v, to):
        if hasattr(v, 'is_output'):
            self.t.links.new(v, to)
        else:
            to.default_value = v

    def maths(self, op, *v, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, x in enumerate(v):
            self.put(x, n.inputs[i])
        return n.outputs[0]

    def vec(self, op, *v):
        n = self.new('ShaderNodeVectorMath', operation=op)
        spots = [i for i in n.inputs if i.enabled]
        for x, to in zip(v, spots):
            self.put(x, to)
        return next(o for o in n.outputs if o.enabled)

    def ramp(self, v, none, full, kind='SMOOTHSTEP'):
        n = self.new('ShaderNodeMapRange', interpolation_type=kind)
        for name, x in (('Value', v), ('From Min', none), ('From Max', full)):
            self.put(x, n.inputs[name])
        return n.outputs[0]

    def attr(self, name, kind='FLOAT'):
        n = self.new('GeometryNodeInputNamedAttribute', data_type=kind)
        n.inputs['Name'].default_value = name
        return next(o for o in n.outputs if o.enabled and o.name == 'Attribute')


def mesh_of(bpy, name, verts, faces, smooth_shaded, **attrs):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist(), [], faces.tolist() if hasattr(faces, 'tolist') else faces)
    for k, v in attrs.items():
        v = np.asarray(v, np.float32)
        a = me.attributes.new(k, 'FLOAT_VECTOR' if v.ndim == 2 else 'FLOAT', 'POINT')
        a.data.foreach_set('vector' if v.ndim == 2 else 'value', v.ravel())
    me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), smooth_shaded))
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def moved(bpy, o, how, is_cut=True):
    """A modifier on `o`: `how` gives each corner's place, and which are not there, by the time (s). Not `is_cut`: those are still there, but
    of no size (`how` sees to it): where corners come and go, a picture that is blurred by how things move takes one for another."""
    g = bpy.data.node_groups.new(o.name, 'GeometryNodeTree')
    g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    n = Nodes(g, 'geo')
    a, b = n.new('NodeGroupInput'), n.new('NodeGroupOutput')
    time = n.new('GeometryNodeInputSceneTime').outputs['Seconds']
    pos = n.new('GeometryNodeInputPosition').outputs[0]
    place, gone = how(n, time, pos)
    cut = n.new('GeometryNodeDeleteGeometry', domain='POINT')
    put = n.new('GeometryNodeSetPosition')
    if is_cut:
        g.links.new(a.outputs[0], cut.inputs['Geometry'])
        g.links.new(gone, cut.inputs['Selection'])
        g.links.new(cut.outputs[0], put.inputs['Geometry'])
    else:
        g.links.new(a.outputs[0], put.inputs['Geometry'])
    g.links.new(place, put.inputs['Position'])
    g.links.new(put.outputs[0], b.inputs[0])
    o.modifiers.new('moved', 'NODES').node_group = g


def build(bpy, work):
    rng = np.random.default_rng(3)
    xs = np.arange(-HALF - 0.17, HALF + 0.17, RES)
    ys = np.arange(-0.16, 1.16, RES)
    x, y = np.meshgrid(xs, ys)
    # Its shape: hewn in plates, large ones and small, each a little aslant; ragged at the edge.
    big = np.stack([rng.uniform(-2.3, 2.3, 260), rng.uniform(-0.2, 1.2, 260)], 1)
    small = np.stack([rng.uniform(-2.3, 2.3, 1500), rng.uniform(-0.2, 1.2, 1500)], 1)
    wx, wy = x + 0.05 * (rough(x * 5, y * 5, 60) - 0.5), y + 0.05 * (rough(x * 5, y * 5, 70) - 0.5)
    (ib, gb), (il, gl) = cells(wx, wy, big), cells(wx, wy, small)
    tilt = lambda i, seeds, k, seed: (lambda g: g[i, 0] * (x - seeds[i, 0]) + g[i, 1] * (y - seeds[i, 1]))(np.random.default_rng(seed).normal(0, k, (len(seeds), 2)))
    edge = np.random.default_rng(8).uniform(-0.045, 0.06, len(small))
    d = inside(x, y) + edge[il] + 0.03 * (rough(x * 14, y * 14, 80) - 0.5)
    rim = np.exp(-np.clip(d, 0, 9) / 0.12)
    high = THICK * (1 - np.exp(-np.clip(d, 0, 9) / 0.035)) * (0.72 + 0.5 * rough(x * 2.6, y * 2.6, 50, 3))
    high += tilt(ib, big, 0.16, 5) + (0.25 + 0.9 * rim) * tilt(il, small, 0.3, 6)
    high -= 0.006 * np.exp(-gb / 0.008) + 0.007 * rim * np.exp(-gl / 0.007)
    high += 0.010 * (rough(x * 9, y * 9, 90, 3) - 0.5)
    high = np.where(d > 0, np.maximum(high, 0.012), 0)
    born = reached(x, y) + 0.1
    ny, nx = x.shape
    print('net', nx, ny)
    there = d > 0
    # A body: its face, its flat back, and walls where it ends.
    index = np.arange(nx * ny).reshape(ny, nx)
    quad = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4)
    quad = quad[there.ravel()[quad].all(1)]

    def body(quad, part):
        """The corners of the parts' faces (a corner of two parts, twice, moved onto the line between them), and the faces, round each part."""
        key = quad * 1000 + part[:, None]
        names, back = np.unique(key.ravel(), return_inverse=True)
        back = back.reshape(-1, 4)
        v, k = names // 1000, names % 1000
        n = len(names)
        face = np.stack([x.ravel()[v], y.ravel()[v], high.ravel()[v]], 1)
        if part.any():
            parts_at = np.unique(v, return_counts=True)
            shared = np.isin(v, parts_at[0][parts_at[1] > 1])
            p = face[shared, :2]
            for _ in range(3):
                dist = np.sqrt(((p[:, None] - seeds[None]) ** 2).sum(2))
                two = np.argsort(dist, 1)[:, :2]
                a, b = seeds[two[:, 0]], seeds[two[:, 1]]
                way = b - a
                long = np.linalg.norm(way, axis=1)
                p = p + way / long[:, None] * ((np.take_along_axis(dist, two[:, 1:], 1) ** 2 - np.take_along_axis(dist, two[:, :1], 1) ** 2)[:, 0] / (2 * long))[:, None]
            face[shared, :2] = p
        under = face * (1, 1, 0)
        edges = np.concatenate([back[:, [i, (i + 1) % 4]] for i in range(4)])
        lo, hi = edges.min(1), edges.max(1)
        _, first, count = np.unique(lo * n + hi, return_index=True, return_counts=True)
        rimmed = edges[first[count == 1]]
        walls = np.stack([rimmed[:, 1], rimmed[:, 0], rimmed[:, 0] + n, rimmed[:, 1] + n], 1)
        return np.concatenate([face, under]), np.concatenate([back, back[:, ::-1] + n, walls]), np.concatenate([v, v]), np.concatenate([k, k])
    verts, faces, at, _ = body(quad, np.zeros(len(quad), int))
    whole = mesh_of(bpy, 'ice', verts, faces, True, born=born.ravel()[at], thin=d.ravel()[at], left=np.full(len(at), 99))

    def grow(n, time, pos):
        g = n.ramp(n.maths('SUBTRACT', time, n.attr('born')), 0.0, 0.5)
        split = n.new('ShaderNodeSeparateXYZ')
        n.put(pos, split.inputs[0])
        join = n.new('ShaderNodeCombineXYZ')
        n.put(split.outputs[0], join.inputs[0]), n.put(split.outputs[1], join.inputs[1])
        # (Never thinner than what reflects.)
        n.put(n.maths('MULTIPLY', split.outputs[2], g), join.inputs[2])
        return join.outputs[0], n.maths('COMPARE', g, 0.0, 0.002)
    moved(bpy, whole, grow)

    # The pieces.
    seeds, struck = shards()
    piece, gap = cells(x, y, seeds)
    middle = quad[:, 0]
    verts, faces, at, part = body(quad, piece.ravel()[middle])
    count = len(seeds)
    r2 = np.random.default_rng(21)
    hit = np.sqrt(((seeds[:, None] - struck[None]) ** 2).sum(2))
    away = seeds - struck[hit.argmin(1)]
    away /= np.maximum(0.12, np.linalg.norm(away, axis=1))[:, None]
    goes = BREAK + 0.02 + 0.26 * np.clip(hit.min(1) / 0.9, 0, 1) + r2.uniform(0, 0.09, count) + 0.12 * np.clip(seeds[:, 1], 0, 1)
    speed = np.concatenate([away * r2.uniform(0.15, 0.75, (count, 1)) + r2.normal(0, 0.12, (count, 2)) + (0, 0.25), r2.uniform(0.5, 2.2, (count, 1))], 1)
    axis = r2.normal(0, 1, (count, 3)) * (1, 1, 0.5)
    axis /= np.linalg.norm(axis, axis=1)[:, None]
    spin = r2.uniform(1.2, 6.5, count)

    def given(part, **more):
        return dict(middle=np.concatenate([seeds, np.full((count, 1), THICK / 2)], 1)[part], goes=goes[part], speed=speed[part], axis=axis[part], spin=spin[part], **more)
    broken = mesh_of(bpy, 'pieces', verts, faces, True, **given(part, born=np.zeros(len(part)), thin=d.ravel()[at], left=np.full(len(part), 99)))

    def fall(n, time, pos):
        t = n.maths('MAXIMUM', n.maths('SUBTRACT', n.maths('SUBTRACT', time, GROWN), n.attr('goes')), 0.0)
        middle = n.attr('middle', 'FLOAT_VECTOR')
        turn = n.new('ShaderNodeVectorRotate', rotation_type='AXIS_ANGLE')
        n.put(pos, turn.inputs['Vector']), n.put(middle, turn.inputs['Center']), n.put(n.attr('axis', 'FLOAT_VECTOR'), turn.inputs['Axis'])
        n.put(n.maths('MULTIPLY', n.attr('spin'), t), turn.inputs['Angle'])
        # Thinner and smaller as it melts; down, and the nearer to the foot of the picture the less of it.
        go = n.vec('SCALE', n.attr('speed', 'FLOAT_VECTOR'), t)
        drop = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', t, t), -3.6), drop.inputs[1])
        now = n.vec('ADD', n.vec('ADD', middle, go), drop.outputs[0])
        split = n.new('ShaderNodeSeparateXYZ')
        n.put(now, split.inputs[0])
        size = n.maths('MULTIPLY', n.ramp(t, 1.0, 0.12), n.ramp(split.outputs[1], LOW + 0.06, LOW + 0.42))
        arm = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', turn.outputs[0], middle), arm.inputs[0])
        n.put(size, arm.inputs['Scale'])
        early = n.maths('LESS_THAN', time, GROWN + BREAK)
        return n.vec('ADD', now, arm.outputs[0]), n.maths('MAXIMUM', early, n.maths('LESS_THAN', size, 0.01))
    moved(bpy, broken, fall)
    for o, shown in ((whole, (0, GROWN + BREAK)), (broken, (GROWN + BREAK, 99))):
        for f, hidden in ((0, shown[0] > 0), (round(shown[0] * FPS), False), (round(shown[1] * FPS), True)):
            if f < 400:
                o.hide_render = o.hide_viewport = hidden
                o.keyframe_insert('hide_render', frame=f), o.keyframe_insert('hide_viewport', frame=f)

    # Crystals: along the edge, leaning out, in clumps; a few up out of the ice.
    cv, cf, root, cb, cp = [], [], [], [], []

    def crystal(px, py, a, lean, long, wide, when):
        out = np.array([math.cos(a) * math.sin(lean), math.sin(a) * math.sin(lean), math.cos(lean)])
        one = np.cross(out, [0.3, 0.2, 0.9])
        one /= np.linalg.norm(one)
        two = np.cross(out, one)
        foot = np.array([px, py, 0.012])
        n, turn = len(cv), r2.uniform(0, 1)
        sides = [wide * r2.uniform(0.7, 1.2) for _ in range(6)]
        tip = foot + out * long + one * r2.normal(0, wide * 0.35) + two * r2.normal(0, wide * 0.35)
        for up, k in ((-0.02, 0.9), (r2.uniform(0.62, 0.8), 1.0)):
            for i in range(6):
                q = (i + turn) / 6 * 2 * math.pi
                cv.append(foot + out * long * up + (one * math.cos(q) + two * math.sin(q)) * sides[i] * k)
        cv.append(tip)
        cf.append([n + 5 - i for i in range(6)])
        for i in range(6):
            j = (i + 1) % 6
            cf.append([n + i, n + j, n + 6 + j, n + 6 + i])
            cf.append([n + 6 + i, n + 6 + j, n + 12])
        near = int(np.argmin(((seeds - (px, py)) ** 2).sum(1)))
        root.extend([foot] * 13), cb.extend([when] * 13), cp.extend([near] * 13)
    around = 2 * (2 * HALF + 1)
    s = 0.0
    while s < around:
        u = s % around
        if u < 2 * HALF: px, py, a = u - HALF, -OVER * 0.5, -math.pi / 2
        elif u < 2 * HALF + 1: px, py, a = HALF + OVER * 0.5, u - 2 * HALF, 0
        elif u < 4 * HALF + 1: px, py, a = HALF - (u - 2 * HALF - 1), 1 + OVER * 0.5, math.pi / 2
        else: px, py, a = -HALF - OVER * 0.5, u - 4 * HALF - 1, math.pi
        lump = r2.random() ** 2.2
        for _ in range(int(2 + 5 * lump)):
            jx, jy = px + r2.normal(0, 0.028), py + r2.normal(0, 0.018)
            long = (0.06 + 0.17 * lump) * r2.uniform(0.5, 1.15)
            crystal(jx, jy, a + r2.normal(0, 0.55), r2.uniform(0.75, 1.35), long, long * r2.uniform(0.09, 0.17) + 0.004, float(reached(np.array(jx), np.array(jy))) + 0.12 + r2.uniform(0, 0.3))
        s += r2.uniform(0.045, 0.13)
    stems = mesh_of(bpy, 'crystals', np.array(cv), cf, False, root=np.array(root), born=np.array(cb), **given(np.array(cp)))

    def both(n, time, pos):
        g = n.ramp(n.maths('SUBTRACT', time, n.attr('born')), 0.0, 0.42)
        r = n.attr('root', 'FLOAT_VECTOR')
        arm = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', pos, r), arm.inputs[0]), n.put(g, arm.inputs['Scale'])
        place, gone = fall(n, time, n.vec('ADD', r, arm.outputs[0]))
        # (There before the break too.)
        split = n.new('ShaderNodeMath', operation='GREATER_THAN')
        n.put(time, split.inputs[0]), n.put(GROWN + BREAK, split.inputs[1])
        return place, n.maths('MAXIMUM', n.maths('MULTIPLY', gone, split.outputs[0]), n.maths('COMPARE', g, 0.0, 0.004))
    moved(bpy, stems, both)

    # Crumbs off the breaks.
    crumbs, cfaces, cgiven = [], [], []
    edges = np.argwhere((gap < 0.006) & there)
    for j, i in edges[r2.choice(len(edges), 900, replace=False)]:
        n, size = len(crumbs), 0.0035 + 0.011 * r2.random() ** 3
        p = np.array([x[j, i], y[j, i], high[j, i] * 0.7])
        for v in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            crumbs.append(p + np.array(v) * size * r2.uniform(0.6, 1.5))
        cfaces += [[n + a, n + b, n + c] for a, b, c in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        k = piece[j, i]
        cgiven.append((*p, goes[k] + r2.uniform(-0.05, 0.05), *(speed[k] * r2.uniform(0.6, 2.2) + r2.normal(0, 0.45, 3)), *axis[k], spin[k] * 3))
    c = np.repeat(np.array(cgiven), 6, 0)
    bits = mesh_of(bpy, 'crumbs', np.array(crumbs), cfaces, False, middle=c[:, :3], goes=c[:, 3], speed=c[:, 4:7], axis=c[:, 7:10], spin=c[:, 10])

    def bit(n, time, pos):
        place, gone = fall(n, time, pos)
        return place, n.maths('MAXIMUM', gone, n.maths('LESS_THAN', n.maths('SUBTRACT', time, GROWN), n.attr('goes')))
    moved(bpy, bits, bit)

    # What it is like, place by place: frost (how much, since when), then cracks (how much, since when).
    w, h = 2880, 1192
    much, since = ferns(w, h)
    px, py = np.meshgrid((np.arange(w) + 0.5) / w * SPAN - SPAN / 2, TOP - (np.arange(h) + 0.5) / h * (TOP - LOW))
    _, split = cells(px, py, seeds)
    far = np.sqrt(((np.stack([px, py], -1)[:, :, None] - struck[None, None]) ** 2).sum(3))
    way = far.min(2) + 0.25 * (rough(px * 4, py * 4, 33, 3) - 0.5)
    cracked = np.where(way < 0.28, GOES[0] + way * 0.2, np.where(way < 0.62, GOES[1] + (way - 0.28) * 0.2, GOES[2] + (way - 0.62) * 0.12)) + GROWN
    line = np.exp(-(split / 0.0045) ** 2) + 0.28 * np.exp(-split / 0.02) * rough(px * 18, py * 18, 35, 3)
    deep = np.exp(-np.clip(inside(px, py), 0, 9) / 0.075)
    cloud = np.clip(rough(px * 3.1, py * 3.1, 36, 5) - 0.5, 0, 1) * 1.1 + deep * (0.35 + 0.6 * rough(px * 11, py * 11, 37, 4))
    bubbles = np.zeros((h, w), np.float32)
    for _ in range(2600):
        bx, by, br = r2.uniform(0, w - 1), r2.uniform(0, h - 1), 0.7 + 2.6 * r2.random() ** 4
        a, b = int(bx), int(by)
        sy, sx = slice(max(0, b - 5), b + 6), slice(max(0, a - 5), a + 6)
        yy, xx = np.mgrid[sy.start:min(h, sy.stop), sx.start:min(w, sx.stop)]
        q = np.hypot(xx - bx, yy - by)
        bubbles[sy, sx] = np.maximum(bubbles[sy, sx], np.exp(-((q - br) / 0.8) ** 2) * 0.7)
    picture(bpy, work, 'ice-frost', np.stack([much, np.minimum(since, 9), np.clip(cloud, 0, 1), bubbles], -1))
    picture(bpy, work, 'ice-cracks', np.stack([np.clip(line, 0, 1), cracked, np.zeros_like(line), np.ones_like(line)], -1))
    for im in ('ice-frost', 'ice-cracks'):
        bpy.data.images[im].use_fake_user = True


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    """What it is made of and the light, for a pass: 'light', as it looks; 'bend', how far aside one sees through it, across (red) and up (green), 0.5 not at all."""
    s = bpy.context.scene
    from mathutils import Vector
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    s.cycles.max_bounces, s.cycles.transmission_bounces, s.cycles.transparent_max_bounces = 12, 10, 12
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.film_transparent = True
    s.cycles.film_transparent_glass = True
    s.cycles.film_transparent_roughness = 0.4
    s.frame_set(0)
    mats = {}
    for name in ('ice', 'crystals'):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes.clear()
        n = Nodes(mat.node_tree, 'shader')
        out = n.new('ShaderNodeOutputMaterial')
        geo = n.new('ShaderNodeNewGeometry')
        time = n.new('ShaderNodeValue')
        time.outputs[0].driver_add('default_value').driver.expression = f'frame/{FPS}'
        t = time.outputs[0]

        def end(shader):
            # (It thins to nothing where it ends, and where it is only just coming.)
            if name != 'ice':
                return n.t.links.new(shader, out.inputs[0])
            there = n.new('ShaderNodeMixShader')
            born, thin, left = (n.new('ShaderNodeAttribute', attribute_name=k).outputs['Fac'] for k in ('born', 'thin', 'left'))
            here = n.maths('MULTIPLY', n.ramp(n.maths('SUBTRACT', t, born), 0.02, 0.16), n.ramp(thin, 0.0, 0.014))
            n.put(n.maths('MULTIPLY', here, n.ramp(n.maths('SUBTRACT', t, left), 0.5, 0.0)), there.inputs[0])
            n.t.links.new(n.new('ShaderNodeBsdfTransparent').outputs[0], there.inputs[1])
            n.t.links.new(shader, there.inputs[2])
            n.t.links.new(there.outputs[0], out.inputs[0])
        if of == 'bend':
            part = n.new('ShaderNodeSeparateXYZ')
            n.put(geo.outputs['Normal'], part.inputs[0])
            high = n.new('ShaderNodeSeparateXYZ')
            n.put(geo.outputs['Position'], high.inputs[0])
            thick = n.ramp(high.outputs[2], 0.0, THICK * 0.7)
            join = n.new('ShaderNodeCombineXYZ')
            for i in (0, 1):
                n.put(n.maths('ADD', n.maths('MULTIPLY', n.maths('MULTIPLY', part.outputs[i], thick), -0.5), 0.5), join.inputs[i])
            e = n.new('ShaderNodeEmission')
            n.put(join.outputs[0], e.inputs['Color'])
            end(e.outputs[0])
            mats[name] = mat
            continue
        glass = n.new('ShaderNodeBsdfPrincipled')
        glass.inputs['Base Color'].default_value = (0.9, 0.97, 1, 1)
        glass.inputs['IOR'].default_value = 1.31
        glass.inputs['Transmission Weight'].default_value = 1
        white = n.new('ShaderNodeBsdfDiffuse')
        white.inputs['Color'].default_value = (0.72, 0.88, 1.0, 1)
        through = n.new('ShaderNodeBsdfTranslucent')
        through.inputs['Color'].default_value = (0.62, 0.84, 1.0, 1)
        snow = n.new('ShaderNodeMixShader')
        snow.inputs[0].default_value = 0.35
        n.t.links.new(white.outputs[0], snow.inputs[1]), n.t.links.new(through.outputs[0], snow.inputs[2])
        mixed = n.new('ShaderNodeMixShader')
        n.t.links.new(glass.outputs[0], mixed.inputs[1]), n.t.links.new(snow.outputs[0], mixed.inputs[2])
        if name == 'ice':
            # (Where it is now as it was made: a piece keeps its own frost.)
            uv = n.new('ShaderNodeAttribute', attribute_name='at')
            im = [n.new('ShaderNodeTexImage', image=bpy.data.images[k], extension='EXTEND') for k in ('ice-frost', 'ice-cracks')]
            parts = []
            for i in im:
                n.put(uv.outputs['Vector'], i.inputs['Vector'])
                p = n.new('ShaderNodeSeparateColor')
                n.put(i.outputs['Color'], p.inputs[0])
                parts.append(p)
            frost, crack = parts
            ferns_ = n.maths('MULTIPLY', frost.outputs[0], n.ramp(n.maths('SUBTRACT', t, frost.outputs[1]), 0.0, 0.1))
            lines = n.maths('MULTIPLY', crack.outputs[0], n.ramp(n.maths('SUBTRACT', t, crack.outputs[1]), 0.0, 0.03))
            all_ = n.maths('ADD', n.maths('MULTIPLY', ferns_, 0.42), n.maths('ADD', n.maths('MULTIPLY', frost.outputs[2], 0.3), n.maths('ADD', n.maths('MULTIPLY', im[0].outputs['Alpha'], 0.25), n.maths('MULTIPLY', lines, 0.9))))
            # (The pieces' broken sides: whiter.)
            part = n.new('ShaderNodeSeparateXYZ')
            n.put(geo.outputs['True Normal'], part.inputs[0])
            n.put(n.maths('MINIMUM', all_, 0.94), mixed.inputs[0])
            n.put(n.maths('ADD', 0.05, n.maths('MULTIPLY', all_, 0.5)), glass.inputs['Roughness'])
        else:
            mixed.inputs[0].default_value = 0.2
            glass.inputs['Roughness'].default_value = 0.03
        end(mixed.outputs[0])
        mats[name] = mat
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.data.materials.clear()
            o.data.materials.append(mats['ice' if o.name in ('ice', 'pieces') else 'crystals'])
            if o.name in ('ice', 'pieces') and 'at' not in o.data.attributes:
                v = np.empty(len(o.data.vertices) * 3, np.float32)
                o.data.vertices.foreach_get('co', v)
                v = v.reshape(-1, 3)
                a = o.data.attributes.new('at', 'FLOAT_VECTOR', 'POINT')
                a.data.foreach_set('vector', np.stack([(v[:, 0] + SPAN / 2) / SPAN, (v[:, 1] - LOW) / (TOP - LOW), np.zeros(len(v))], 1).astype(np.float32).ravel())

    def lamp(where, to, size, watts, colour):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = where
        o.rotation_euler = (Vector(to) - Vector(where)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    # The light box over the table, as it is to a hand held up to the lens; and cold light from low on either side, along the cracks.
    lamp((0.6, 5.5, 5.0), (0, 0.4, 0), 3.2, 420, (1.0, 0.95, 0.88))
    lamp((-6.5, 1.5, 2.4), (0, 0.5, 0), 1.6, 150, (0.72, 0.87, 1.0))
    lamp((6.5, -2.5, 3.0), (0, 0.5, 0), 1.4, 120, (0.80, 0.90, 1.0))
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.66, 0.92, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.55
