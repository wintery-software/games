"""Hellfire round something on the table: the baize splits in a ring, and fire stands up out of it, its tongues drawn in and round;
sparks go up; then it burns down and the ring goes cold.

1 unit is 100 mm on the table, what it is round at 0. The fire is worked out where it is seen, by how far from the ring each bit of it
came. Filmed as a curse is (curse.py).
"""
import math

try:
    import numpy as np
except ImportError:
    np = None

from ice import mesh_of, moved
from scene import CAST, cleared, clear, lit, material, picture, shone

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (640, 704)
AIM = (0, 0, 0.35)
FAR = 26.0
SPAN = 2.6
UP, GO, FRAMES = 26, 86, 132
LAYERS, ACROSS = CAST, 3
WIDE, TALL, HIGH = 0.54, 0.62, 1.5


def build(bpy, work):
    rng = np.random.default_rng(8)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.2, depth=HIGH, location=(0, 0, HIGH / 2 + 0.003))
    bpy.context.object.name = 'air'
    bpy.ops.mesh.primitive_plane_add(size=2.6, location=(0, 0, 0.001))
    bpy.context.object.name = 'burnt'
    ball = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)])
    v, fc, g = [], [], []
    for i in range(330):
        n = len(v)
        v += list(ball * rng.uniform(0.6, 1.3, (6, 3)) * rng.uniform(0.0035, 0.009) * (1, 1, 1.8))
        fc += [(n + a, n + b, n + c) for a, b, c in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        a = rng.uniform(0, 2 * math.pi)
        g.append(np.repeat(np.array([[WIDE * math.cos(a), TALL * math.sin(a), 0.05, rng.uniform(4, GO + 6) if i > 90 else rng.uniform(3, 14), rng.uniform(22, 52), rng.uniform(1.0, 2.6), rng.uniform(0, 6.28), rng.uniform(0.03, 0.12)]]), 6, 0))
    g = np.concatenate(g)
    o = mesh_of(bpy, 'sparks', np.array(v), fc, False, at=g[:, :3], born=g[:, 3], life=g[:, 4], climb=g[:, 5], phase=g[:, 6], sway=g[:, 7])

    def how(n, time, pos):
        age = n.maths('SUBTRACT', n.maths('MULTIPLY', time, 60), n.attr('born'))
        t = n.maths('DIVIDE', age, n.attr('life'))
        in_ = n.maths('MINIMUM', n.maths('MAXIMUM', t, 0.0), 1.0)
        s = n.maths('DIVIDE', age, 60)
        own = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(pos, own.inputs[0]), n.put(n.maths('MULTIPLY', n.maths('GREATER_THAN', t, 0.0), n.maths('SUBTRACT', 1.0, n.maths('POWER', in_, 3.0))), own.inputs['Scale'])
        go = n.new('ShaderNodeCombineXYZ')
        w = n.maths('ADD', n.attr('phase'), n.maths('MULTIPLY', s, 8.0))
        n.put(n.maths('MULTIPLY', n.maths('SINE', w), n.maths('MULTIPLY', n.attr('sway'), in_)), go.inputs[0])
        n.put(n.maths('MULTIPLY', n.maths('COSINE', n.maths('MULTIPLY', w, 0.8)), n.maths('MULTIPLY', n.attr('sway'), in_)), go.inputs[1])
        n.put(n.maths('MULTIPLY', n.attr('climb'), s), go.inputs[2])
        turn = n.new('ShaderNodeVectorRotate', rotation_type='Z_AXIS')
        n.put(n.vec('ADD', n.attr('at', 'FLOAT_VECTOR'), go.outputs[0]), turn.inputs['Vector']), n.put(n.maths('MULTIPLY', s, 1.6), turn.inputs['Angle'])
        return n.vec('ADD', own.outputs[0], turn.outputs[0]), n.maths('ADD', n.maths('LESS_THAN', t, 0.0), n.maths('GREATER_THAN', t, 1.0))
    moved(bpy, o, how, False)


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 4, 1, 16
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 0.2, 768
    air, burnt, bits = (bpy.data.objects[k] for k in ('air', 'burnt', 'sparks'))
    air.visible_camera = bits.visible_camera = not is_under
    burnt.visible_camera = is_under

    def noise(n, at, scale, w=None, detail=4.0, rough=0.6, of_=0):
        v = n.new('ShaderNodeTexNoise', noise_dimensions='4D' if w is not None else '3D')
        n.put(at, v.inputs['Vector'])
        v.inputs['Scale'].default_value, v.inputs['Detail'].default_value, v.inputs['Roughness'].default_value = scale, detail, rough
        if w is not None:
            n.put(w, v.inputs['W'])
        return v.outputs[of_]

    def apart(n, at):
        x = n.new('ShaderNodeSeparateXYZ')
        n.put(at, x.inputs[0])
        return x.outputs

    def from_ring(n, at):
        """How far from the ring (units), flat on the table."""
        return n.maths('MULTIPLY', n.maths('SUBTRACT', n.vec('LENGTH', n.vec('MULTIPLY', at, (1 / WIDE, 1 / TALL, 0))), 1.0), (WIDE + TALL) / 2)

    # The split in the cloth, and what glows in it.
    n, out = material(bpy, 'burnt', burnt)
    f = picture(n, FRAMES)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    ragged = noise(n, at, 9, None, 7, 0.7)
    d = n.maths('ADD', n.maths('ABSOLUTE', n.maths('ADD', from_ring(n, at), n.maths('MULTIPLY', n.maths('SUBTRACT', noise(n, at, 3, None, 3), 0.5), 0.16))), n.maths('MULTIPLY', n.maths('SUBTRACT', ragged, 0.5), 0.12))
    wide = n.maths('MULTIPLY', n.maths('SUBTRACT', n.ramp(f, 0, 12), n.ramp(f, GO + 10, FRAMES - 3)), 0.11)
    crust = n.ramp(n.maths('SUBTRACT', wide, d), 0.0, 0.02)
    b, none, mix = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (0.014, 0.012, 0.011, 1), 0.85
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.03
    n.put(ragged, bump.inputs['Height']), n.put(bump.outputs[0], b.inputs['Normal'])
    if is_fire:
        core = n.maths('POWER', n.ramp(d, 0.055, -0.02), 1.6)
        live = n.ramp(noise(n, at, 7, n.maths('MULTIPLY', f, 0.03), 5, 0.7), 0.35, 0.68)
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', core, n.maths('ADD', 0.4, n.maths('MULTIPLY', live, 2.6))), n.maths('MULTIPLY', n.ramp(f, 1, 8), n.ramp(f, GO + 36, GO + 4))), b.inputs['Emission Strength'])
    n.put(crust, mix.inputs[0])
    n.t.links.new(none.outputs[0], mix.inputs[1]), n.t.links.new(b.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])

    # The fire over it.
    n, out = material(bpy, 'air', air)
    f = picture(n, FRAMES)
    t = n.maths('DIVIDE', f, 60.0)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    z = apart(n, at)[2]
    turn = n.new('ShaderNodeVectorRotate', rotation_type='Z_AXIS')
    n.put(at, turn.inputs['Vector']), n.put(n.maths('SUBTRACT', n.maths('MULTIPLY', z, 0.9), n.maths('MULTIPLY', t, 0.9)), turn.inputs['Angle'])
    up = n.new('ShaderNodeCombineXYZ')
    n.put(n.maths('MULTIPLY', t, -1.9), up.inputs[2])
    flow = n.vec('ADD', n.vec('MULTIPLY', turn.outputs[0], (1, 1, 0.5)), up.outputs[0])
    off = n.new('ShaderNodeVectorMath', operation='SCALE')
    n.put(n.vec('SUBTRACT', noise(n, flow, 3.6, None, 5, 0.62, 'Color'), (0.5, 0.5, 0.5)), off.inputs[0])
    n.put(n.maths('MULTIPLY', n.maths('POWER', z, 0.7), 0.95), off.inputs['Scale'])
    foot = n.vec('ADD', at, off.outputs[0])
    # (Drawn in the higher it is.)
    d = n.maths('ABSOLUTE', n.maths('ADD', from_ring(n, foot), n.maths('MULTIPLY', z, 0.22)))
    big = noise(n, n.vec('MULTIPLY', turn.outputs[0], (1, 1, 0)), 3.2, n.maths('MULTIPLY', t, 1.6), 2)
    grown = n.maths('MULTIPLY', n.maths('MULTIPLY', n.ramp(f, 1, 12), n.ramp(f, GO + 30, GO)), n.maths('ADD', 1.0, n.maths('MULTIPLY', n.ramp(f, 34, 10), 0.6)))
    tall = n.maths('MULTIPLY', grown, n.maths('ADD', 0.07, n.maths('MULTIPLY', n.ramp(big, 0.36, 0.62), 0.85)))
    body = n.maths('SUBTRACT', 1.0, n.maths('DIVIDE', z, n.maths('MAXIMUM', tall, 0.001)))
    thin = n.maths('DIVIDE', d, n.maths('ADD', 0.02, n.maths('MULTIPLY', n.maths('MAXIMUM', body, 0.0), 0.095)))
    lick = noise(n, flow, 6.5, None, 4, 0.6)
    fire = n.maths('MULTIPLY', n.maths('POWER', n.ramp(thin, 1.0, 0.0), 1.3), n.ramp(body, 0.0, 0.6))
    fire = n.maths('MULTIPLY', fire, n.ramp(lick, 0.30, 0.62))
    soot = n.maths('MULTIPLY', n.ramp(d, 0.22, 0.0), n.maths('MULTIPLY', n.ramp(noise(n, flow, 2.4, None, 6, 0.62), 0.46, 0.7), n.maths('MULTIPLY', n.ramp(z, 0.12, 0.5), n.ramp(z, HIGH, 0.6))))
    soot = n.maths('MULTIPLY', soot, n.maths('MULTIPLY', n.ramp(f, 8, 30), n.ramp(f, FRAMES - 3, GO + 8)))
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density Attribute'].default_value = ''
    vol.inputs['Color'].default_value = (0.07, 0.065, 0.06, 1)
    n.put(n.maths('MULTIPLY', soot, 6.5), vol.inputs['Density'])
    if is_fire:
        vol.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('MULTIPLY', fire, 9.0), vol.inputs['Emission Strength'])
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])
    n, out = material(bpy, 'sparks', bits)
    shone(n, out, 8.0 if is_fire else 0.0)
    lit(bpy, is_fire, 2600, 0.25)
