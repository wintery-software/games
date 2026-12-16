"""Light falls on a place on the table: a shaft of it opens from high over it, the haze in the air drifting through, motes turning
in it; where it strikes, the cloth is lit in a net of light, as water throws it; then it closes to a line and is gone.

1 unit is 100 mm on the table, the place at 0. The light gives itself away by the haze alone, so it is all its own light: the lamp's
pass has nothing in it but motes. Filmed as a curse is (curse.py).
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
AIM = (0, 0, 0.75)
FAR = 26.0
SPAN = 3.4
# Wide open by, closed from; and all.
UP, GO, FRAMES = 24, 84, 120
LAYERS, ACROSS = CAST, 3
# How wide on the table, and at its top, and how high that is.
FOOT, TOP, HIGH = 0.86, 0.5, 3.0


def build(bpy, work):
    rng = np.random.default_rng(4)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.25, depth=HIGH, location=(0, 0, HIGH / 2 + 0.004))
    bpy.context.object.name = 'air'
    bpy.ops.mesh.primitive_plane_add(size=3.2, location=(0, 0, 0.001))
    bpy.context.object.name = 'net'
    # Flakes of dust, turning: bright as they face the light.
    n = 520
    verts, faces, given, at = [], [], [], []
    for i in range(n):
        r, a, z = FOOT * 0.95 * math.sqrt(rng.random()), rng.uniform(0, 6.283), rng.uniform(0.02, 2.4)
        size = 0.003 + 0.008 * rng.random() ** 3
        m = len(verts)
        verts += [np.array(p) * size * rng.uniform(0.7, 1.3) for p in ((1, 0, 0), (0, 1, 0.2), (-1, 0, 0), (0, -1, -0.2))]
        faces.append((m, m + 1, m + 2, m + 3))
        at.append((r * math.cos(a), r * math.sin(a), z))
        given.append((rng.uniform(0, 6.283), rng.uniform(2, 9), rng.uniform(0.1, 0.5), rng.uniform(0.02, 0.08)))
    r = lambda v: np.repeat(np.array(v, float), 4, 0)
    g = r(given)
    o = mesh_of(bpy, 'motes', np.array(verts), faces, False, at=r(at), phase=g[:, 0], turn=g[:, 1], climb=g[:, 2], sway=g[:, 3])

    def how(n, time, pos):
        own = n.new('ShaderNodeVectorRotate', rotation_type='AXIS_ANGLE')
        n.put(pos, own.inputs['Vector'])
        own.inputs['Axis'].default_value = (0.6, 0.7, 0.2)
        n.put(n.maths('ADD', n.attr('phase'), n.maths('MULTIPLY', time, n.attr('turn'))), own.inputs['Angle'])
        go = n.new('ShaderNodeCombineXYZ')
        s = n.maths('ADD', n.attr('phase'), n.maths('MULTIPLY', time, 1.7))
        n.put(n.maths('MULTIPLY', n.maths('SINE', s), n.attr('sway')), go.inputs[0])
        n.put(n.maths('MULTIPLY', n.maths('COSINE', n.maths('MULTIPLY', s, 1.3)), n.attr('sway')), go.inputs[1])
        n.put(n.maths('MULTIPLY', time, n.attr('climb')), go.inputs[2])
        return n.vec('ADD', n.vec('ADD', own.outputs[0], n.attr('at', 'FLOAT_VECTOR')), go.outputs[0]), n.maths('LESS_THAN', 1.0, 0.0)
    moved(bpy, o, how, False)


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 4, 0, 24
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 0.4, 512
    air, net, motes = (bpy.data.objects[k] for k in ('air', 'net', 'motes'))
    air.hide_render = motes.hide_render = is_under
    net.hide_render = not is_under

    def wide(n, f):
        """How far open, 0 to 1 (a little over, and back)."""
        come = n.maths('POWER', n.ramp(f, 2, UP), 0.6)
        go = n.ramp(f, GO, FRAMES - 4)
        return n.maths('MULTIPLY', come, n.maths('SUBTRACT', 1.0, n.maths('POWER', go, 1.5)))

    def strong(n, f):
        """As it opens, at its brightest; as it closes to a line, again a little."""
        flash = n.maths('MULTIPLY', n.ramp(f, UP + 14, UP - 12), n.ramp(f, 0, 5))
        last = n.ramp(f, FRAMES - 1, FRAMES - 14)
        return n.maths('MULTIPLY', n.maths('MULTIPLY', n.ramp(f, 0, 6), last), n.maths('ADD', 1.0, n.maths('MULTIPLY', flash, 1.5)))

    def apart(n, at):
        x = n.new('ShaderNodeSeparateXYZ')
        n.put(at, x.inputs[0])
        return x.outputs

    def noise(n, at, scale, w, detail=4.0, rough=0.55):
        x = n.new('ShaderNodeTexNoise', noise_dimensions='4D')
        n.put(at, x.inputs['Vector']), n.put(w, x.inputs['W'])
        x.inputs['Scale'].default_value, x.inputs['Detail'].default_value, x.inputs['Roughness'].default_value = scale, detail, rough
        return x.outputs[0]

    n, out = material(bpy, 'air', air)
    if is_fire:
        f = picture(n, FRAMES)
        at = n.new('ShaderNodeNewGeometry').outputs['Position']
        x, y, z = apart(n, at)
        r = n.maths('SQRT', n.maths('ADD', n.maths('MULTIPLY', x, x), n.maths('MULTIPLY', y, y)))
        open_ = wide(n, f)
        side = n.maths('MULTIPLY', n.maths('ADD', FOOT, n.maths('MULTIPLY', z, (TOP - FOOT) / HIGH)), n.maths('ADD', 0.02, open_))
        k = n.maths('DIVIDE', r, side)
        # (Its edge the brighter, as a beam's is through a hole; soft outside it.)
        body = n.maths('MULTIPLY', n.ramp(k, 1.06, 0.86), n.maths('ADD', 0.2, n.maths('MULTIPLY', n.maths('POWER', n.ramp(k, 0.45, 0.97), 2.0), 0.9)))
        # Rays in it: it is let through here, held back there, the same all the way down.
        turn = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('DIVIDE', x, side), turn.inputs[0]), n.put(n.maths('DIVIDE', y, side), turn.inputs[1])
        rays = n.ramp(noise(n, turn.outputs[0], 3.4, n.maths('MULTIPLY', f, 0.012), 6, 0.72), 0.42, 0.66)
        # The haze: wisps of it going by.
        drift = n.vec('ADD', n.vec('MULTIPLY', at, (1, 1, 0.55)), (0, 0, 0))
        haze = n.ramp(noise(n, drift, 2.3, n.maths('MULTIPLY', f, 0.014), 6, 0.62), 0.34, 0.72)
        much = n.maths('MULTIPLY', body, n.maths('MULTIPLY', n.maths('ADD', 0.08, n.maths('MULTIPLY', rays, 1.3)), n.maths('ADD', 0.25, n.maths('MULTIPLY', haze, 1.0))))
        # (Fading into the dark over the table.)
        much = n.maths('MULTIPLY', much, n.maths('MULTIPLY', n.ramp(z, HIGH, HIGH * 0.15), strong(n, f)))
        glow = n.new('ShaderNodeEmission')
        n.put(n.maths('MULTIPLY', much, 0.46), glow.inputs[1])
        n.t.links.new(glow.outputs[0], out.inputs['Volume'])
    else:
        clear(n, out)

    n, out = material(bpy, 'net', net)
    if is_fire:
        f = picture(n, FRAMES)
        at = n.new('ShaderNodeNewGeometry').outputs['Position']
        r = n.vec('LENGTH', at)
        k = n.maths('DIVIDE', r, n.maths('MULTIPLY', FOOT, n.maths('ADD', 0.02, wide(n, f))))
        bent = n.new('ShaderNodeTexNoise', noise_dimensions='4D')
        n.put(at, bent.inputs['Vector']), n.put(n.maths('MULTIPLY', f, 0.02), bent.inputs['W'])
        bent.inputs['Scale'].default_value, bent.inputs['Detail'].default_value = 2.2, 3.0
        off = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', bent.outputs['Color'], (0.5, 0.5, 0.5)), off.inputs[0])
        off.inputs['Scale'].default_value = 0.55
        warped = n.vec('ADD', at, off.outputs[0])
        lines = []
        for scale, speed in ((4.6, 0.030), (7.4, -0.037)):
            v = n.new('ShaderNodeTexVoronoi', voronoi_dimensions='4D', feature='SMOOTH_F1')
            n.put(warped, v.inputs['Vector']), n.put(n.maths('MULTIPLY', f, speed), v.inputs['W'])
            v.inputs['Scale'].default_value, v.inputs['Smoothness'].default_value = scale, 0.25
            lines.append(n.maths('POWER', n.ramp(v.outputs['Distance'], 0.12, 0.8), 3.0))
        net_ = n.maths('ADD', lines[0], n.maths('MULTIPLY', lines[1], 0.7))
        disc = n.ramp(k, 1.03, 0.9)
        rim = n.maths('MULTIPLY', n.ramp(n.maths('ABSOLUTE', n.maths('SUBTRACT', k, 0.95)), 0.10, 0.0), 0.35)
        out_ = n.maths('MULTIPLY', n.maths('POWER', n.ramp(r, 1.5, 0.5), 2.0), 0.05)
        much = n.maths('ADD', n.maths('MULTIPLY', disc, n.maths('ADD', 0.07, n.maths('MULTIPLY', n.maths('POWER', n.maths('MULTIPLY', net_, 0.62), 1.7), 1.1))), n.maths('ADD', rim, out_))
        shone(n, out, n.maths('MULTIPLY', much, strong(n, f)))
    else:
        clear(n, out)

    n, out = material(bpy, 'motes', motes)
    if is_fire:
        f = picture(n, FRAMES)
        g = n.new('ShaderNodeNewGeometry')
        x, y, z = apart(n, g.outputs['Position'])
        r = n.maths('SQRT', n.maths('ADD', n.maths('MULTIPLY', x, x), n.maths('MULTIPLY', y, y)))
        side = n.maths('MULTIPLY', n.maths('ADD', FOOT, n.maths('MULTIPLY', z, (TOP - FOOT) / HIGH)), n.maths('ADD', 0.02, wide(n, f)))
        facing = n.maths('ABSOLUTE', apart(n, g.outputs['Normal'])[2])
        much = n.maths('MULTIPLY', n.ramp(n.maths('DIVIDE', r, side), 1.0, 0.92), n.maths('ADD', 0.3, n.maths('MULTIPLY', n.maths('POWER', facing, 6.0), 9.0)))
        shone(n, out, n.maths('MULTIPLY', much, strong(n, f)))
    else:
        clear(n, out)
    lit(bpy, is_fire)
