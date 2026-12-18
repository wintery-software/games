"""What streams off something that flies burning: fire at its head, going over into sparks and black smoke behind; off to the right,
seen from the side, and round and round: its end is its start. (Of one that flies in the dark, the game takes the smoke alone.)

1 unit is as wide as it is at its head; the head at 0. Nothing of it stays in one place: all of it goes by, its noise carried along,
two of them the one going over into the other so that it closes.
"""
import math

try:
    import numpy as np
except ImportError:
    np = None

from scene import cleared, lit, material, picture

VIEWS = {'side': 90.0}
TILE = (800, 320)
AIM = (1.75, 0, 0)
FAR = 26.0
SPAN = 5.0
FRAMES = 72
LAYERS = (('light', 'smoke', 1.0), ('cover', 'smoke', 'a'), ('glow', 'fire', 4.0))
ACROSS = 1
LONG = 4.0
# How wide the fire is at its end, and how much wider at its head.
WIDE = (0.10, 0.40)


def build(bpy, work):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(1.7, 0, 0))
    o = bpy.context.object
    o.name, o.scale = 'air', (4.9, 1.9, 1.5)


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    is_fire = of == 'fire'
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.volume_bounces = 3, 1
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 0.3, 512
    n, out = material(bpy, 'air', bpy.data.objects['air'])
    f = picture(n, FRAMES)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    x = n.new('ShaderNodeSeparateXYZ')
    n.put(at, x.inputs[0])
    x, y, z = x.outputs
    k = n.maths('DIVIDE', f, float(FRAMES))

    def gone_by(scale, fast, detail, seed, of_=0, stretch=0.55):
        """Noise going by at so many units in all of the film, closed."""
        seen = []
        for back in (0.0, 1.0):
            go = n.new('ShaderNodeCombineXYZ')
            n.put(n.maths('ADD', seed + 20 * back, n.maths('MULTIPLY', n.maths('SUBTRACT', k, back), -fast * stretch)), go.inputs[0])
            go.inputs[1].default_value = seed
            v = n.new('ShaderNodeTexNoise')
            n.put(n.vec('ADD', n.vec('MULTIPLY', at, (stretch, 1, 1)), go.outputs[0]), v.inputs['Vector'])
            v.inputs['Scale'].default_value, v.inputs['Detail'].default_value, v.inputs['Roughness'].default_value = scale, detail, 0.6
            seen.append(v.outputs[of_])
        # (As much apart from the middle half way over as at either end.)
        both = n.new('ShaderNodeMix', data_type='VECTOR')
        n.put(k, both.inputs[0]), n.put(seen[0], both.inputs[4]), n.put(seen[1], both.inputs[5])
        flat = n.maths('DIVIDE', 1.0, n.maths('SQRT', n.maths('ADD', n.maths('MULTIPLY', k, k), n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, k), n.maths('SUBTRACT', 1.0, k)))))
        o = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', both.outputs[1], (0.5, 0.5, 0.5)), o.inputs[0]), n.put(flat, o.inputs['Scale'])
        return o.outputs[0]
    u = n.maths('MAXIMUM', n.maths('DIVIDE', x, LONG), 0.0)
    one = lambda v: (lambda s_: (n.put(v, s_.inputs[0]), s_.outputs[0])[1])(n.new('ShaderNodeSeparateXYZ'))
    blow = n.new('ShaderNodeVectorMath', operation='SCALE')
    n.put(gone_by(1.5, 7.0, 4.0, 3.0, 'Color'), blow.inputs[0]), n.put(n.maths('ADD', 0.10, n.maths('MULTIPLY', n.maths('POWER', u, 0.7), 2.3)), blow.inputs['Scale'])
    off = n.new('ShaderNodeSeparateXYZ')
    n.put(n.vec('ADD', at, blow.outputs[0]), off.inputs[0])
    aside = n.maths('SQRT', n.maths('ADD', n.maths('MULTIPLY', off.outputs[1], off.outputs[1]), n.maths('MULTIPLY', off.outputs[2], off.outputs[2])))
    # Round at its head, drawn out and thinner behind.
    head = n.ramp(x, -0.42, 0.05)
    wide = n.maths('MULTIPLY', n.maths('ADD', WIDE[0], n.maths('MULTIPLY', n.maths('POWER', n.maths('MAXIMUM', n.maths('SUBTRACT', 1.0, u), 0.0), 0.9), WIDE[1])), n.maths('POWER', head, 0.5))
    inner = n.maths('DIVIDE', aside, n.maths('MAXIMUM', wide, 0.001))
    tongues = n.maths('ADD', one(gone_by(2.6, 9.0, 4.0, 9.0)), 0.5)
    fine = n.maths('ADD', one(gone_by(2.0, 5.0, 6.0, 15.0)), 0.5)
    ends = n.ramp(x, 4.1, 3.2)
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density Attribute'].default_value = ''
    vol.inputs['Color'].default_value = (0.10, 0.095, 0.09, 1)
    soot = n.maths('MULTIPLY', n.ramp(inner, 1.7, 0.4), n.maths('MULTIPLY', n.ramp(n.maths('SUBTRACT', fine, n.maths('MULTIPLY', u, 0.22)), 0.30, 0.56), n.maths('MULTIPLY', n.ramp(u, -0.02, 0.22), n.maths('MULTIPLY', ends, n.ramp(u, 1.0, 0.35)))))
    n.put(n.maths('MULTIPLY', soot, 5.5), vol.inputs['Density'])
    if is_fire:
        fire = n.maths('MULTIPLY', n.maths('POWER', n.ramp(inner, 1.0, 0.0), 1.4), n.ramp(n.maths('SUBTRACT', tongues, n.maths('MULTIPLY', u, 0.62)), 0.16, 0.50))
        n.put(n.maths('MULTIPLY', fire, n.maths('MULTIPLY', head, 7.0)), vol.inputs['Emission Strength'])
        vol.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])
    lit(bpy, is_fire, 2600, 0.5)
