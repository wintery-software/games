"""The rule of the table breaks: what lies flat over a play, clear as glass, is struck in its middle; cracks run out through it,
light in them; its pieces lift, turn a little, and hang there with the light coming up between; then they are thrown off, and go out.

1 unit is 100 mm on the table, the play's middle at 0. Filmed as a curse is (curse.py): under the cards, the cracks in the cloth and
their light; over them, the pieces.
"""
import math

try:
    import numpy as np
except ImportError:
    np = None

from ice import mesh_of, moved
from scene import CAST, cleared, clear, lit, material, picture, shone, told

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (640, 704)
AIM = (0, 0, 0.4)
FAR = 26.0
SPAN = 3.4
UP, GO, FRAMES = 34, 84, 124
LAYERS, ACROSS = CAST, 3
WIDE, TALL, CELLS = 1.06, 0.92, 74


def cells():
    """The pieces, as outlines: each what is nearest to its own seed, the smaller the nearer the middle."""
    rng = np.random.default_rng(7)
    seeds = []
    while len(seeds) < CELLS:
        r, a = rng.random() ** 0.85, rng.uniform(0, 2 * math.pi)
        p = np.array([WIDE * r * math.cos(a), TALL * r * math.sin(a)])
        if all(np.hypot(*(p - q)) > 0.05 + 0.15 * r for q in seeds[-300:]):
            seeds.append(p)
        elif rng.random() < 0.002:
            seeds.append(p)
    seeds = np.array(seeds)
    # (Its own edge: not round, broken off here and there.)
    edge = [np.array([WIDE * k * math.cos(a), TALL * k * math.sin(a)]) for a, k in ((2 * math.pi * i / 22, rng.uniform(0.9, 1.06)) for i in range(22))]
    out = []
    for i, p in enumerate(seeds):
        poly = edge
        for j in np.argsort(((seeds - p) ** 2).sum(1))[1:26]:
            m, d = (p + seeds[j]) / 2, seeds[j] - p
            new = []
            for a, b in zip(poly, poly[1:] + poly[:1]):
                da, db = (a - m) @ d, (b - m) @ d
                if da <= 0:
                    new.append(a)
                if da * db < 0:
                    new.append(a + (b - a) * da / (da - db))
            poly = new
            if len(poly) < 3:
                break
        if len(poly) >= 3:
            out.append(np.array(poly))
    return out


