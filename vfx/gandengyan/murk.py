"""The dark takes hold of something on the table: black water wells up through the cloth, feelers come up out of it, reach over and
close in on what is in their middle, feeling about; then they let go, slide back down, and the water drains away. A black mist
goes round, low over it.

1 unit is 100 mm on the table. Each feeler is a tube round a line worked out for each picture: it comes out tip first, as if pulled up
through the hole, bends in the further the nearer its tip, and never holds still. The light in its skin and along the water's
edge is its own. Filmed as a curse is (curse.py).
"""
import math, os

try:
    import numpy as np
except ImportError:
    np = None

from ice import mesh_of
from scene import CAST, cleared, clear, lit, material, picture

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (640, 704)
AIM = (0, 0, 0.3)
FAR = 26.0
SPAN = 3.2
UP, GO, FRAMES = 36, 92, 144
LAYERS, ACROSS = CAST, 3
FEELERS, RINGS, SIDES = 11, 72, 18


def ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def feelers(f):
    """The corners of them all at picture f, one after another."""
    rng = np.random.default_rng(21)
    t = f / 60
    out = []
    for i in range(FEELERS):
        way = 2 * math.pi * (i + rng.uniform(-0.28, 0.28)) / FEELERS
        base, long = rng.uniform(0.50, 0.74), rng.uniform(1.15, 1.6)
        thick, phase, speed = rng.uniform(0.052, 0.082), rng.uniform(0, 6.283), rng.uniform(2.6, 4.2)
        lean, curl, born = rng.uniform(0.25, 0.55), rng.uniform(2.1, 2.9), rng.uniform(4, 13)
        late = rng.uniform(0, 9)
        come = ease((f - born) / 27)
        go = ease((f - GO - late) / 36)
        reach = long * come * (1 - go)
        grip = ease((f - born - 12) / 34) * (1 - 0.65 * ease((f - GO + 4) / 16))
        if reach < 0.004:
            out.append(np.full((RINGS * SIDES, 3), (0, 0, -0.5)))
            continue
        q = np.linspace(0, 1, RINGS) ** 0.85
        u = q * reach
        tip = (reach - u) / long
        s = u / long
        # Its way: up and a little out of the water, then over and in, its tip curled round.
        bend = -lean + (curl * (0.35 + 0.65 * grip)) * s ** 1.35 + 1.5 * grip * np.clip(0.32 - tip, 0, 1) / 0.32 * (0.6 + 0.4 * math.sin(phase + 1.7 * t))
        bend = bend + 0.16 * np.sin(5.2 * s - speed * t + phase) * (0.3 + s)
        side = 0.34 * np.sin(4.1 * s - speed * 0.8 * t + 2 * phase) * s + 0.1 * math.sin(1.1 * t + phase)
        d = np.stack([-np.sin(bend) * np.cos(side), np.sin(side), np.cos(bend) * np.cos(side)], 1)
        step = np.diff(u, prepend=0.0)[:, None]
        line = np.cumsum(d * step, 0)
        line[:, 0] += base
        line[:, 2] -= 0.03
        # (None of it through the table.)
        low = thick * 0.5
        line[:, 2] = np.where(line[:, 2] < low, low - 0.5 * (low - line[:, 2]) * (u > 0.15), line[:, 2])
        # As thick as is left to its tip, a swelling going up it.
        r = thick * (1 - np.exp(-tip * 9.0)) ** 0.8 * (0.5 + 0.9 * np.clip(tip, 0, 1)) + 0.0015
        r *= 1 + 0.12 * np.sin(17 * tip + 5 * t + phase)
        along = np.gradient(line, axis=0)
        along /= np.linalg.norm(along, axis=1, keepdims=True) + 1e-9
        a = np.cross(along, (0, 1, 0.02))
        a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
        b = np.cross(along, a)
        k = np.linspace(0, 2 * math.pi, SIDES, endpoint=False)
        p = line[:, None] + r[:, None, None] * (np.cos(k)[None, :, None] * a[:, None] + np.sin(k)[None, :, None] * b[:, None])
        c, s_ = math.cos(way), math.sin(way)
        p = p.reshape(-1, 3)
        out.append(np.stack([p[:, 0] * c - p[:, 1] * s_, p[:, 0] * s_ + p[:, 1] * c, p[:, 2]], 1))
    return np.concatenate(out)


