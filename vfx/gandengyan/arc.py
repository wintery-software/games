"""Lightning let loose on the table: arcs leap out of a point and crawl over the baize, each forked, another every few hundredths of a
second, burning their way into it (the burns glow after them, and cool); sparks fly off where they strike.

1 unit is 100 mm on the table, its middle at 0. Filmed as a curse is (curse.py): two layers, by the lamp and by its own light. The
bolt that goes from one place to another is bolt.py's, of the same arcs.
"""
import math, os

try:
    import numpy as np
except ImportError:
    np = None

from ice import Nodes, mesh_of, moved

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (640, 704)
AIM = (0, 0, 0.3)
FAR = 26.0
SPAN = 3.4
UP, GO, FRAMES = 12, 66, 112
LAYERS = (('under', 'under', 1.0), ('under cover', 'under', 'a'), ('under glow', 'under fire', 4.0),
          ('over', 'over', 1.0), ('over cover', 'over', 'a'), ('over glow', 'over fire', 4.0))
ACROSS = 3
FPS = 60


def jagged(rng, a, b, jag, steps=6, flat=1.0):
    """The way of an arc from a to b: halved again and again, each middle thrown off its place, the less the shorter."""
    p = np.array([a, b], float)
    for _ in range(steps):
        l = np.linalg.norm(p[1:] - p[:-1], axis=1, keepdims=True)
        mid = (p[1:] + p[:-1]) / 2 + rng.normal(0, 1, (len(p) - 1, 3)) * l * jag * np.array([1, 1, flat])
        out = np.empty((2 * len(p) - 1, 3))
        out[::2], out[1::2] = p, mid
        p = out
    return p