def build(bpy, work):
    rng = np.random.default_rng(3)
    verts, faces, rows, edges = [], [], [], []
    lv, lf, lr = [], [], []
    for poly in cells():
        c = poly.mean(0)
        r = math.hypot(c[0] / WIDE, c[1] / TALL)
        area = abs(np.sum(poly[:, 0] * np.roll(poly[:, 1], -1) - np.roll(poly[:, 0], -1) * poly[:, 1])) / 2
        small = c + (poly - c) * 0.965
        n, k, thick = sum(len(v) for v in verts), len(poly), 0.026
        bevel = c + (poly - c) * 0.90
        verts.append(np.concatenate([np.c_[bevel, np.full(k, thick)], np.c_[small, np.full(k, thick * 0.6)], np.c_[small, np.zeros(k)]]))
        faces += [tuple(n + i for i in range(k)), tuple(n + 2 * k + i for i in reversed(range(k)))]
        for i in range(k):
            j = (i + 1) % k
            faces += [(n + i, n + k + i, n + k + j, n + j), (n + k + i, n + 2 * k + i, n + 2 * k + j, n + k + j)]
        born = 3 + 15 * r + rng.uniform(0, 3)
        high = (0.16 + 0.55 * rng.random() ** 1.5) * (1.15 - 0.55 * r)
        out = c / (np.linalg.norm(c) + 0.08)
        axis = rng.normal(0, 1, 3) * (1, 1, 0.25)
        axis /= np.linalg.norm(axis)
        own = (c[0], c[1], 0.02, out[0], out[1], rng.uniform(0.4, 1.2), born, high, rng.uniform(0.14, 0.5) * (0.6 + 0.4 * rng.random()) * (1 if rng.random() < 0.5 else -1), rng.uniform(0, 6.283), rng.uniform(0.7, 1.7), rng.uniform(0, 8), *axis)
        rows.append(np.repeat(np.array([own]), 3 * k, 0))
        # Its lit edge: a strip round it, standing a hair proud.
        m = sum(len(v) for v in lv)
        o = c + (poly - c) * 0.972
        i_ = c + (poly - c) * (0.972 - min(0.09, 0.011 / math.sqrt(area)))
        lv.append(np.concatenate([np.c_[o, np.full(k, thick * 0.62)], np.c_[i_, np.full(k, thick * 1.02)]]))
        lf += [(m + i, m + (i + 1) % k, m + k + (i + 1) % k, m + k + i) for i in range(k)]
        lr.append(np.repeat(np.array([own]), 2 * k, 0))

    def made(name, verts, faces, rows):
        g = np.concatenate(rows)
        o = mesh_of(bpy, name, np.concatenate(verts), faces, False, mid=g[:, :3], way=g[:, 3:6], born=g[:, 6], high=g[:, 7], turn=g[:, 8], phase=g[:, 9], fast=g[:, 10], free=g[:, 11], axis=g[:, 12:15])

        def how(n, time, pos):
            f = n.maths('MULTIPLY', time, 60)
            mid = n.attr('mid', 'FLOAT_VECTOR')
            there = n.ramp(f, 0.0, 5.0)
            rise = n.ramp(n.maths('SUBTRACT', f, n.attr('born')), 0.0, 26.0)
            gone = n.maths('MAXIMUM', n.maths('SUBTRACT', n.maths('SUBTRACT', f, GO), n.attr('free')), 0.0)
            go = n.maths('DIVIDE', gone, 60)
            big = n.maths('MULTIPLY', there, n.ramp(gone, 32.0, 6.0))
            swing = n.maths('SINE', n.maths('ADD', n.attr('phase'), n.maths('MULTIPLY', time, 2.6)))
            spin = n.new('ShaderNodeVectorRotate', rotation_type='AXIS_ANGLE')
            n.put(n.vec('SUBTRACT', pos, mid), spin.inputs['Vector']), n.put(n.attr('axis', 'FLOAT_VECTOR'), spin.inputs['Axis'])
            n.put(n.maths('MULTIPLY', n.attr('turn'), n.maths('ADD', n.maths('MULTIPLY', rise, n.maths('ADD', 1.0, n.maths('MULTIPLY', swing, 0.35))), n.maths('MULTIPLY', go, 9.0))), spin.inputs['Angle'])
            own = n.new('ShaderNodeVectorMath', operation='SCALE')
            n.put(spin.outputs[0], own.inputs[0]), n.put(big, own.inputs['Scale'])
            far = n.new('ShaderNodeVectorMath', operation='SCALE')
            # (Apart a little as they lift; thrown off at the last.)
            n.put(n.attr('way', 'FLOAT_VECTOR'), far.inputs[0])
            n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', go, n.attr('fast')), n.maths('SUBTRACT', 3.0, n.maths('MULTIPLY', go, 2.0))), far.inputs['Scale'])
            apart = n.new('ShaderNodeVectorMath', operation='SCALE')
            n.put(n.vec('MULTIPLY', n.attr('way', 'FLOAT_VECTOR'), (1, 1, 0)), apart.inputs[0]), n.put(n.maths('MULTIPLY', rise, 0.085), apart.inputs['Scale'])
            up = n.new('ShaderNodeCombineXYZ')
            n.put(n.maths('ADD', 0.05, n.maths('MULTIPLY', rise, n.maths('ADD', n.attr('high'), n.maths('MULTIPLY', swing, 0.016)))), up.inputs[2])
            return n.vec('ADD', n.vec('ADD', n.vec('ADD', own.outputs[0], mid), up.outputs[0]), n.vec('ADD', far.outputs[0], apart.outputs[0])), n.maths('LESS_THAN', big, 0.01)
        moved(bpy, o, how, False)
    made('pieces', verts, faces, rows)
    made('edges', lv, lf, lr)

    # Splinters and dust of it, from the middle out as it is struck, and off all of it as it goes.
    v, fc, g = [], [], []
    for i in range(380):
        n = len(v)
        size = rng.uniform(0.004, 0.015) * (0.6 + rng.random())
        v += [p * size for p in (np.array([1, 0, 0]), np.array([-0.5, 0.6, 0]), np.array([-0.5, -0.6, 0]), np.array([0, 0, 1.6]))]
        fc += [(n, n + 1, n + 3), (n + 1, n + 2, n + 3), (n + 2, n, n + 3), (n, n + 2, n + 1)]
        a = rng.uniform(0, 2 * math.pi)
        is_first = i < 150
        r = rng.uniform(0.0, 0.25) if is_first else math.sqrt(rng.random()) * 0.95
        at = np.array([WIDE * r * math.cos(a), TALL * r * math.sin(a), 0.07 if is_first else rng.uniform(0.1, 0.6)])
        go = np.array([math.cos(a), math.sin(a), rng.uniform(0.3, 1.5)]) * rng.uniform(0.3, 1.2)
        axis = rng.normal(0, 1, 3)
        g.append(np.repeat(np.array([[*at, *go, 2 + rng.uniform(0, 3) if is_first else GO + rng.uniform(0, 9), rng.uniform(18, 44), rng.uniform(-9, 9), *(axis / np.linalg.norm(axis))]]), 4, 0))
    g = np.concatenate(g)
    o = mesh_of(bpy, 'splinters', np.array(v), fc, False, at=g[:, :3], way=g[:, 3:6], born=g[:, 6], life=g[:, 7], turn=g[:, 8], axis=g[:, 9:12])

    def fly(n, time, pos):
        age = n.maths('SUBTRACT', n.maths('MULTIPLY', time, 60), n.attr('born'))
        t = n.maths('DIVIDE', age, n.attr('life'))
        spin = n.new('ShaderNodeVectorRotate', rotation_type='AXIS_ANGLE')
        n.put(pos, spin.inputs['Vector']), n.put(n.attr('axis', 'FLOAT_VECTOR'), spin.inputs['Axis']), n.put(n.maths('MULTIPLY', n.attr('turn'), n.maths('DIVIDE', age, 60)), spin.inputs['Angle'])
        own, far = n.new('ShaderNodeVectorMath', operation='SCALE'), n.new('ShaderNodeVectorMath', operation='SCALE')
        in_ = n.maths('MINIMUM', n.maths('MAXIMUM', t, 0.0), 1.0)
        n.put(spin.outputs[0], own.inputs[0]), n.put(n.maths('MULTIPLY', n.maths('GREATER_THAN', t, 0.0), n.maths('SUBTRACT', 1.0, n.maths('POWER', in_, 2.0))), own.inputs['Scale'])
        n.put(n.attr('way', 'FLOAT_VECTOR'), far.inputs[0]), n.put(n.maths('SUBTRACT', 1.0, n.maths('POWER', n.maths('SUBTRACT', 1.0, in_), 2.2)), far.inputs['Scale'])
        return n.vec('ADD', n.vec('ADD', own.outputs[0], n.attr('at', 'FLOAT_VECTOR')), far.outputs[0]), n.maths('ADD', n.maths('LESS_THAN', t, 0.0), n.maths('GREATER_THAN', t, 1.0))
    moved(bpy, o, fly, False)
    bpy.ops.mesh.primitive_plane_add(size=3.2, location=(0, 0, 0.001))
    bpy.context.object.name = 'cracks'


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.transparent_max_bounces = 6, 24
    pieces, edges, bits, cracks = (bpy.data.objects[k] for k in ('pieces', 'edges', 'splinters', 'cracks'))
    for o in (pieces, edges, bits):
        o.hide_render = is_under
    cracks.hide_render = not is_under

    def coming(n, f):
        """Alight as the crack round it runs, then less."""
        since = n.maths('SUBTRACT', f, told(n, 'born'))
        return n.maths('MULTIPLY', n.ramp(since, -3.0, 2.0), n.maths('ADD', 0.45, n.maths('MULTIPLY', n.ramp(since, 24.0, 0.0), 1.6)))
    n, out = material(bpy, 'pieces', pieces)
    f = picture(n, FRAMES)
    face = n.new('ShaderNodeLayerWeight')
    face.inputs[0].default_value = 0.4
    if is_fire:
        cloud = n.new('ShaderNodeTexNoise')
        n.put(n.new('ShaderNodeNewGeometry').outputs['Position'], cloud.inputs['Vector'])
        cloud.inputs['Scale'].default_value, cloud.inputs['Detail'].default_value = 4.0, 5.0
        shone(n, out, n.maths('MULTIPLY', n.maths('ADD', 0.03, n.maths('MULTIPLY', n.maths('POWER', face.outputs['Facing'], 2.0), 0.4)), n.maths('MULTIPLY', coming(n, f), n.maths('ADD', 0.3, n.maths('MULTIPLY', cloud.outputs[0], 1.5)))))
    else:
        glass, none, mix = n.new('ShaderNodeBsdfGlossy'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
        none.inputs[0].default_value = (0.86, 0.9, 0.92, 1)
        glass.inputs['Roughness'].default_value = 0.14
        fresnel = n.new('ShaderNodeFresnel')
        fresnel.inputs[0].default_value = 1.5
        n.put(n.maths('MULTIPLY', n.ramp(n.maths('SUBTRACT', f, told(n, 'born')), -2.0, 8.0), n.maths('ADD', 0.05, n.maths('MULTIPLY', fresnel.outputs[0], 1.1))), mix.inputs[0])
        n.t.links.new(none.outputs[0], mix.inputs[1]), n.t.links.new(glass.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])
    n, out = material(bpy, 'edges', edges)
    f = picture(n, FRAMES)
    if is_fire:
        shone(n, out, n.maths('MULTIPLY', coming(n, f), 1.7))
    else:
        clear(n, out)
    n, out = material(bpy, 'splinters', bits)
    if is_fire:
        shone(n, out, 3.5)
    else:
        glass = n.new('ShaderNodeBsdfGlossy')
        n.t.links.new(glass.outputs[0], out.inputs[0])

    # In the cloth: cracks from the middle out, the light in them coming and going.
    n, out = material(bpy, 'cracks', cracks)
    f = picture(n, FRAMES)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    if is_fire:
        r = n.vec('LENGTH', at)
        bent = n.new('ShaderNodeTexNoise')
        n.put(at, bent.inputs['Vector'])
        bent.inputs['Scale'].default_value, bent.inputs['Detail'].default_value = 5.0, 5.0
        off = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', bent.outputs['Color'], (0.5, 0.5, 0.5)), off.inputs[0])
        off.inputs['Scale'].default_value = 0.16
        v = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
        n.put(n.vec('ADD', at, off.outputs[0]), v.inputs['Vector'])
        v.inputs['Scale'].default_value = 3.1
        reach = n.maths('MULTIPLY', n.maths('POWER', n.ramp(f, 0, 24), 0.7), 1.5)
        left = n.maths('SUBTRACT', n.maths('SUBTRACT', reach, r), n.maths('MULTIPLY', n.ramp(f, GO - 2, FRAMES - 8), 1.6))
        thick = n.maths('MULTIPLY', n.ramp(left, 0.0, 0.9), 0.034)
        line = n.maths('MULTIPLY', n.ramp(v.outputs[0], n.maths('ADD', thick, 0.0005), 0.0), n.ramp(left, 0.0, 0.08))
        glow = n.maths('MULTIPLY', n.maths('POWER', n.ramp(v.outputs[0], 0.13, 0.0), 2.0), n.maths('MULTIPLY', n.ramp(left, 0.0, 0.5), 0.16))
        pulse = n.maths('ADD', 1.0, n.maths('MULTIPLY', n.maths('SINE', n.maths('SUBTRACT', n.maths('MULTIPLY', f, 0.17), n.maths('MULTIPLY', r, 6.0))), 0.3))
        shone(n, out, n.maths('MULTIPLY', n.maths('ADD', n.maths('MULTIPLY', line, 2.6), glow), n.maths('MULTIPLY', pulse, n.maths('ADD', 1.0, n.maths('MULTIPLY', n.ramp(f, 16, 2), 1.5)))))
    else:
        clear(n, out)
    lit(bpy, is_fire, 2600, 0.4)
