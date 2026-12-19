"""Time turns back: a clock's works come together over the table, part by part, out of its middle: a brass ring with its marks, the
train of wheels, the mainspring, two blued hands. They run backwards, faster and faster, the spring winding itself up; then it all
draws in to its middle, still turning, and is gone.

1 unit is 100 mm on the table, the ring's outer edge 1 unit out. The wheels mesh: each turns as fast as its teeth have it. What is
under it is its shadow on the cloth, and its light on it. Filmed as a curse is (curse.py).
"""
import math

try:
    import numpy as np
except ImportError:
    np = None

from ice import mesh_of
from scene import CAST, cleared, lit, material, picture, shone

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (800, 800)
AIM = (0, 0, 0.2)
FAR = 26.0
SPAN = 2.5
UP, GO, FRAMES = 34, 96, 138
LAYERS, ACROSS = CAST, 3
HIGH = 0.3
# How big a tooth is: a wheel's radius over how many it has.
TOOTH = 0.0095
# Each wheel: its teeth, its arms, where (the way from the one it is driven by, and that one), how high, and of what.
WHEELS = (
    ('great', 44, 6, None, 0.0, 0.0, 'brass'),
    ('second', 26, 5, 'great', 0.62, 0.0, 'brass'),
    ('third', 20, 5, 'second', 2.2, 0.0, 'steel'),
    ('fourth', 30, 6, 'great', 3.75, 0.0, 'brass'),
    ('escape', 15, 3, 'fourth', 5.4, 0.0, 'steel'),
    ('idle', 18, 4, 'great', 5.5, 0.0, 'steel'),
)


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def sprung(t):
    """0 to 1, a little over, and back."""
    if t <= 0:
        return 0.0
    return 1 - math.exp(-5.2 * t) * math.cos(6.5 * t)


def turned():
    """How far the great wheel has turned at each picture (rad): backwards, the faster the further on."""
    out, at = [], 0.0
    for f in range(FRAMES + 2):
        speed = 0.5 + 2.6 * ease((f - UP * 0.6) / (GO - UP * 0.6)) + 5.0 * ease((f - GO + 6) / 34)
        out.append(at)
        at += speed / 60
    return out


def plate(rings, z0, z1):
    """A flat thing this thick: outlines, the first its edge, the others holes joined to it in turn (as many corners each)."""
    verts, faces = [], []
    for ring in rings:
        for z in (z0, z1):
            verts += [(x, y, z) for x, y in ring]
    n = len(rings[0])
    for i in range(n):
        j = (i + 1) % n
        a, b = 0, 2 * n
        faces += [(a + i, a + j, a + n + j, a + n + i), (b + j, b + i, b + n + i, b + n + j), (a + n + i, a + n + j, b + n + j, b + n + i), (a + j, a + i, b + i, b + j)]
    return verts, faces


def joined(parts):
    verts, faces = [], []
    for v, f in parts:
        n = len(verts)
        verts += v
        faces += [tuple(n + i for i in x) for x in f]
    return np.array(verts), faces


def circle(r, n, off=0.0):
    return [(r * math.cos(2 * math.pi * i / n + off), r * math.sin(2 * math.pi * i / n + off)) for i in range(n)]


def wheel(teeth, arms, thick):
    r = teeth * TOOTH
    edge, inner = [], []
    for i in range(teeth):
        for at, out in ((0.0, -0.9), (0.13, -0.72), (0.22, 0.25), (0.33, 0.85), (0.42, 0.85), (0.53, 0.25), (0.62, -0.72), (0.75, -0.9)):
            a = 2 * math.pi * (i + at) / teeth
            edge.append(((r + out * TOOTH) * math.cos(a), (r + out * TOOTH) * math.sin(a)))
            inner.append((r * 0.80 * math.cos(a), r * 0.80 * math.sin(a)))
    parts = [plate([edge, inner], -thick, thick), plate([circle(r * 0.2, 40), circle(r * 0.07, 40)], -thick * 1.5, thick * 1.5)]
    for i in range(arms):
        a = 2 * math.pi * i / arms
        c, s = math.cos(a), math.sin(a)
        wide = lambda k: r * (0.055 - 0.022 * math.sin(math.pi * k))
        k = [0, 0.25, 0.5, 0.75, 1]
        line = [(0.16 + 0.67 * q, wide(q)) for q in k] + [(0.16 + 0.67 * q, -wide(q)) for q in reversed(k)]
        pts = [(x * r * c - y * s, x * r * s + y * c) for x, y in line]
        n = len(pts)
        v = [(x, y, z) for z in (-thick * 0.8, thick * 0.8) for x, y in pts]
        f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i_, (i_ + 1) % n, n + (i_ + 1) % n, n + i_) for i_ in range(n)]
        parts.append((v, f))
    return joined(parts)


