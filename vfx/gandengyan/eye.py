"""An eye opens over the table: a ball in two lids of old gold, shut as it comes; they draw back, it looks here and there, its iris
alight; then they shut, and it is gone.

1 unit is 100 mm on the table. The lids are half shells, turning about the line through the eye's corners: so it opens as an
almond. What is under it is its shadow on the cloth, and its light on it. Filmed as a curse is (curse.py).
"""
import math

try:
    import numpy as np
except ImportError:
    np = None

from ice import mesh_of
from scene import CAST, cleared, lit, material, picture

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (880, 800)
AIM = (0, 0, 0.35)
FAR = 26.0
SPAN = 3.8
UP, GO, FRAMES = 34, 90, 122
LAYERS, ACROSS = CAST, 3
R, HIGH = 0.78, 0.75


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


# Where it looks, from when (pictures): across, up (rad). It goes there at once, as an eye does.
LOOKS = ((0, 0.0, 0.0), (30, 0.0, 0.0), (42, -0.44, 0.05), (57, 0.05, 0.36), (72, 0.46, 0.04), (86, 0.0, -0.05))


def look(f):
    x, y = LOOKS[0][1:]
    for at, a, b in LOOKS[1:]:
        k = ease((f - at) / 6)
        x, y = x + (a - x) * k, y + (b - y) * k
    return x + 0.012 * math.sin(f * 0.9), y + 0.010 * math.sin(f * 1.3 + 1)


def shell(r0, r1, n=56, m=96):
    """Half a ball's shell: the half of it up +y."""
    verts, faces = [], []
    for r in (r0, r1):
        for i in range(n + 1):
            a = math.pi * i / n
            for j in range(m + 1):
                b = math.pi * j / m
                # (About the x axis: a along it, b round it.)
                verts.append((r * math.cos(a), r * math.sin(a) * math.sin(b), r * math.sin(a) * math.cos(b)))
    w = m + 1
    k = (n + 1) * w
    for i in range(n):
        for j in range(m):
            p = i * w + j
            faces += [(p, p + 1, p + w + 1, p + w), (k + p, k + p + w, k + p + w + 1, k + p + 1)]
        for j in (0, m):
            p = i * w + j
            faces.append((p, p + w, k + p + w, k + p) if j == 0 else (p, k + p, k + p + w, p + w))
    return verts, faces


def rim(r, thick, n=96, m=10):
    """A thin rod along the front edge of that half shell."""
    verts, faces = [], []
    for i in range(n + 1):
        a = math.pi * i / n
        w = thick * math.sin(a) ** 0.5 + 1e-4
        for j in range(m):
            b = 2 * math.pi * j / m
            o = r + w * math.cos(b)
            verts.append((o * math.cos(a), w * math.sin(b), o * math.sin(a)))
    for i in range(n):
        for j in range(m):
            k = (j + 1) % m
            faces.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j))
    return verts, faces


