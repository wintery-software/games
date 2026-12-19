"""Rime (冰霜): frost that shoots along the baize from who casts it to whom it is for, ice standing up in its wake, and melts again behind.

It is made of what ice.py is. 1 unit is a quarter of the way: it starts about x -2 and gets to x 2 at RUN. The camera is straight over it.
"""
import math, os, random

try:
    import numpy as np
except ImportError:
    np = None

import ice
from ice import ACROSS, FAR, FPS, LAYERS, VIEWS, Nodes, cells, mesh_of, moved, picture, rough

TILE = (1280, 400)
SPAN = 4.8
LOW, TOP = -SPAN * TILE[1] / TILE[0] / 2, SPAN * TILE[1] / TILE[0] / 2
AIM = (0, 0, 0)
RUN = 0.6
# How long any of it stands (s).
STAY = 0.7
FRAMES = 132
RES = 0.0062


def middle(x):
    """Its way: a little from side to side."""
    return 0.10 * np.sin(x * 2.1 + 0.6) * np.clip((2 - np.abs(x)) / 0.8, 0, 1)


def reached(x, y):
    return RUN * np.clip((x + 2.1) / 4.1, 0, 1.1) ** 0.85 + 0.45 * np.abs(y - middle(x)) + 0.07 * (rough(x * 6 + 20, y * 6 + 20, 43, 3) - 0.5)


