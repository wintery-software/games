"""A ward: panes of light close over whom it shields, one after another from the baize up, six-sided, set edge to edge in a dome. What
strikes it sends a ring of light through it from where it struck; then it lets go, pane by pane, each flying off and going out.

1 unit is 100 mm on the table, the dome's middle at 0. Filmed as a curse is (curse.py).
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
# Whole by, struck then; let go from; and all.
UP, GO, FRAMES = 26, 52, 104
LAYERS, ACROSS = CAST, 3
R = 1.0
# Not a half ball: lower, as it is seen from over it.
HIGH = 0.78


def panes():
    """A ball's sides, nearly all six-sided: the middles of an icosahedron's triangles cut up, joined round its corners."""
    g = (1 + 5 ** 0.5) / 2
    v = [np.array(x, float) / math.sqrt(1 + g * g) for x in ((-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1))]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    seen = {}

    def corner(p):
        p = p / np.linalg.norm(p)
        k = tuple(np.round(p, 5))
        if k not in seen:
            seen[k] = len(seen)
        return seen[k]
    tri, N = [], 4
    for a, b, c in f:
        at = lambda i, j: corner(v[a] * (N - i - j) + v[b] * i + v[c] * j)
        for i in range(N):
            for j in range(N - i):
                tri.append((at(i, j), at(i + 1, j), at(i, j + 1)))
                if i + j < N - 1:
                    tri.append((at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)))
    pts = np.array(list(seen))
    mid = np.array([pts[list(t)].mean(0) for t in tri])
    mid /= np.linalg.norm(mid, axis=1, keepdims=True)
    out = []
    for i, p in enumerate(pts):
        own = mid[[k for k, t in enumerate(tri) if i in t]]
        # (Round it in turn.)
        side = np.cross(p, (0.3, 0.5, 0.81))
        side /= np.linalg.norm(side)
        up = np.cross(p, side)
        out.append((p, own[np.argsort(np.arctan2(own @ up, own @ side))]))
    return out


def build(bpy, work):
    rng = np.random.default_rng(9)
    tilt = np.array([[1, 0, 0], [0, math.cos(0.35), -math.sin(0.35)], [0, math.sin(0.35), math.cos(0.35)]])
    parts = {'panes': ([], [], []), 'rims': ([], [], [])}
    given = {k: [] for k in parts}

    def add(name, verts, faces, *how):
        v, f, _ = parts[name]
        n = sum(len(x) for x in v)
        v.append(np.array(verts))
        f += [[n + i for i in face] for face in faces]
        given[name].append((len(verts), how))
    for mid, ring in panes():
        mid, ring = tilt @ mid, ring @ tilt.T
        if mid[2] < 0.02:
            continue
        place = np.array([R, R, R * HIGH])
        c, ring = mid * place, ring * place
        born = (1 - mid[2]) * -1 + 1
        # (The lowest first, and round it as it goes up.)
        born = 2 + 15 * mid[2] + 3 * rng.random()
        free = rng.uniform(0, 10) + 6 * (1 - mid[2])
        way = mid * np.array([1, 1, 0.7]) * rng.uniform(0.35, 1.0) + rng.normal(0, 0.12, 3)
        turn = rng.normal(0, 2.6)
        how = (*c, *way, born, free, turn, mid[2])
        inner, outer = c + (ring - c) * 0.935, c + (ring - c) * 0.965
        n = len(ring)
        add('panes', np.concatenate([inner * 1.0, inner * 0.985]), [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)], *how)
        add('rims', np.concatenate([outer * 1.004, inner * 1.004, outer * 0.982, inner * 0.982]), [f for i in range(n) for j in [(i + 1) % n] for f in ([i, j, j + n, i + n], [i + 2 * n, i + 3 * n, j + 3 * n, j + 2 * n], [i, i + 2 * n, j + 2 * n, j], [i + n, j + n, j + 3 * n, i + 3 * n])], *how)

    def how(n, time, pos):
        f = n.maths('MULTIPLY', time, 60)
        mid = n.attr('mid', 'FLOAT_VECTOR')
        come = n.ramp(n.maths('SUBTRACT', f, n.attr('born')), 0.0, 9.0)
        gone = n.maths('MAXIMUM', n.maths('SUBTRACT', n.maths('SUBTRACT', f, GO), n.attr('free')), 0.0)
        go = n.maths('DIVIDE', gone, 60)
        big = n.maths('MULTIPLY', come, n.ramp(gone, 34.0, 8.0))
        own = n.new('ShaderNodeVectorRotate', rotation_type='AXIS_ANGLE')
        n.put(n.vec('SUBTRACT', pos, mid), own.inputs['Vector']), n.put(n.vec('NORMALIZE', n.vec('CROSS_PRODUCT', mid, (0.3, 0.2, 1.0))), own.inputs['Axis'])
        # (Each swings shut, as a leaf.)
        n.put(n.maths('ADD', n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, come), 1.5), n.maths('MULTIPLY', go, n.attr('turn'))), own.inputs['Angle'])
        small = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(own.outputs[0], small.inputs[0]), n.put(big, small.inputs['Scale'])
        far = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.attr('way', 'FLOAT_VECTOR'), far.inputs[0]), n.put(n.maths('MULTIPLY', go, n.maths('SUBTRACT', 2.6, n.maths('MULTIPLY', go, 1.4))), far.inputs['Scale'])
        return n.vec('ADD', n.vec('ADD', small.outputs[0], mid), far.outputs[0]), n.maths('LESS_THAN', big, 0.01)
    for name, (v, f, _) in parts.items():
        k = np.concatenate([np.repeat(np.array([h], float), m, 0) for m, h in given[name]])
        o = mesh_of(bpy, name, np.concatenate(v), f, False, mid=k[:, :3], way=k[:, 3:6], born=k[:, 6], free=k[:, 7], turn=k[:, 8], up=k[:, 9])
        moved(bpy, o, how, False)

    # Motes of it, as it goes.
    verts, faces, at, way, when = [], [], [], [], []
    ball = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)])
    for i in range(420):
        n = len(verts)
        p = rng.normal(0, 1, 3)
        p[2] = abs(p[2])
        p /= np.linalg.norm(p)
        verts += list(ball * rng.uniform(0.003, 0.009))
        faces += [[n + x, n + y, n + z] for x, y, z in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        at.append(p * np.array([R, R, R * HIGH]))
        way.append(p * rng.uniform(0.2, 1.1) + rng.normal(0, 0.15, 3) + np.array([0, 0, 0.25]))
        # (Some as it is struck, off its top; the rest as it lets go.)
        when.append((UP + rng.uniform(0, 2) if i < 150 and p[2] > 0.5 else GO + rng.uniform(0, 14), rng.uniform(14, 36)))
    r = lambda x: np.repeat(np.array(x), 6, 0)
    motes = mesh_of(bpy, 'motes', np.array(verts), faces, False, at=r(at), way=r(way), born=r(when)[:, 0], life=r(when)[:, 1])

    def drift(n, time, pos):
        age = n.maths('SUBTRACT', n.maths('MULTIPLY', time, 60), n.attr('born'))
        t = n.maths('DIVIDE', age, n.attr('life'))
        own, far = n.new('ShaderNodeVectorMath', operation='SCALE'), n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(pos, own.inputs[0]), n.put(n.maths('MULTIPLY', n.maths('GREATER_THAN', t, 0.0), n.maths('MAXIMUM', n.maths('SUBTRACT', 1.0, n.maths('MAXIMUM', t, 0.0)), 0.0)), own.inputs['Scale'])
        n.put(n.attr('way', 'FLOAT_VECTOR'), far.inputs[0]), n.put(n.maths('SUBTRACT', 1.0, n.maths('POWER', n.maths('SUBTRACT', 1.0, n.maths('MINIMUM', n.maths('MAXIMUM', t, 0.0), 1.0)), 2.0)), far.inputs['Scale'])
        return n.vec('ADD', n.vec('ADD', own.outputs[0], n.attr('at', 'FLOAT_VECTOR')), far.outputs[0]), n.maths('ADD', n.maths('LESS_THAN', t, 0.0), n.maths('GREATER_THAN', t, 1.0))
    moved(bpy, motes, drift, False)

    bpy.ops.mesh.primitive_plane_add(size=3.2, location=(0, 0, 0.001))
    bpy.context.object.name = 'ring'


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.transparent_max_bounces = 6, 24
    sheet, rims, motes, ring = (bpy.data.objects[k] for k in ('panes', 'rims', 'motes', 'ring'))
    for o in (sheet, rims, motes):
        o.hide_render = is_under
    ring.hide_render = not is_under

    def struck(n, f):
        """The ring of light going down it from where it was struck."""
        down = n.maths('SUBTRACT', 1.0, told(n, 'up'))
        since = n.maths('DIVIDE', n.maths('SUBTRACT', f, UP), 15.0)
        near = n.maths('ABSOLUTE', n.maths('SUBTRACT', down, since))
        flash = n.maths('MULTIPLY', n.ramp(near, 0.22, 0.0), n.maths('GREATER_THAN', since, 0.0))
        all_ = n.maths('MULTIPLY', n.ramp(f, UP + 22, UP), n.maths('GREATER_THAN', since, 0.0))
        return n.maths('ADD', flash, n.maths('MULTIPLY', all_, 0.22))

    def coming(n, f):
        """Bright as each pane shuts."""
        return n.ramp(n.maths('SUBTRACT', f, told(n, 'born')), 14.0, 5.0)
    n, out = material(bpy, 'panes', sheet)
    f = picture(n, FRAMES)
    if is_fire:
        face = n.new('ShaderNodeLayerWeight')
        face.inputs[0].default_value = 0.35
        much = n.maths('ADD', 0.035, n.maths('MULTIPLY', n.maths('POWER', face.outputs['Facing'], 2.0), 0.34))
        much = n.maths('ADD', much, n.maths('ADD', n.maths('MULTIPLY', struck(n, f), 0.42), n.maths('MULTIPLY', coming(n, f), 0.22)))
        # (Not the same all over: as glass that light is caught in.)
        cloud = n.new('ShaderNodeTexNoise')
        n.put(n.new('ShaderNodeNewGeometry').outputs['Position'], cloud.inputs['Vector'])
        cloud.inputs['Scale'].default_value, cloud.inputs['Detail'].default_value = 5.0, 5.0
        shone(n, out, n.maths('MULTIPLY', much, n.maths('ADD', 0.4, n.maths('MULTIPLY', cloud.outputs[0], 1.2))))
    else:
        glass, none, mix = n.new('ShaderNodeBsdfGlossy'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
        glass.inputs['Roughness'].default_value = 0.3
        face = n.new('ShaderNodeFresnel')
        face.inputs[0].default_value = 1.35
        n.put(n.maths('ADD', 0.02, n.maths('MULTIPLY', face.outputs[0], 0.8)), mix.inputs[0])
        n.t.links.new(none.outputs[0], mix.inputs[1]), n.t.links.new(glass.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])
    n, out = material(bpy, 'rims', rims)
    f = picture(n, FRAMES)
    if is_fire:
        shone(n, out, n.maths('ADD', 0.28, n.maths('ADD', n.maths('MULTIPLY', struck(n, f), 1.7), n.maths('MULTIPLY', coming(n, f), 0.9))))
    else:
        clear(n, out)
    n, out = material(bpy, 'motes', motes)
    shone(n, out, 9.0 if is_fire else 0.0)

    # Where it stands on the baize: a ring, and its light on the cloth about it.
    n, out = material(bpy, 'ring', ring)
    f = picture(n, FRAMES)
    if is_fire:
        r = n.vec('LENGTH', n.new('ShaderNodeNewGeometry').outputs['Position'])
        on = n.maths('MULTIPLY', n.ramp(f, 0, 10), n.ramp(f, GO + 26, GO + 4))
        line = n.maths('MULTIPLY', n.ramp(n.maths('ABSOLUTE', n.maths('SUBTRACT', r, R * 0.99)), 0.014, 0.003), 1.4)
        wave = n.maths('MULTIPLY', n.maths('SUBTRACT', f, UP + 12), 0.05)
        out_ = n.maths('MULTIPLY', n.ramp(n.maths('ABSOLUTE', n.maths('SUBTRACT', n.maths('SUBTRACT', r, R), wave)), 0.07, 0.0), n.maths('MULTIPLY', n.ramp(wave, 0.5, 0.0), n.maths('GREATER_THAN', wave, 0.0)))
        shone(n, out, n.maths('ADD', n.maths('MULTIPLY', line, on), n.maths('MULTIPLY', out_, 1.2)))
    else:
        clear(n, out)
    lit(bpy, is_fire, 3000, 0.5)