def build(bpy, work):
    import struct
    faces = []
    for i in range(FEELERS):
        n = i * RINGS * SIDES
        for a in range(RINGS - 1):
            for b in range(SIDES):
                c = (b + 1) % SIDES
                faces.append((n + a * SIDES + b, n + a * SIDES + c, n + (a + 1) * SIDES + c, n + (a + 1) * SIDES + b))
    # (Where on it each corner is: how far to its tip, and round it, for its skin to go with it.)
    q = np.tile(np.repeat(np.linspace(0, 1, RINGS), SIDES), FEELERS)
    k = np.tile(np.linspace(0, 2 * math.pi, SIDES, endpoint=False), RINGS * FEELERS)
    which = np.repeat(np.arange(FEELERS), RINGS * SIDES)
    skin = np.stack([np.cos(k) * 0.35 + which * 3.1, np.sin(k) * 0.35, q * 5], 1)
    path = os.path.join(work, 'feelers.pc2')
    with open(path, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, len(q), 0.0, 0.5, FRAMES * 2 + 4))
        for i in range(FRAMES * 2 + 4):
            f.write(feelers(i / 2).astype('<f4').tobytes())
    o = mesh_of(bpy, 'feelers', feelers(60), faces, True, skin=skin, along=q)
    c = o.modifiers.new('way', 'MESH_CACHE')
    c.cache_format, c.filepath, c.frame_start, c.frame_scale, c.interpolation = 'PC2', path, 0, 2, 'LINEAR'
    c.forward_axis, c.up_axis = 'POS_Y', 'POS_Z'
    bpy.ops.mesh.primitive_plane_add(size=3.4, location=(0, 0, 0.0015))
    bpy.context.object.name = 'water'
    bpy.ops.mesh.primitive_plane_add(size=3.4, location=(0, 0, 0))
    bpy.context.object.name = 'cloth'
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.5, depth=0.62, location=(0, 0, 0.315))
    bpy.context.object.name = 'mist'


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 5, 1, 12
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 0.5, 256
    arms, water, cloth, mist = (bpy.data.objects[k] for k in ('feelers', 'water', 'cloth', 'mist'))
    arms.visible_camera = not is_under
    mist.hide_render = is_under
    water.hide_render = not is_under
    cloth.hide_render = not is_under or is_fire
    cloth.is_shadow_catcher = True

    def noise(n, at, scale, w=None, detail=5.0, rough=0.6):
        x = n.new('ShaderNodeTexNoise', noise_dimensions='4D' if w is not None else '3D')
        n.put(at, x.inputs['Vector'])
        x.inputs['Scale'].default_value, x.inputs['Detail'].default_value, x.inputs['Roughness'].default_value = scale, detail, rough
        if w is not None:
            n.put(w, x.inputs['W'])
        return x.outputs[0]

    def swirled(n, at, f, much, speed):
        """Turned about the middle, the more the nearer it."""
        r = n.vec('LENGTH', n.vec('MULTIPLY', at, (1, 1, 0)))
        o = n.new('ShaderNodeVectorRotate', rotation_type='Z_AXIS')
        n.put(at, o.inputs['Vector'])
        n.put(n.maths('ADD', n.maths('MULTIPLY', n.maths('SUBTRACT', 1.5, r), much), n.maths('MULTIPLY', f, speed)), o.inputs['Angle'])
        return o.outputs[0], r

    # The feelers: wet and black, ribbed, light in the folds of their skin.
    n, out = material(bpy, 'feelers', arms)
    f = picture(n, FRAMES)
    skin = n.new('ShaderNodeAttribute', attribute_name='skin').outputs['Vector']
    folds = noise(n, n.vec('MULTIPLY', skin, (1, 1, 1.5)), 5.0, None, 6, 0.65)
    ribs = n.maths('SINE', n.maths('ADD', n.maths('MULTIPLY', n.new('ShaderNodeAttribute', attribute_name='along').outputs['Fac'], 190.0), n.maths('MULTIPLY', folds, 9.0)))
    b = n.new('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value, b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = (0.010, 0.009, 0.014, 1), 0.7, 0.16
    n.put(n.maths('ADD', 0.3, n.maths('MULTIPLY', folds, 0.35)), b.inputs['Roughness'])
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.012
    n.put(n.maths('ADD', n.maths('MULTIPLY', folds, 1.6), n.maths('MULTIPLY', ribs, 0.18)), bump.inputs['Height'])
    n.put(bump.outputs[0], b.inputs['Normal']), n.put(bump.outputs[0], b.inputs['Coat Normal'])
    if is_fire:
        vein = n.ramp(n.maths('ABSOLUTE', n.maths('SUBTRACT', folds, 0.5)), 0.022, 0.0)
        run = n.maths('ADD', 0.35, n.maths('MULTIPLY', n.ramp(n.maths('SINE', n.maths('SUBTRACT', n.maths('MULTIPLY', n.new('ShaderNodeAttribute', attribute_name='along').outputs['Fac'], 9.0), n.maths('MULTIPLY', f, 0.16))), 0.2, 1.0), 1.4))
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', vein, run), 1.15), b.inputs['Emission Strength'])
    n.t.links.new(b.outputs[0], out.inputs[0])

    # The water: its edge ragged, welling out and draining back.
    n, out = material(bpy, 'water', water)
    f = picture(n, FRAMES)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    turned, r = swirled(n, at, f, 1.2, 0.012)
    edge = n.maths('ADD', n.maths('MULTIPLY', n.maths('SUBTRACT', noise(n, at, 2.4, n.maths('MULTIPLY', f, 0.010), 6, 0.6), 0.5), 0.85), n.maths('MULTIPLY', n.maths('SUBTRACT', n.ramp(f, 0, 30), n.ramp(f, GO + 12, FRAMES - 4)), 1.32))
    inside = n.maths('SUBTRACT', n.maths('SUBTRACT', edge, 0.26), r)
    there = n.ramp(inside, 0.0, 0.035)
    b, none, mix = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (0.004, 0.004, 0.007, 1), 0.24
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.035
    waves = noise(n, turned, 3.0, n.maths('MULTIPLY', f, 0.022), 2, 0.45)
    n.put(n.maths('ADD', waves, n.maths('MULTIPLY', n.ramp(inside, 0.0, 0.08), 0.7)), bump.inputs['Height'])
    n.put(bump.outputs[0], b.inputs['Normal'])
    if is_fire:
        rim = n.maths('MULTIPLY', n.ramp(inside, 0.10, 0.015), n.maths('ADD', 0.15, n.maths('MULTIPLY', n.ramp(noise(n, at, 6, n.maths('MULTIPLY', f, 0.03), 4), 0.42, 0.7), 1.2)))
        deep = n.maths('MULTIPLY', n.maths('POWER', n.ramp(waves, 0.48, 0.75), 2.0), 0.22)
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('ADD', rim, deep), b.inputs['Emission Strength'])
    n.put(there, mix.inputs[0])
    n.t.links.new(none.outputs[0], mix.inputs[1]), n.t.links.new(b.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])

    # The mist.
    n, out = material(bpy, 'mist', mist)
    f = picture(n, FRAMES)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    turned, r = swirled(n, at, f, 1.5, 0.02)
    x = n.new('ShaderNodeSeparateXYZ')
    n.put(at, x.inputs[0])
    wisps = n.ramp(noise(n, n.vec('MULTIPLY', turned, (1, 1, 1.7)), 2.5, n.maths('MULTIPLY', f, 0.012), 7, 0.62), 0.42, 0.74)
    ring = n.maths('MULTIPLY', n.ramp(r, 0.2, 0.7), n.ramp(r, 1.42, 0.85))
    on = n.maths('MULTIPLY', n.ramp(f, 4, 36), n.ramp(f, FRAMES - 6, GO + 10))
    much = n.maths('MULTIPLY', n.maths('MULTIPLY', wisps, ring), n.maths('MULTIPLY', on, n.ramp(x.outputs[2], 0.6, 0.05)))
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density Attribute'].default_value = ''
    vol.inputs['Color'].default_value = (0.05, 0.045, 0.07, 1)
    n.put(n.maths('MULTIPLY', much, 30.0), vol.inputs['Density'])
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])
    lit(bpy, is_fire, 3200, 0.35)