def forked(rng, p, wide, jag, forks, long, flat=1.0, floor=None):
    """An arc, and what forks off it: (its way, how wide at each corner, how bright)."""
    out = [(p, np.full(len(p), wide), 1.0)]
    whole = np.linalg.norm(p[-1] - p[0])
    for _ in range(forks):
        i = rng.integers(len(p) // 10, len(p) * 8 // 10)
        way = p[min(len(p) - 1, i + 6)] - p[i]
        way = way / (np.linalg.norm(way) + 1e-9)
        a = rng.choice((-1, 1)) * rng.uniform(0.4, 1.1)
        c, s = math.cos(a), math.sin(a)
        way = np.array([way[0] * c - way[1] * s, way[0] * s + way[1] * c, way[2] * 0.4 + rng.normal(0, 0.25) * flat])
        end = p[i] + way * whole * long * rng.uniform(0.5, 1.3)
        if floor is not None:
            end[2] = max(floor, end[2])
        q = jagged(rng, p[i], end, jag * 1.2, 5, flat)
        out.append((q, wide * 0.6 * np.linspace(1, 0.15, len(q)), 0.5))
        if rng.random() < 0.6:
            j = rng.integers(4, len(q) - 6)
            end2 = q[j] + (q[min(len(q) - 1, j + 8)] - q[j]) * rng.uniform(1.5, 3.0) + rng.normal(0, 0.05, 3) * whole
            if floor is not None:
                end2[2] = max(floor, end2[2])
            r = jagged(rng, q[j], end2, jag * 1.3, 4, flat)
            out.append((r, wide * 0.35 * np.linspace(1, 0.1, len(r)), 0.3))
    return out


class Wires:
    """Many arcs as one mesh: each a thin tube, with when it is there, and for how long."""

    def __init__(self):
        self.v, self.f, self.a = [], [], {k: [] for k in ('born', 'life', 'power', 'along')}
        self.n = 0

    def add(self, p, wide, born, life, power, sides=5):
        wide = np.broadcast_to(wide, (len(p),))
        way = np.gradient(p, axis=0)
        way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-9
        side = np.cross(way, np.array([0.13, 0.2, 0.97]))
        side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        up = np.cross(way, side)
        t = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        ring = p[:, None] + (side[:, None] * np.cos(t)[None, :, None] + up[:, None] * np.sin(t)[None, :, None]) * wide[:, None, None]
        m = len(p)
        i, j = np.meshgrid(np.arange(m - 1), np.arange(sides), indexing='ij')
        k = (j + 1) % sides
        self.f.append(np.stack([i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j], -1).reshape(-1, 4) + self.n)
        self.v.append(ring.reshape(-1, 3))
        for name, x in (('born', born), ('life', life), ('power', power)):
            self.a[name].append(np.full(m * sides, x))
        self.a['along'].append(np.repeat(np.linspace(0, 1, m), sides))
        self.n += m * sides

    def made(self, bpy, name):
        o = mesh_of(bpy, name, np.concatenate(self.v), np.concatenate(self.f), True, **{k: np.concatenate(v) for k, v in self.a.items()})

        def how(n, time, pos):
            age = n.maths('SUBTRACT', time, n.attr('born'))
            # (There before and after the picture's own moment as the shutter sees it: no arc half drawn.)
            return pos, n.maths('ADD', n.maths('LESS_THAN', age, -0.002), n.maths('GREATER_THAN', age, n.attr('life')))
        moved(bpy, o, how)
        return o


def glowing(n, time, sharp):
    """How bright an arc is now: at once, then dying away; and flickering as it does."""
    age = n.maths('SUBTRACT', time, n.new('ShaderNodeAttribute', attribute_name='born').outputs['Fac'])
    t = n.maths('DIVIDE', age, n.new('ShaderNodeAttribute', attribute_name='life').outputs['Fac'], clamp=True)
    return n.maths('MULTIPLY', n.new('ShaderNodeAttribute', attribute_name='power').outputs['Fac'], n.maths('POWER', n.maths('SUBTRACT', 1.0, t), sharp))


def seconds(n, last):
    v = n.new('ShaderNodeValue')
    for f in (0, last):
        v.outputs[0].default_value = f / FPS
        v.outputs[0].keyframe_insert('default_value', frame=f)
    a = n.t.animation_data.action
    for c in a.layers[0].strips[0].channelbags[0].fcurves if hasattr(a, 'layers') and a.layers else a.fcurves:
        for k in c.keyframe_points:
            k.interpolation = 'LINEAR'
    return v.outputs[0]


def strikes(rng):
    """When each of them is, and how strong all of it is then."""
    t, out = 0.0, []
    while t < (GO + 8) / FPS:
        much = min(1, 0.35 + t / (UP / FPS)) * (1 if t < GO / FPS else 0.5)
        out.append((t, much))
        t += rng.uniform(0.016, 0.05)
    return out


def build(bpy, work):
    rng = np.random.default_rng(21)
    over, under, sparks = Wires(), Wires(), []
    turn = 0.0
    for t, much in strikes(rng):
        for _ in range(rng.integers(1, 4)):
            # Each out another way than the last.
            turn += 2.4 + rng.normal(0, 0.5)
            far = rng.uniform(0.45, 1.35) * much
            end = np.array([far * math.cos(turn), far * math.sin(turn), 0.012])
            high = rng.uniform(0.1, 0.5) * far if rng.random() < 0.55 else 0.03
            start = np.array([rng.normal(0, 0.06), rng.normal(0, 0.06), rng.uniform(0.02, 0.2)])
            mid = (start + end) / 2 + np.array([0, 0, high])
            p = np.concatenate([jagged(rng, start, mid, 0.17, 5), jagged(rng, mid, end, 0.17, 5)[1:]])
            p[:, 2] = np.maximum(p[:, 2], 0.012)
            life = rng.uniform(0.05, 0.12)
            for q, w, k in forked(rng, p, 0.0085, 0.17, rng.integers(2, 6), 0.35, 0.8, 0.012):
                over.add(q, w, t, life, k * much)
            # What it leaves in the baize where it came down, and the way it crept on there.
            for _ in range(2):
                a = turn + rng.normal(0, 0.9)
                crept = jagged(rng, end, end + np.array([math.cos(a), math.sin(a), 0]) * rng.uniform(0.15, 0.5), 0.2, 5, 0)
                for q, w, k in forked(rng, crept, 0.011, 0.2, 5, 0.5, 0):
                    q[:, 2] = 0.002
                    under.add(q, w, t, rng.uniform(0.35, 0.8), k * much, 4)
            for _ in range(rng.integers(3, 9)):
                sparks.append((t, end, turn))
    over.made(bpy, 'arcs')
    under.made(bpy, 'burns')

    verts, faces, given, starts, thrown = [], [], [], [], []
    ball = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)])
    for t, at, a in sparks:
        n = len(verts)
        verts += list(ball * rng.uniform(0.6, 1.3, (6, 3)) * rng.uniform(0.004, 0.009))
        faces += [[n + x, n + y, n + z] for x, y, z in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        b, v = a + rng.normal(0, 1.2), rng.uniform(0.6, 3.6)
        given.append((t, rng.uniform(0.18, 0.55)))
        starts.append(at)
        thrown.append((math.cos(b) * v, math.sin(b) * v, rng.uniform(0.8, 3.6)))
    g, p, w = (np.repeat(np.array(x), 6, 0) for x in (given, starts, thrown))
    bits = mesh_of(bpy, 'sparks', np.array(verts), faces, False, born=g[:, 0], life=g[:, 1], start=p, thrown=w)

    def how(n, time, pos):
        age = n.maths('SUBTRACT', time, n.attr('born'))
        t = n.maths('DIVIDE', age, n.attr('life'))
        gone = n.maths('ADD', n.maths('LESS_THAN', t, 0.0), n.maths('GREATER_THAN', t, 1.0))
        own = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(pos, own.inputs[0]), n.put(n.maths('SUBTRACT', 1.0, n.maths('POWER', n.maths('MAXIMUM', t, 0.0), 2.0)), own.inputs['Scale'])
        go = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.attr('thrown', 'FLOAT_VECTOR'), go.inputs[0]), n.put(n.maths('MULTIPLY', age, n.maths('SUBTRACT', 1.0, n.maths('MULTIPLY', age, 0.5))), go.inputs['Scale'])
        fall = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', age, age), -5.5), fall.inputs[2])
        at = n.vec('ADD', n.vec('ADD', n.attr('start', 'FLOAT_VECTOR'), go.outputs[0]), fall.outputs[0])
        return n.vec('ADD', own.outputs[0], n.vec('MAXIMUM', at, (-9, -9, 0.01))), gone
    moved(bpy, bits, how)


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    from mathutils import Vector
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    s.cycles.max_bounces, s.cycles.transparent_max_bounces = 3, 32
    arcs, burns, bits = (bpy.data.objects[k] for k in ('arcs', 'burns', 'sparks'))
    arcs.hide_render = bits.hide_render = is_under
    burns.hide_render = not is_under

    def new(name, o):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes.clear()
        o.data.materials.clear()
        o.data.materials.append(mat)
        n = Nodes(mat.node_tree, 'shader')
        return n, n.new('ShaderNodeOutputMaterial')
    for name, o, k, sharp in (('arcs', arcs, 34.0, 1.6), ('burns', burns, 3.4, 2.2)):
        n, out = new(name, o)
        time = seconds(n, FRAMES)
        if is_fire:
            e = n.new('ShaderNodeEmission')
            n.put(n.maths('MULTIPLY', glowing(n, time, sharp), k), e.inputs[1])
            n.t.links.new(e.outputs[0], out.inputs[0])
        elif o is burns:
            # (The char it leaves, gone with its glow.)
            body, clear, mix = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
            body.inputs[0].default_value = (0.012, 0.011, 0.011, 1)
            n.put(n.ramp(glowing(n, time, 0.8), 0.0, 0.35), mix.inputs[0])
            n.t.links.new(clear.outputs[0], mix.inputs[1]), n.t.links.new(body.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])
        else:
            # (An arc hides nothing.)
            n.t.links.new(n.new('ShaderNodeBsdfTransparent').outputs[0], out.inputs[0])
    n, out = new('sparks', bits)
    e = n.new('ShaderNodeEmission')
    e.inputs[1].default_value = 16.0 if is_fire else 0.0
    n.t.links.new(e.outputs[0], out.inputs[0])
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.9, 0.95, 1, 1), 0.0 if is_fire else 0.3
    if not is_fire:
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = 1.6, 2600, (1.0, 0.95, 0.88)
        o = bpy.data.objects.new('lamp', l)
        o.location = (-3.5, 5.0, 6.5)
        o.rotation_euler = (Vector((0, 0, 0)) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