def hand(long, wide, thick):
    """A leaf-shaped hand, a ridge along it, its tail the other way; along +y."""
    n = 18
    left = []
    for i in range(n + 1):
        t = i / n
        w = wide * (0.28 + 0.72 * math.sin(math.pi * min(1, t * 1.15)) ** 1.5) * (1 - t) ** 0.35 + 0.0015
        left.append((w, -0.2 * long + 1.2 * long * t))
    verts = [(x, y, 0.0) for x, y in left] + [(0, y, thick) for _, y in left] + [(-x, y, 0.0) for x, y in left]
    m = n + 1
    faces = []
    for i in range(n):
        faces += [(i, i + 1, m + i + 1, m + i), (m + i, m + i + 1, 2 * m + i + 1, 2 * m + i), (2 * m + i, 2 * m + i + 1, i + 1, i)]
    v, f = joined([(verts, faces), plate([circle(wide * 1.7, 40), circle(wide * 0.5, 40)], 0, thick * 1.1)])
    return v, f


def build(bpy, work):
    turn = turned()
    col = bpy.context.scene.collection
    middle = bpy.data.objects.new('middle', None)
    col.objects.link(middle)

    def part(name, verts, faces, bevel=0.0):
        o = mesh_of(bpy, name, np.array(verts, float), faces, False)
        if bevel:
            b = o.modifiers.new('bevel', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit = bevel, 2, 'ANGLE', math.radians(35)
            for p in o.data.polygons:
                p.use_smooth = False
        o.parent = middle
        return o

    def moves(o, how):
        """`how(f)`: where, turned how far about z, how tipped over, how big."""
        for f in range(FRAMES + 1):
            (x, y, z), a, tip, big = how(f)
            o.location, o.rotation_euler, o.scale = (x, y, z), (tip, 0, a), (max(big, 1e-4),) * 3
            for path in ('location', 'rotation_euler', 'scale'):
                o.keyframe_insert(path, frame=f)
        a = o.animation_data.action
        for c in a.layers[0].strips[0].channelbags[0].fcurves if hasattr(a, 'layers') and a.layers else a.fcurves:
            for k in c.keyframe_points:
                k.interpolation = 'LINEAR'

    def came(f, born, long=20):
        """How far it has come out of the middle, and gone back in."""
        return sprung((f - born) / long)

    def left(f, last):
        # (The outer parts first.)
        return 1 - ease((f - GO - last) / 26) if f > GO else 1.0

    # The ring: two, with a channel of light between them.
    for name, out, in_, z in (('ring', 1.0, 0.93, 0.0), ('ring in', 0.80, 0.765, 0.0)):
        o = part(name, *plate([circle(out, 192), circle(in_, 192)], -0.028, 0.028), bevel=0.007)
        moves(o, lambda f, out=out: ((0, 0, 0), -0.25 * turn[f], 0.9 * (1 - min(1, came(f, 0, 26))), came(f, 0 if out == 1 else 4, 24) * left(f, 9)))
    o = part('dial', *plate([circle(0.93, 192), circle(0.80, 192)], -0.016, 0.004))
    moves(o, lambda f: ((0, 0, 0), -0.25 * turn[f], 0.9 * (1 - min(1, came(f, 0, 26))), came(f, 2, 24) * left(f, 9)))
    # Marks on it: sixty cut lines, twelve raised.
    for i in range(60):
        a = 2 * math.pi * i / 60
        is_hour = i % 5 == 0
        l, w, h = (0.095, 0.017, 0.022) if is_hour else (0.045, 0.005, 0.008)
        at = 0.865 if is_hour else 0.9
        v = [(sx * w, at + sy * l / 2, z) for z in (0.0, h) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        fc = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        o = part(f"{'hour' if is_hour else 'minute'} {i}", v, fc, bevel=0.004 if is_hour else 0)
        moves(o, lambda f, i=i, a=a: ((0, 0, 0.004 + 0.5 * (1 - min(1, came(f, 10 + i * 0.22, 14)))), -0.25 * turn[f] - a, 0.9 * (1 - min(1, came(f, 0, 26))), min(1, came(f, 10 + i * 0.22, 14)) * min(1, came(f, 2, 24)) * left(f, 9)))

    # The train of wheels, each where it meshes with the one that drives it.
    known = {}
    for i, (name, teeth, arms, by, way, up, of) in enumerate(WHEELS):
        if by is None:
            x, y, ratio, off = 0.0, 0.0, 1.0, 0.0
        else:
            bx, by_, bt, br, bo = known[by]
            far = (teeth + bt) * TOOTH + 0.001
            x, y = bx + far * math.cos(way), by_ + far * math.sin(way)
            ratio = -br * bt / teeth
            # (A tooth of the one in a gap of the other: theirs are at 0.375 of a pitch.)
            mine, theirs = 2 * math.pi / teeth, 2 * math.pi / bt
            off = way + math.pi - 0.375 * mine + mine / 2 - (((bo + 0.375 * theirs) - way) / theirs) * -mine
        known[name] = (x, y, teeth, ratio, off)
        o = part('wheel ' + name + ' ' + of, *wheel(teeth, arms, 0.016), bevel=0.0035)
        o.location.z = up
        born = 8 + 3 * i
        moves(o, lambda f, x=x, y=y, ratio=ratio, off=off, born=born, up=up: ((x * min(1.15, came(f, born)) * left(f, 4), y * min(1.15, came(f, born)) * left(f, 4), -0.052 + up + 0.25 * (1 - min(1, came(f, born)))), off + ratio * turn[f], 0, came(f, born) * left(f, 4)))
        # Its arbor, and the jewel it turns in.
        j = part('jewel ' + name, *plate([circle(0.030, 32), circle(0.010, 32)], 0.0, 0.028), bevel=0.004)
        moves(j, lambda f, x=x, y=y, born=born, up=up: ((x * min(1.15, came(f, born + 5)) * left(f, 4), y * min(1.15, came(f, born + 5)) * left(f, 4), -0.024 + up), 0, 0, came(f, born + 5) * left(f, 4)))

    # The mainspring, over the great wheel: a ribbon, wound tighter as it runs back.
    n, turns = 420, 7.0
    ts = np.linspace(0, 1, n)

    def coil(tight):
        r = 0.06 + (0.30 - 0.11 * tight) * ts ** (1.0 + 0.5 * tight)
        a = 2 * math.pi * (turns + 2.2 * tight) * ts
        x, y = r * np.cos(a), r * np.sin(a)
        w = 0.0032
        return np.concatenate([np.stack([x * (1 + k * w / r), y * (1 + k * w / r), np.full(n, z)], 1) for z in (0.0, 0.034) for k in (-1, 1)])
    faces = [f for i in range(n - 1) for f in ((i, i + 1, n + i + 1, n + i), (2 * n + i, 3 * n + i, 3 * n + i + 1, 2 * n + i + 1), (i, 2 * n + i, 2 * n + i + 1, i + 1), (n + i, n + i + 1, 3 * n + i + 1, 3 * n + i))]
    spring = part('spring', coil(0.0), faces)
    spring.shape_key_add(name='loose')
    tight = spring.shape_key_add(name='tight')
    tight.data.foreach_set('co', coil(1.0).ravel())
    for f in range(FRAMES + 1):
        tight.value = ease((f - 20) / 80) + 0.02 * math.sin(f * 1.1)
        tight.keyframe_insert('value', frame=f)
    moves(spring, lambda f: ((0, 0, -0.018), 0.4 * turn[f], 0, came(f, 14, 22) * left(f, 3)))

    # The hands, over it all: the long one twelve times round for the other's once.
    for name, long, wide, z, ratio, at, born in (('hour hand', 0.50, 0.036, 0.055, 0.5, 1.05, 20), ('minute hand', 0.74, 0.026, 0.085, 3.0, -0.5, 24)):
        o = part(name, *hand(long, wide, 0.016), bevel=0)
        moves(o, lambda f, z=z, ratio=ratio, at=at, born=born: ((0, 0, z), at + ratio * turn[f], 0, came(f, born, 18) * left(f, 1)))
    o = part('cap', *plate([circle(0.036, 40), circle(0.001, 40)], 0.07, 0.112), bevel=0.008)
    moves(o, lambda f: ((0, 0, 0), 0, 0, came(f, 22, 18) * left(f, 0)))
    # It comes up off the cloth as it opens, hangs there, and swings a little.
    for f in range(FRAMES + 1):
        t = f / 60
        middle.location = (0, 0, HIGH * (0.25 + 0.75 * ease(f / UP)) + 0.012 * math.sin(2.4 * t))
        middle.rotation_euler = (0.05 * math.sin(1.9 * t + 0.6) - 0.02, 0.05 * math.sin(1.5 * t), 0)
        middle.keyframe_insert('location', frame=f), middle.keyframe_insert('rotation_euler', frame=f)

    bpy.ops.mesh.primitive_plane_add(size=3.4, location=(0, 0, 0))
    bpy.context.object.name = 'cloth'


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    from mathutils import Vector
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.glossy_bounces, s.cycles.transparent_max_bounces = 6, 4, 8
    parts = [o for o in bpy.data.objects if o.type == 'MESH' and o.name != 'cloth']
    cloth = bpy.data.objects['cloth']
    cloth.hide_render = not is_under
    cloth.is_shadow_catcher = is_under and not is_fire
    for o in parts:
        o.visible_camera = not is_under

    def metal(name, on, colour, rough, shine=1.0, brushed=0.0):
        n, out = material(bpy, name, *on)
        if is_fire:
            # (Dark but for what its own light does to it.)
            pass
        b = n.new('ShaderNodeBsdfPrincipled')
        b.inputs['Base Color'].default_value, b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = (*colour, 1), shine, rough
        x = n.new('ShaderNodeTexNoise')
        x.inputs['Scale'].default_value, x.inputs['Detail'].default_value = 14, 6
        n.put(n.new('ShaderNodeTexCoord').outputs['Object'], x.inputs['Vector'])
        n.put(n.maths('ADD', rough - 0.03, n.maths('MULTIPLY', x.outputs[0], 0.07)), b.inputs['Roughness'])
        n.t.links.new(b.outputs[0], out.inputs[0])
    of_ = lambda *starts: [o for o in parts if o.name.startswith(starts)]
    metal('brass', of_('ring', 'hour ') + [o for o in parts if o.name.endswith('brass')], (0.83, 0.56, 0.21), 0.26)
    metal('steel', [o for o in parts if o.name.endswith('steel')] + of_('spring', 'cap'), (0.60, 0.61, 0.63), 0.24)
    metal('blued', of_('hour hand', 'minute hand'), (0.05, 0.11, 0.42), 0.2)
    metal('jewel', of_('jewel'), (0.5, 0.01, 0.04), 0.08, 0.0)
    metal('enamel', of_('dial'), (0.016, 0.018, 0.026), 0.2, 0.0)
    # The minutes' marks give off light, and it runs round the dial.
    n, out = material(bpy, 'lit', *[o for o in of_('minute ') if not o.name.startswith('minute hand')])
    if is_fire:
        f = picture(n, FRAMES)
        x = n.new('ShaderNodeSeparateXYZ')
        n.put(n.new('ShaderNodeNewGeometry').outputs['Position'], x.inputs[0])
        a = n.maths('DIVIDE', n.maths('ARCTAN2', x.outputs[1], x.outputs[0]), 2 * math.pi)
        run = n.maths('FRACT', n.maths('SUBTRACT', n.maths('MULTIPLY', f, 0.022), a))
        shone(n, out, n.maths('MULTIPLY', n.maths('ADD', 0.6, n.maths('MULTIPLY', n.maths('POWER', run, 5.0), 7.0)), n.maths('ADD', 1.0, n.maths('MULTIPLY', n.ramp(f, GO, GO + 22), 3.0))))
    else:
        b = n.new('ShaderNodeBsdfPrincipled')
        b.inputs['Base Color'].default_value = (0.7, 0.66, 0.55, 1)
        n.t.links.new(b.outputs[0], out.inputs[0])
    if is_under and is_fire:
        n, out = material(bpy, 'cloth', cloth)
        b = n.new('ShaderNodeBsdfDiffuse')
        b.inputs[0].default_value = (0.5, 0.5, 0.5, 1)
        # (Its light on the cloth, and none of the cloth itself.)
        n.t.links.new(b.outputs[0], out.inputs[0])
    lit(bpy, is_fire, 1500, 0.35)
    if not is_fire:
        # Wide soft lamps for the metal to have something to show.
        for where, size, watts in (((4.5, 2.5, 4.0), 3.0, 420), ((-1.0, -5.5, 5.0), 4.0, 380)):
            l = bpy.data.lights.new('lamp', 'AREA')
            l.size, l.energy = size, watts
            o = bpy.data.objects.new('lamp', l)
            o.location = where
            o.rotation_euler = (-Vector(where)).to_track_quat('-Z', 'Y').to_euler()
            o.visible_diffuse = False
            s.collection.objects.link(o)