def build(bpy, work):
    rng = np.random.default_rng(31)
    x, y = np.meshgrid(np.arange(-2.38, 2.38, RES), np.arange(LOW + 0.02, TOP - 0.02, RES))
    small = np.stack([rng.uniform(-2.4, 2.4, 900), rng.uniform(-0.8, 0.8, 900)], 1)
    il, gl = cells(x + 0.04 * (rough(x * 6 + 9, y * 6 + 9, 60) - 0.5), y + 0.04 * (rough(x * 6 + 9, y * 6 + 9, 70) - 0.5), small)
    edge = np.random.default_rng(8).uniform(-0.07, 0.07, len(small))
    # A band with a burst where it starts, ragged, wide here and narrow there.
    wide = 0.075 + 0.13 * rough(x[0] * 2.2 + 5, np.zeros_like(x[0]) + 3, 11, 2) * np.clip((x[0] + 2.0) / 0.3, 0, 1)
    wide = wide - 0.3 * (np.clip((x[0] - 1.55) / 0.7, 0, 1) ** 2 + (x[0] < -2))
    d = np.maximum(wide[None] - np.abs(y - middle(x)), 0.25 - np.hypot(x + 2.0, y))
    d = d + edge[il] + 0.06 * (rough(x * 10 + 30, y * 10 + 30, 80) - 0.5)
    tilt = np.random.default_rng(6).normal(0, 0.35, (len(small), 2))
    high = 0.055 * (1 - np.exp(-np.clip(d, 0, 9) / 0.04)) + tilt[il, 0] * (x - small[il, 0]) + tilt[il, 1] * (y - small[il, 1]) - 0.006 * np.exp(-gl / 0.007)
    high = np.where(d > 0, np.maximum(high, 0.01), 0)
    ny, nx = x.shape
    index = np.arange(nx * ny).reshape(ny, nx)
    quad = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4)
    quad = quad[(d > 0).ravel()[quad].all(1)]
    names, back = np.unique(quad.ravel(), return_inverse=True)
    back = back.reshape(-1, 4)
    n = len(names)
    face = np.stack([x.ravel()[names], y.ravel()[names], high.ravel()[names]], 1)
    edges = np.concatenate([back[:, [i, (i + 1) % 4]] for i in range(4)])
    _, first, count = np.unique(edges.min(1) * n + edges.max(1), return_index=True, return_counts=True)
    rim = edges[first[count == 1]]
    verts = np.concatenate([face, face * (1, 1, 0)])
    faces = np.concatenate([back, back[:, ::-1] + n, np.stack([rim[:, 1], rim[:, 0], rim[:, 0] + n, rim[:, 1] + n], 1)])
    at = np.concatenate([names, names])
    born = reached(x, y).ravel()[at]
    sheet = mesh_of(bpy, 'ice', verts, faces, True, born=born, thin=d.ravel()[at], left=born + STAY)

    def stand(tau):
        def how(n, time, pos):
            """Up out of its root, and down into it again as it melts."""
            age = n.maths('SUBTRACT', time, n.attr('born'))
            g = n.maths('MULTIPLY', n.ramp(age, 0.0, tau), n.ramp(age, STAY + 0.55, STAY - 0.05))
            r = n.attr('root', 'FLOAT_VECTOR')
            arm = n.new('ShaderNodeVectorMath', operation='SCALE')
            n.put(n.vec('SUBTRACT', pos, r), arm.inputs[0]), n.put(g, arm.inputs['Scale'])
            return n.vec('ADD', r, arm.outputs[0]), n.maths('COMPARE', g, 0.0, 0.004)
        return how

    def flat(n, time, pos):
        age = n.maths('SUBTRACT', time, n.attr('born'))
        g = n.maths('MULTIPLY', n.ramp(age, 0.0, 0.22), n.ramp(age, STAY + 0.55, STAY - 0.05))
        split, join = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeCombineXYZ')
        n.put(pos, split.inputs[0])
        n.put(split.outputs[0], join.inputs[0]), n.put(split.outputs[1], join.inputs[1]), n.put(n.maths('MULTIPLY', split.outputs[2], g), join.inputs[2])
        return join.outputs[0], n.maths('COMPARE', g, 0.0, 0.004)
    moved(bpy, sheet, flat)

    # What stands up out of it: thrown forward, the way it goes, and to either side.
    cv, cf, root, cb = [], [], [], []

    def crystal(px, py, a, lean, long, wide):
        out = np.array([math.cos(a) * math.sin(lean), math.sin(a) * math.sin(lean), math.cos(lean)])
        one = np.cross(out, [0.3, 0.2, 0.9])
        one /= np.linalg.norm(one)
        two, foot, n, turn = np.cross(out, one), np.array([px, py, 0.01]), len(cv), rng.uniform()
        sides = [wide * rng.uniform(0.7, 1.2) for _ in range(6)]
        for up, k in ((-0.02, 0.9), (rng.uniform(0.6, 0.8), 1.0)):
            for i in range(6):
                q = (i + turn) / 6 * 2 * math.pi
                cv.append(foot + out * long * up + (one * math.cos(q) + two * math.sin(q)) * sides[i] * k)
        cv.append(foot + out * long)
        cf.append([n + 5 - i for i in range(6)])
        for i in range(6):
            j = (i + 1) % 6
            cf.append([n + i, n + j, n + 6 + j, n + 6 + i]), cf.append([n + 6 + i, n + 6 + j, n + 12])
        root.extend([foot] * 13), cb.extend([float(reached(np.array([px]), np.array([py]))[0]) + rng.uniform(0, 0.06)] * 13)
    s = -2.05
    while s < 2.08:
        side = rng.choice((-1, 1))
        lump = rng.random() ** 1.8
        for _ in range(int(2 + 5 * lump)):
            px, py = s + rng.normal(0, 0.03), float(middle(np.array(s))) + side * rng.uniform(0.01, 0.12)
            long = (0.09 + 0.27 * lump) * rng.uniform(0.5, 1.1)
            crystal(px, py, side * rng.uniform(0.25, 1.35), rng.uniform(0.6, 1.25), long, long * rng.uniform(0.08, 0.15) + 0.004)
        s += rng.uniform(0.02, 0.075)
    for i in range(34):
        a, long = i / 34 * 2 * math.pi + rng.normal(0, 0.1), rng.uniform(0.1, 0.34)
        crystal(-2.0 + 0.1 * math.cos(a), 0.1 * math.sin(a), a, rng.uniform(0.7, 1.3), long, long * rng.uniform(0.08, 0.14) + 0.004)
    stems = mesh_of(bpy, 'crystals', np.array(cv), cf, False, root=np.array(root), born=np.array(cb))
    moved(bpy, stems, stand(0.2))

    # Grains of it thrown off as it comes.
    gv, gf, given = [], [], []
    for _ in range(620):
        px = rng.uniform(-2.1, 2.1)
        py = float(middle(np.array(px))) + rng.normal(0, 0.05)
        n, size = len(gv), 0.003 + 0.010 * rng.random() ** 3
        for v in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            gv.append(np.array([px, py, 0.06]) + np.array(v) * size * rng.uniform(0.6, 1.5))
        gf += [[n + a, n + b, n + c] for a, b, c in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        given.append((px, py, 0.06, float(reached(np.array([px]), np.array([py]))[0]), rng.uniform(0.1, 1.5), rng.normal(0, 0.75), rng.uniform(0.2, 1), rng.uniform(0.35, 0.95)))
    g = np.repeat(np.array(given), 6, 0)
    grains = mesh_of(bpy, 'grains', np.array(gv), gf, False, root=g[:, :3], born=g[:, 3], speed=g[:, 4:7], life=g[:, 7])

    def fly(n, time, pos):
        age = n.maths('SUBTRACT', time, n.attr('born'))
        # (Held back by the air: fast, then hardly at all.)
        far = n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, n.maths('EXPONENT', n.maths('MULTIPLY', age, -4.5))), 0.32)
        size = n.ramp(n.maths('DIVIDE', age, n.attr('life')), 1.0, 0.1)
        r = n.attr('root', 'FLOAT_VECTOR')
        arm, go = (n.new('ShaderNodeVectorMath', operation='SCALE') for _ in range(2))
        n.put(n.vec('SUBTRACT', pos, r), arm.inputs[0]), n.put(size, arm.inputs['Scale'])
        n.put(n.attr('speed', 'FLOAT_VECTOR'), go.inputs[0]), n.put(far, go.inputs['Scale'])
        return n.vec('ADD', n.vec('ADD', r, go.outputs[0]), arm.outputs[0]), n.maths('MAXIMUM', n.maths('LESS_THAN', age, 0.0), n.maths('LESS_THAN', size, 0.01))
    moved(bpy, grains, fly)

    # Frost over it, white at its edge.
    w, h = 1920, 600
    px, py = np.meshgrid((np.arange(w) + 0.5) / w * SPAN - SPAN / 2, TOP - (np.arange(h) + 0.5) / h * (TOP - LOW))
    cloud = np.clip(0.95 - 4.5 * np.abs(py - middle(px)), 0, 1) * 0.5 + 0.9 * rough(px * 9 + 40, py * 9 + 40, 37, 4) ** 1.5
    picture(bpy, work, 'ice-frost', np.stack([np.zeros_like(cloud), np.full_like(cloud, 9), np.clip(cloud, 0, 1), rough(px * 40 + 99, py * 40 + 99, 39, 2) ** 4], -1))
    picture(bpy, work, 'ice-cracks', np.stack([np.zeros((8, 8))] + [np.full((8, 8), 9.0)] * 3, -1))
    for im in ('ice-frost', 'ice-cracks'):
        bpy.data.images[im].use_fake_user = True


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    ice.SPAN, ice.LOW, ice.TOP = SPAN, LOW, TOP
    ice.dress(bpy, film, of)