def build(bpy, work):
    scene = bpy.context.scene
    middle = bpy.data.objects.new('middle', None)
    scene.collection.objects.link(middle)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=R)
    ball = bpy.context.object
    ball.name, ball.parent = 'ball', middle
    bpy.ops.object.shade_smooth()
    lids = []
    for name, side in (('upper', 1), ('lower', -1)):
        pivot = bpy.data.objects.new('turn ' + name, None)
        scene.collection.objects.link(pivot)
        pivot.parent = middle
        lids.append((pivot, side))
        for part, (v, f), smooth in (('lid ' + name, shell(R * 1.03, R * 1.10), True), ('edge ' + name, rim(R * 1.10, 0.016), True)):
            o = mesh_of(bpy, part, np.array(v), f, smooth)
            o.parent = pivot
            if side < 0:
                o.rotation_euler = (0, 0, math.pi)
    # The ring it is set in.
    bpy.ops.mesh.primitive_torus_add(major_radius=R * 1.12, minor_radius=0.030, major_segments=160, minor_segments=20)
    o = bpy.context.object
    o.name, o.parent = 'lid ring', middle
    bpy.ops.object.shade_smooth()
    for f in range(FRAMES + 1):
        t = f / 60
        come, go = ease(f / 22), ease((f - GO - 12) / 18)
        big = max(1e-3, (come * (1 + 0.10 * math.sin(math.pi * come))) * (1 - go))
        middle.scale = (big,) * 3
        middle.location = (0, 0, HIGH * (0.35 + 0.65 * come) + 0.02 * math.sin(2.1 * t))
        middle.rotation_euler = (0.10 + 0.03 * math.sin(1.6 * t), 0.04 * math.sin(1.2 * t), 0.9 * (1 - come) - 1.2 * go)
        # (It opens wide, settles; blinks shut.)
        wide = ease((f - 14) / 16) * (1 - ease((f - GO) / 13))
        wide = wide * (0.86 + 0.14 * ease((34 - f) / 12)) * (1 - 0.9 * math.exp(-((f - 64) / 2.6) ** 2))
        for pivot, side in lids:
            pivot.rotation_euler = (-side * 0.86 * wide, 0, 0)
            pivot.keyframe_insert('rotation_euler', frame=f)
        x, y = look(f)
        ball.rotation_euler = (-y, x, 0)
        for o in (middle, ball):
            for path in ('location', 'rotation_euler', 'scale'):
                o.keyframe_insert(path, frame=f)
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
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

    # The ball: white, veined; the iris in rays about the pupil, which closes as it opens to the light.
    n, out = material(bpy, 'ball', bpy.data.objects['ball'])
    f = picture(n, FRAMES)
    at = n.vec('NORMALIZE', n.new('ShaderNodeTexCoord').outputs['Object'])
    x = n.new('ShaderNodeSeparateXYZ')
    n.put(at, x.inputs[0])
    off = n.maths('ARCCOSINE', n.maths('MINIMUM', x.outputs[2], 0.99999))
    flat = n.vec('NORMALIZE', n.vec('MULTIPLY', at, (1, 1, 0)))

    def noise(where, scale, detail=5.0, rough=0.6):
        v = n.new('ShaderNodeTexNoise')
        n.put(where, v.inputs['Vector'])
        v.inputs['Scale'].default_value, v.inputs['Detail'].default_value, v.inputs['Roughness'].default_value = scale, detail, rough
        return v.outputs[0]
    lift = n.new('ShaderNodeCombineXYZ')
    n.put(n.maths('MULTIPLY', off, 0.5), lift.inputs[2])
    rays = noise(n.vec('ADD', flat, lift.outputs[0]), 9.0, 6, 0.65)
    soft = noise(n.vec('ADD', flat, lift.outputs[0]), 2.6, 3)
    pupil = n.maths('ADD', 0.15, n.maths('MULTIPLY', n.ramp(f, 34, 20), 0.14))
    pupil = n.maths('ADD', pupil, n.maths('MULTIPLY', n.maths('SINE', n.maths('MULTIPLY', f, 0.21)), 0.012))
    wide = 0.52
    k = n.maths('DIVIDE', n.maths('SUBTRACT', off, pupil), n.maths('SUBTRACT', wide, pupil))
    in_iris = n.maths('MULTIPLY', n.ramp(n.maths('ADD', off, n.maths('MULTIPLY', n.maths('SUBTRACT', rays, 0.5), 0.02)), wide + 0.012, wide - 0.012), n.ramp(n.maths('ADD', k, n.maths('MULTIPLY', n.maths('SUBTRACT', rays, 0.5), 0.12)), 0.0, 0.05))
    fibre = n.ramp(n.maths('ADD', rays, n.maths('MULTIPLY', n.maths('SUBTRACT', soft, 0.5), 0.5)), 0.34, 0.70)
    veins = n.ramp(n.maths('ABSOLUTE', n.maths('SUBTRACT', noise(at, 3.2, 7, 0.65), 0.5)), 0.018, 0.0)
    b = n.new('ShaderNodeBsdfPrincipled')
    tint = n.new('ShaderNodeMix', data_type='RGBA')
    tint.inputs[6].default_value, tint.inputs[7].default_value = (0.74, 0.72, 0.68, 1), (0.42, 0.10, 0.08, 1)
    n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', veins, n.ramp(off, 0.6, 1.3)), 0.6), tint.inputs[0])
    dark = n.new('ShaderNodeMix', data_type='RGBA')
    n.put(tint.outputs[2], dark.inputs[6])
    dark.inputs[7].default_value = (0.004, 0.004, 0.005, 1)
    n.put(n.ramp(off, wide + 0.05, wide - 0.03), dark.inputs[0])
    n.put(dark.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value, b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = 0.35, 1.0, 0.04
    if is_fire:
        much = n.maths('MULTIPLY', in_iris, n.maths('ADD', n.maths('MULTIPLY', fibre, n.maths('ADD', 0.5, n.maths('MULTIPLY', n.ramp(k, 0.75, 0.0), 1.9))), 0.07))
        much = n.maths('ADD', much, n.maths('MULTIPLY', n.ramp(n.maths('ABSOLUTE', n.maths('SUBTRACT', off, wide)), 0.03, 0.0), 0.25))
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('MULTIPLY', much, n.maths('MULTIPLY', n.ramp(f, 12, 30), 1.35)), b.inputs['Emission Strength'])
    n.t.links.new(b.outputs[0], out.inputs[0])

    # The lids: old gold, cut in rays, dark in the cuts.
    n, out = material(bpy, 'lids', *[o for o in parts if o.name.startswith('lid')])
    at = n.new('ShaderNodeTexCoord').outputs['Object']
    x = n.new('ShaderNodeSeparateXYZ')
    n.put(at, x.inputs[0])
    a = n.maths('ARCTAN2', x.outputs[2], x.outputs[0])
    cut = n.ramp(n.maths('ABSOLUTE', n.maths('SINE', n.maths('MULTIPLY', a, 14.0))), 0.0, 0.35)
    up = n.maths('ARCTAN2', x.outputs[1], n.vec('LENGTH', n.vec('MULTIPLY', at, (1, 0, 1))))
    band = n.ramp(n.maths('ABSOLUTE', n.maths('SINE', n.maths('MULTIPLY', up, 8.0))), 0.0, 0.16)
    v = n.new('ShaderNodeTexNoise')
    n.put(at, v.inputs['Vector'])
    v.inputs['Scale'].default_value, v.inputs['Detail'].default_value = 11.0, 7.0
    deep = n.maths('MULTIPLY', cut, band)
    b = n.new('ShaderNodeBsdfPrincipled')
    worn = n.new('ShaderNodeMix', data_type='RGBA')
    worn.inputs[6].default_value, worn.inputs[7].default_value = (0.10, 0.055, 0.025, 1), (0.80, 0.53, 0.20, 1)
    n.put(n.maths('MULTIPLY', n.maths('ADD', 0.12, n.maths('MULTIPLY', deep, 0.88)), n.ramp(v.outputs[0], 0.25, 0.55)), worn.inputs[0])
    n.put(worn.outputs[2], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 1.0
    n.put(n.maths('SUBTRACT', 0.52, n.maths('MULTIPLY', v.outputs[0], 0.35)), b.inputs['Roughness'])
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.015
    n.put(n.maths('ADD', deep, n.maths('MULTIPLY', v.outputs[0], 0.25)), bump.inputs['Height'])
    n.put(bump.outputs[0], b.inputs['Normal'])
    n.t.links.new(b.outputs[0], out.inputs[0])

    n, out = material(bpy, 'edges', *[o for o in parts if o.name.startswith('edge')])
    b = n.new('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value, b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = (0.9, 0.66, 0.3, 1), 1.0, 0.22
    n.t.links.new(b.outputs[0], out.inputs[0])
    if is_under and is_fire:
        n, out = material(bpy, 'cloth', cloth)
        b = n.new('ShaderNodeBsdfDiffuse')
        b.inputs[0].default_value = (0.5, 0.5, 0.5, 1)
        n.t.links.new(b.outputs[0], out.inputs[0])
    lit(bpy, is_fire, 1500, 0.35)
    if not is_fire:
        for where, size, watts in (((4.5, 2.5, 4.0), 3.0, 420), ((-1.0, -5.5, 5.0), 4.0, 380)):
            l = bpy.data.lights.new('lamp', 'AREA')
            l.size, l.energy = size, watts
            o = bpy.data.objects.new('lamp', l)
            o.location = where
            o.rotation_euler = (-Vector(where)).to_track_quat('-Z', 'Y').to_euler()
            o.visible_diffuse = False
            s.collection.objects.link(o)
